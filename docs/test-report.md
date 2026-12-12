# Test report

Verified on 13 December 2026 with Node.js 24 and a separate local PostgreSQL 17 database.

| Check | Result |
| --- | --- |
| API and database integration tests | 84 passed |
| API smoke tests | 18 passed |
| React component and workflow tests | 20 passed |
| Total automated tests | **122 passed** |
| `npm run typecheck` | Passed for both workspaces |
| `npm run build` | Passed for both workspaces |
| `npm audit --package-lock-only` | 0 known vulnerabilities |

Run `npm test` with the dedicated test database configured as described in the [README](../README.md). Run `npm run test:smoke` for the database-free tests.

## Browser verification

The app was exercised in Chromium at 1440 × 1010 and 390 × 880 with the real API and a freshly migrated, disposable PostgreSQL database. The browser checks covered registration, sign-in, session restoration, search, mobile filters, booking, cancellation, admin creation and edits, adding seats, deletion, and sign-out. The checks also confirmed that the marketplace and dashboard fit the tested viewport widths.

Chromium withheld a booking response after PostgreSQL committed it. After a page reload, retrying with the original key returned the booking and the database still held one record. Escape restored focus to the booking button, and closing the confirmation moved focus to the event list heading after inventory refreshed.

The compiled app also passed a Chromium run behind a local HTTPS proxy with a fresh PostgreSQL database. Direct loads and refreshes of My Bookings and Admin restored the signed-in session, the browser received Secure cookies, and a write without a CSRF token was rejected. The API smoke tests verified independent rate-limit buckets for two forwarded client addresses and a shared bucket when one address changed the untrusted part of the forwarding header.
