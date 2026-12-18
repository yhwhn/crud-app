import crypto from 'node:crypto';
import argon2 from 'argon2';
import express from 'express';
import { pool } from './db.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '20kb' }));

app.use('/api', (req, res, next) => {
  const origin = req.get('origin');
  if (origin && origin === process.env.APP_ORIGIN) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
    res.set('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    if (origin !== process.env.APP_ORIGIN) return res.status(403).end();
    res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    return res.status(204).end();
  }
  next();
});

const cookieName = process.env.NODE_ENV === 'production' ? '__Host-crud_session' : 'crud_session';
const sessionAge = 7 * 24 * 60 * 60 * 1000;
const loginAttempts = new Map();

function error(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

function getCookie(req, name) {
  const entry = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
}

function cookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: sessionAge };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function validEmployee(body) {
  const firstName = String(body?.firstName || '').trim();
  const lastName = String(body?.lastName || '').trim();
  const email = String(body?.email || '').trim().toLowerCase();
  const salary = Number(body?.salary);
  const date = String(body?.date || '');
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!firstName || !lastName || firstName.length > 100 || lastName.length > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || body?.salary === '' || !Number.isFinite(salary) || salary < 0 || salary > 9999999999.99 || !parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) return null;
  return { firstName, lastName, email, salary, date };
}

function employee(row) {
  return { id: Number(row.id), firstName: row.first_name, lastName: row.last_name, email: row.email, salary: Number(row.salary), date: row.hire_date };
}

app.use('/api', (req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    if (!req.is('application/json')) return error(res, 415, 'UNSUPPORTED_MEDIA_TYPE', 'JSON is required');
    const origin = req.get('origin');
    const allowed = process.env.APP_ORIGIN;
    if (!origin || !allowed || origin !== allowed) return error(res, 403, 'INVALID_ORIGIN', 'Request origin is not allowed');
  }
  next();
});

app.get('/api/health', async (_req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (err) { next(err); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const key = req.ip;
    const now = Date.now();
    const item = loginAttempts.get(key);
    const state = item && item.until > now ? item : { count: 0, until: now + 15 * 60 * 1000 };
    if (state.count >= 20) {
      res.set('Retry-After', String(Math.ceil((state.until - now) / 1000)));
      return error(res, 429, 'RATE_LIMITED', 'Too many attempts. Try again later.');
    }
    state.count += 1;
    loginAttempts.set(key, state);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!email || !password) return error(res, 400, 'VALIDATION_ERROR', 'Email and password are required');
    const result = await pool.query('SELECT id, email, password_hash FROM admins WHERE email = $1', [email]);
    const admin = result.rows[0];
    const valid = admin && await argon2.verify(admin.password_hash, password);
    if (!valid) return error(res, 401, 'INVALID_CREDENTIALS', 'Incorrect email or password');
    loginAttempts.delete(key);
    const token = crypto.randomBytes(32).toString('base64url');
    await pool.query('INSERT INTO sessions (token_hash, admin_id, expires_at) VALUES ($1, $2, now() + interval \'7 days\')', [hashToken(token), admin.id]);
    res.cookie(cookieName, token, cookieOptions());
    res.json({ user: { id: Number(admin.id), email: admin.email } });
  } catch (err) { next(err); }
});

async function requireAuth(req, res, next) {
  try {
    const token = getCookie(req, cookieName);
    if (!token) return error(res, 401, 'UNAUTHORIZED', 'Please sign in');
    const result = await pool.query('SELECT a.id, a.email FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = $1 AND s.expires_at > now()', [hashToken(token)]);
    if (!result.rows[0]) return error(res, 401, 'UNAUTHORIZED', 'Please sign in');
    req.user = result.rows[0];
    req.sessionHash = hashToken(token);
    next();
  } catch (err) { next(err); }
}

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: { id: Number(req.user.id), email: req.user.email } }));
app.post('/api/auth/logout', requireAuth, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM sessions WHERE token_hash = $1', [req.sessionHash]);
    res.clearCookie(cookieName, { ...cookieOptions(), maxAge: undefined });
    res.status(204).end();
  } catch (err) { next(err); }
});

app.get('/api/employees', requireAuth, async (_req, res, next) => {
  try {
    const result = await pool.query('SELECT id, first_name, last_name, email, salary, hire_date::text FROM employees ORDER BY id');
    res.json({ employees: result.rows.map(employee) });
  } catch (err) { next(err); }
});

app.post('/api/employees', requireAuth, async (req, res, next) => {
  try {
    const input = validEmployee(req.body);
    if (!input) return error(res, 400, 'VALIDATION_ERROR', 'Check employee details');
    const result = await pool.query('INSERT INTO employees (first_name, last_name, email, salary, hire_date) VALUES ($1, $2, $3, $4, $5) RETURNING id, first_name, last_name, email, salary, hire_date::text', [input.firstName, input.lastName, input.email, input.salary, input.date]);
    res.status(201).json({ employee: employee(result.rows[0]) });
  } catch (err) { next(err); }
});

app.put('/api/employees/:id', requireAuth, async (req, res, next) => {
  try {
    const input = validEmployee(req.body);
    const id = Number(req.params.id);
    if (!input || !Number.isSafeInteger(id) || id < 1) return error(res, 400, 'VALIDATION_ERROR', 'Check employee details');
    const result = await pool.query('UPDATE employees SET first_name=$1, last_name=$2, email=$3, salary=$4, hire_date=$5 WHERE id=$6 RETURNING id, first_name, last_name, email, salary, hire_date::text', [input.firstName, input.lastName, input.email, input.salary, input.date, id]);
    if (!result.rows[0]) return error(res, 404, 'NOT_FOUND', 'Employee not found');
    res.json({ employee: employee(result.rows[0]) });
  } catch (err) { next(err); }
});

app.delete('/api/employees/:id', requireAuth, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1) return error(res, 400, 'VALIDATION_ERROR', 'Invalid employee ID');
    const result = await pool.query('DELETE FROM employees WHERE id=$1 RETURNING id', [id]);
    if (!result.rows[0]) return error(res, 404, 'NOT_FOUND', 'Employee not found');
    res.status(204).end();
  } catch (err) { next(err); }
});

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') return error(res, 413, 'REQUEST_TOO_LARGE', 'Request is too large');
  process.stderr.write(`${err.name}: ${err.message}\n`);
  return error(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
});

export default app;
