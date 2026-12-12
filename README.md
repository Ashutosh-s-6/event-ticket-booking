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

The API allows 20 login requests per 15 minutes and 12 registration requests per hour per client IP. Each limit is tracked in memory by the API process. A limited request gets a JSON `429` response with a `Retry-After` header. On Render, Express uses the client address from the nearest ingress hop. For a different reverse proxy, set `TRUSTED_PROXIES` to its known IP addresses or CIDR ranges, separated by commas, and have that proxy replace inbound forwarding headers. Leave it unset for direct connections and for the standard Render setup. API errors use a JSON object with `code` and `message`, with `details` on field validation errors where applicable.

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

Booking clients can send a UUID in `Idempotency-Key`. For the same user, event and ticket count, retrying with that key returns the original booking ID and price with its current status. Reusing a key with a different event or ticket count returns `409`. Use a new key for another purchase. The marketplace keeps unresolved attempts in the current browser tab so a retry can use the same key after a refresh. If the event is no longer listed, check My Bookings for the result.

## Deploy to Render and Neon

The production Express process serves the compiled React app and API from the same HTTPS origin. It serves the app shell for direct requests to browser routes such as `/bookings` and `/admin`.

1. In Neon, create a Free project on PostgreSQL 17 in AWS Singapore. Use its default branch and database. Open **Connect**, turn **Connection pooling** off, and copy the direct connection URL with its TLS parameters intact. Use the same URL for Prisma migrations and the API. [Neon connection guide](https://neon.com/docs/connect/connect-from-any-app)
2. Once the deployment changes are in your GitHub repository, open **Render → New → Web Service** and connect the repository. Select the `main` branch, the Node runtime, Singapore, and the Free instance. Leave **Root Directory** blank to build from the repository root. [Render web service setup](https://render.com/docs/web-services)
3. Enter the following service settings.

| Render setting | Value |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build && npm run db:migrate -w api` |
| Start Command | `npm run start -w api` |
| Health Check Path | `/api/health` |
| Pre-Deploy Command | Leave blank. The Free tier runs migrations as the last build step. |

The standalone migration command is `npm run db:migrate -w api`. The build includes dev dependencies because Vite, TypeScript, and the Prisma CLI are needed for the build and migrations. [Render deployment commands](https://render.com/docs/deploys)

4. Add these environment variables in Render before deploying. Use the exact HTTPS service origin and open the app from that same address.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Direct Neon connection URL from step 1 |
| `APP_ORIGIN` | Your exact `https://<service-name>.onrender.com` origin |
| `AUTH_SECRET` | A new secret from the generator in [Login configuration](#login-configuration). Keep the same value across deploys. |
| `NODE_VERSION` | `24` |
| `NODE_ENV` | `production` |
| `SKIP_INSTALL_DEPS` | `true` so the explicit `npm ci` is the only install step |

Render supplies `PORT` and `RENDER` automatically. Leave `TRUSTED_PROXIES` unset for this deployment and keep `TEST_DATABASE_URL` local. [Render environment variables](https://render.com/docs/environment-variables) · [Render Node versions](https://render.com/docs/node-version)

5. Deploy and check that migrations completed in the build log and `/api/health` returns `{"status":"ok"}`. Run the admin seed once from a private PowerShell 7 session at the repository root after installing dependencies. Close the session afterward to clear its environment values.

   ```powershell
   $env:DATABASE_URL = Read-Host 'Neon direct connection URL' -MaskInput
   $env:ADMIN_EMAIL = Read-Host 'Administrator email'
   $env:ADMIN_PASSWORD = Read-Host 'Administrator password (15+ characters)' -MaskInput
   npm run db:seed -w api
   ```

6. Sign in, hard-refresh `/bookings` and `/admin`, then try a booking and cancellation. Render Free can take about a minute to wake after 15 minutes idle. The in-memory rate-limit counters reset when the service restarts. [Render Free limits](https://render.com/docs/free)

## Screenshots

![Weekend marketplace showing upcoming events](docs/screenshots/marketplace-desktop.png)

- [Mobile marketplace](docs/screenshots/marketplace-mobile.png)
- [Booking confirmation](docs/screenshots/booking-confirmed-desktop.png) and [My bookings](docs/screenshots/bookings-desktop.png)
- [Admin dashboard](docs/screenshots/admin-desktop.png) and [mobile admin dashboard](docs/screenshots/admin-mobile.png)
- [Test report](docs/test-report.md)

## My AI Usage

I used OpenAI Codex to break down the assessment, compare stacks and transaction strategies, and set up the two workspaces and the isolated PostgreSQL test database. Codex helped write and run failing tests before implementing registration, authentication, event management, booking, cancellation, and the React screens. It also helped review security, reproduce booking races against PostgreSQL, check the UI in Chromium, and prepare and test the same-origin production setup.

I used OpenAI ImageGen, the image generation tool available in Codex, to create the category artwork. AI-assisted commits carry a co-author trailer. Original conversation exports belong in `prompts/`.

I chose Express, Prisma, PostgreSQL, and React with TypeScript, Vite, and Tailwind. I chose Vitest, Supertest, and React Testing Library and a separate local database for integration tests. I opted for short transactions that lock the event row first, HttpOnly sessions with CSRF protection, seeded administrators, Indian rupee prices stored in paise, UTC timestamps displayed in IST, and PostgreSQL-backed idempotency keys for uncertain booking retries. I set the inventory, rescheduling, and deletion rules and chose the marketplace design and category artwork.

### Personal reflection

Working on this assessment helped me understand how AI can be used throughout the development process rather than just for generating code. I found it useful for comparing different approaches, understanding their trade-offs, identifying edge cases and improving the implementation.

One of my biggest learnings was the TDD approach and how writing tests before implementation helps identify problems early. I also gained a better understanding of database transactions, concurrent bookings, idempotency and secure authentication.

AI helped reduce development time, but I also realised the importance of reviewing its suggestions and understanding the reasoning behind technical decisions instead of simply accepting everything it generates.

This assessment helped me improve my approach towards building applications that are not just functional but also secure, maintainable and properly tested.
