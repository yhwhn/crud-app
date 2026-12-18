# CRUD App API

The Express API stores administrators, sessions, and employees in PostgreSQL. All employee routes require an administrator session. Passwords are stored as Argon2id hashes; the browser receives an HTTP-only session cookie. Production database connections use TLS with certificate validation against the AWS RDS CA bundle in `certs/global-bundle.pem`.

## Local development

Start PostgreSQL 16 with a `crud_app` database, then set these environment variables:

```text
DATABASE_URL=postgres://postgres:dev@localhost:5432/crud_app
APP_ORIGIN=http://localhost:3000
ADMIN_EMAIL=you@example.com
ADMIN_PASSWORD=<a password of at least 12 bytes>
```

Run `npm install`, `npm run db:init`, `npm run db:seed`, `npm run admin:create`, and `npm run dev` in this directory. Run `npm start` in the repository root for the React client. The local React development server proxies `/api` to port 3001.

`db:seed` imports the ten example employees only when the employee table is empty. Existing employees are preserved on subsequent runs.

## HTTP routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Database health |
| POST | `/api/auth/login` | Administrator login |
| GET | `/api/auth/me` | Restore a session |
| POST | `/api/auth/logout` | End a session |
| GET | `/api/employees` | List employees |
| POST | `/api/employees` | Add an employee |
| PUT | `/api/employees/:id` | Update an employee |
| DELETE | `/api/employees/:id` | Delete an employee |

The write routes require JSON and an `Origin` matching `APP_ORIGIN`. Production uses `https://imew.online` as the origin and `api.imew.online` as the API hostname.
