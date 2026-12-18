import pg from 'pg';
import { readFileSync } from 'node:fs';

const connection = process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {};
const ssl = process.env.NODE_ENV === 'production'
  ? { ca: readFileSync(new URL('../certs/global-bundle.pem', import.meta.url), 'utf8'), rejectUnauthorized: true }
  : undefined;
export const pool = new pg.Pool({ ...connection, ssl, max: 10 });
