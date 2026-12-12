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

Start `npm run dev:api` and `npm run dev:web` in separate terminals. Open http://127.0.0.1:5173. The frontend dev server proxies `/api` to port 3000. Configure and migrate the development database as described below, then create an account from the sign-in screen. To populate the marketplace, seed the administrator account, sign in as that administrator, and create events from the Admin tab.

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

Serve the SPA and API under the same HTTPS origin in production, and set `APP_ORIGIN` to that public origin. Route `/api` to Express and fall back to the SPA's `index.html` for browser routes such as `/bookings` and `/admin`. Registration and login POST requests require the matching `Origin` header. Login sets a one-hour HttpOnly session cookie, and the SPA restores the signed-in user via `GET /api/auth/me`. Authenticated writes send the readable `event_csrf` cookie value in the `X-CSRF-Token` header. `POST /api/auth/logout` clears both cookies.

### Event management API

After migrating the development database, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in the private root `.env`. Use an email that has not been registered and a password of at least 15 characters. Run `npm run db:seed -w api` to create the administrator. Rerunning the command for an existing administrator preserves their password.

| Endpoint | Access and behavior |
| --- | --- |
| `GET /api/events` | Signed-in users can list upcoming events in start-time order. |
| `GET /api/events/search` | Signed-in users can combine `name`, `venue`, `category`, `startDate`, `endDate`, `minPricePaise`, and `maxPricePaise`. Text matching is case-insensitive. Dates are inclusive IST calendar days and prices are inclusive integer paise. |
| `GET /api/events/manage` | Administrators can list upcoming and past events for the dashboard. |
| `POST /api/events` | Administrators create an event with `code`, `name`, `venue`, `category`, `startsAt`, `ticketPricePaise`, and `availableSeats`. |
| `PUT /api/events/:id` | Administrators provide one or more editable fields. Confirmed bookings prevent rescheduling. |
| `DELETE /api/events/:id` | Administrators can delete events with no booking history. |
| `POST /api/events/:id/add-seats` | Administrators increase inventory by a positive integer in the `seats` field. |

Use an ISO 8601 timestamp with an offset for `startsAt` and `YYYY-MM-DD` for search dates. Event categories are `CONCERT`, `CONFERENCE`, `SPORTS`, `THEATRE`, and `OTHER`. Event codes are trimmed and uppercased before saving. Zero price represents a free event and zero seats represents a sold-out event.

### Booking API

| Endpoint | Behavior |
| --- | --- |
| `POST /api/events/:id/book` | A signed-in user submits a positive whole number in `tickets`. A successful booking returns `201` and reduces availability by that amount. |
| `GET /api/bookings/me` | Lists the signed-in user's confirmed and cancelled bookings, newest first. |
| `POST /api/bookings/:id/cancel` | The owner can cancel a confirmed booking before the event starts. Cancellation restores the original ticket count once. |

Booking and cancellation close at the event's start time. The booking total is recorded at the price in effect when the booking was made. `totalPricePaise` is a string containing the exact integer amount, including totals above JavaScript's safe integer range. Booking and cancellation POST requests require the session cookie, the matching origin, and the CSRF header.

## Screenshots

![Weekend marketplace showing upcoming events](docs/screenshots/marketplace-desktop.png)

- [Mobile marketplace](docs/screenshots/marketplace-mobile.png)
- [Booking confirmation](docs/screenshots/booking-confirmed-desktop.png) and [My bookings](docs/screenshots/bookings-desktop.png)
- [Admin dashboard](docs/screenshots/admin-desktop.png) and [mobile admin dashboard](docs/screenshots/admin-mobile.png)
- [Test report](docs/test-report.md)

## My AI Usage

I used OpenAI Codex to discuss requirements, compare the proposed stack and transaction strategies, and scaffold the project and test configuration. The discussion helped me review the business rules and technical choices before the scaffold was written. Original assessment conversations belong in `prompts/`.

I also used Codex to write and run the frontend tests before implementing the corresponding screens and to review the application in Chromium at desktop and mobile widths. The built-in image generator created the category artwork used by the event cards.
