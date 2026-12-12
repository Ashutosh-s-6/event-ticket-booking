# Event Ticket Booking

An assessment project for an event booking API and web application. The API workspace is in `api/` and the React workspace is in `web/`.

## Local setup

Use Node.js 24 and npm 11. From the repository root, run:

```sh
node --version
npm --version
npm ci
npm run typecheck
npm run build
npm run test:smoke
```

Start `npm run dev:api` and `npm run dev:web` in separate terminals. Open http://127.0.0.1:5173. The frontend dev server proxies `/api` to port 3000. Configure and migrate the development database as described below before using registration or login.

## Checks

- `npm run typecheck` checks both workspaces.
- `npm run build` builds both workspaces.
- `npm run test:smoke` runs the database-free setup checks.
- `npm test` verifies the PostgreSQL connection and runs the full suite. Missing or invalid test database configuration stops the run.

### Local PostgreSQL

Start a local PostgreSQL server. This project has been tested with PostgreSQL 17. Connect as a local PostgreSQL administrator:

```sh
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

If PowerShell cannot find `psql`, use SQL Shell (psql) from the PostgreSQL installation or call `psql.exe` from its `bin` directory. Change the port if your local server uses a different one.

For a fresh local setup, run these commands in psql. Set different passwords when prompted.

```sql
CREATE ROLE event_tickets_dev LOGIN;
\password event_tickets_dev
CREATE DATABASE event_tickets_dev OWNER event_tickets_dev;
REVOKE CONNECT ON DATABASE event_tickets_dev FROM PUBLIC;
GRANT CONNECT ON DATABASE event_tickets_dev TO event_tickets_dev;

CREATE ROLE event_tickets_test LOGIN;
\password event_tickets_test
CREATE DATABASE event_tickets_test OWNER event_tickets_test;
REVOKE CONNECT ON DATABASE event_tickets_test FROM PUBLIC;
GRANT CONNECT ON DATABASE event_tickets_test TO event_tickets_test;
```

Create a private `.env` in the repository root with the `DATABASE_URL` setting from `.env.example` and the development role's password. Run `npm run db:migrate -w api` to apply the schema.

Create a private `.env.test.local` at the repository root with `TEST_DATABASE_URL` and the test role's password. Use URL encoding for passwords containing characters with special meaning in a connection URL.

Run `npm test` from the repository root. The integration suite verifies the test database and role before applying migrations. Use `npm run test:smoke` for the database-free checks.

### Login configuration

Set `APP_ORIGIN` and `AUTH_SECRET` in the private root `.env`. Use the local web origin shown in `.env.example` during development. Generate a signing secret with:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Serve the SPA and API under the same HTTPS origin in production, and set `APP_ORIGIN` to that public origin. Registration and login POST requests require the matching `Origin` header. Login sets a one-hour HttpOnly session cookie, and the SPA can restore the signed-in user via `GET /api/auth/me`. Authenticated writes send the readable `event_csrf` cookie value in the `X-CSRF-Token` header.

## My AI Usage

I used OpenAI Codex to discuss requirements, compare the proposed stack and transaction strategies, and scaffold the project and test configuration. The discussion helped me review the business rules and technical choices before the scaffold was written. Original assessment conversations belong in `prompts/`.
