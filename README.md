# Doorlist

Doorlist is a full-stack box office for local events. Attendees can find a show, reserve several tickets and cancel before doors open. Organisers can manage the programme and release more seats. The UI uses original, procedurally drawn posters and perforated ticket stubs.

![Doorlist programme with a featured listening club and original category posters](docs/screenshots/programme.png)

## Run locally

Use **Node.js 24.3 or later in the 24.x series**, npm and Git. The backend uses the SQLite driver included with Node. Run these commands from the repository root.

```sh
npm ci
npm run build
npm run seed
npm start
```

Open **http://127.0.0.1:4173** and create an account. Express serves both the production React build and the REST API. The seed command adds six fictional Bengaluru events relative to the first seed date. Re-running it preserves existing events and reservations. The local database lives at `data/doorlist.sqlite`.

To use the organiser desk, register your own email in the app, run the following command with that email, then refresh the page. Role assignment requires local database access. Public registrations always receive the attendee role.

```sh
npm run admin -- your-email@example.com
```

For development, run `npm run dev` in one terminal and `npx vite` in another. Open Vite's printed URL. Its development proxy sends API requests to port 4173. For a production build, `DATABASE_PATH` selects the database file, `PORT` selects the port and `HOST` selects the listening interface. A deployment needs a persistent filesystem for SQLite.

## A three-minute walkthrough

1. Open **Night Shift Listening Club** and book two tickets. The wallet shows one booking for ₹900. Returning to the programme shows 34 seats after a fresh seed.
2. As an organiser, edit the event price. The existing ticket keeps the ₹450 unit price. If another attendee already has checkout open, they must review the new price before booking.
3. Cancel the booking from the purchasing account. Both seats return to inventory, the ticket stays in the wallet as cancelled, and a second cancellation is rejected.
4. Run the two-process test below. Two independent Express processes share the same on-disk database. One request for the final seat succeeds with HTTP 201, the other receives HTTP 409, and exactly one receipt exists.

```sh
node --test --test-name-pattern="two independent" tests/atomicity.test.ts
```

## How a booking works

The React checkout creates a request key for the selected event and quantity. It sends that key, the ticket count and the price the attendee reviewed. Express identifies the user from the bearer token and validates the request.

SQLite's `BEGIN IMMEDIATE` takes the write lock **before** reading the remaining seats. Inside the transaction the server checks the event start, available seats and expected price. It then decrements inventory, inserts a priced receipt and records the request key. A failed receipt insert rolls the seat change back. A repeated request with the same key and payload returns the original receipt. A changed payload with that key receives a conflict.

The database stores prices as integer paise. A receipt stores the unit price and total at purchase, and references the event so schedule and venue changes are visible. Cancellation uses the same locking discipline to verify ownership, start time and current status, then return the seats exactly once. The event start instant is excluded from both booking and cancellation.

An organiser's edit form includes the inventory version it originally loaded. Sales, cancellations, added seats and edits advance the version. An out-of-date edit receives a conflict so a stale form cannot restore seats already sold. Organisers can delete events with no confirmed bookings. Archived events disappear from the programme and cancelled receipts remain readable. Event codes stay reserved.

SQLite serialises writes. That keeps the last-seat rule understandable and testable on a single host. A deployment with many concurrent writers across hosts would need a shared transactional database and a different locking strategy.

## Source map

| Area | Where to read |
| --- | --- |
| HTTP composition and persistence | `server/app.ts`, `server/db.ts` |
| Registration, salted scrypt hashes, seven-day bearer sessions, role checks | `server/auth.ts` |
| Upcoming programme, literal text search, inclusive ranges | `server/catalogue.ts` |
| Event management, inventory versions and validation | `server/events.ts`, `server/validation.ts` |
| Purchase, immutable price snapshot and cancellation | `server/bookings.ts` |
| React screens | `client/Auth.jsx`, `Discover.jsx`, `Bookings.jsx`, `Admin.jsx` |
| Category artwork and responsive styling | `client/Poster.jsx`, `client/style.css` |
| HTTP integration, rollback and multi-process race tests | `tests/` |
| Desktop and narrow-screen browser journeys | `browser-tests/` |

## API

Register or sign in to receive `{ token, user }`. Send the token as `Authorization: Bearer <token>`. The server stores a SHA-256 digest of each random token, and the browser keeps the token in session storage. Errors return a JSON object with an `error` message.

| Method | Endpoint | Access and behaviour |
| --- | --- | --- |
| POST | `/api/auth/register`, `/api/auth/login` | Public. Accept `email` and `password`. Registration requires 8–128 password characters. |
| GET / POST | `/api/auth/me` / `/api/auth/logout` | Read the current account or revoke the current session. |
| GET | `/api/events` | Signed in. Upcoming events in chronological order. |
| GET | `/api/events/search` | Signed in. Combine `name`, `venue`, `category`, `dateFrom`, `dateTo`, `minPrice` and `maxPrice`. |
| POST / PUT | `/api/events` / `/api/events/:id` | Organiser. Create or replace the editable event details. The UI includes `version` on an edit. |
| DELETE | `/api/events/:id` | Organiser. Archive an event that has no confirmed bookings. |
| POST | `/api/events/:id/add-seats` | Organiser. Add a positive whole `seats` quantity. |
| GET | `/api/admin/events` | Organiser. Include past and upcoming events in the management view. |
| POST | `/api/events/:id/book` | Signed in. Send `{"tickets":2}`. Checkout also sends `expectedPrice` and the optional `Idempotency-Key` header. |
| GET | `/api/bookings/me` | Signed in. The account's confirmed and cancelled bookings. |
| POST | `/api/bookings/:id/cancel` | Purchasing user. Cancel before the event starts. |

Example event body with a rupee price and a timezone-qualified start time.

```json
{
  "code": "ECHO-02",
  "name": "Echo Room",
  "venue": "East Studio, Bengaluru",
  "category": "Concert",
  "startsAt": "2030-09-07T19:30:00+05:30",
  "price": 199.99,
  "seats": 24
}
```

The API accepts full ISO instants for date bounds. A date-only bound uses the start or end of that UTC day. The browser converts its date picker values from the attendee's local timezone before sending them.

## Tests and continuous integration

```sh
npm run format:check
npm run typecheck
npm run test:coverage
npm run build
npx playwright install chromium
npm run test:browser
```

Playwright creates a fresh temporary database for each suite. If Chrome is already installed on Windows, PowerShell users can run `$env:BROWSER_CHANNEL='chrome'` before `npm run test:browser`. The browser suite defaults to loopback port 4389. Set `E2E_PORT` to select another free port.

The local verification on 11 December 2026 passed **18 backend tests and 3 browser journeys**. Node measured **98.25% line coverage** across backend modules loaded by its API suite. The browser journeys exercise checkout, wallet, search, sign-in, cancellation, event management and a 375 px mobile viewport. The GitHub Actions workflow runs the suite on pushes and pull requests.

- [Backend test output and per-file coverage](docs/api-test-report.txt)
- [Browser test output](docs/browser-test-report.txt)
- [Continuous integration workflow](.github/workflows/ci.yml)

## Screenshots

![Ticket wallet with a confirmed two-ticket booking](docs/screenshots/booking.png)

[Account entry](docs/screenshots/account.png) · [Organiser desk](docs/screenshots/organiser.png) · [Mobile programme](docs/screenshots/mobile.png)

## My AI Usage

OpenAI Codex read the assessment with the applicant's direction to build a distinctive submission. It proposed the box-office concept, authored the implementation and tests, ran the commands, investigated failures, and prepared the screenshots and documentation. The local Git history records Codex as co-author on the assisted commits.

The workflow started with failing HTTP tests for authentication, followed by separate failing tests for events and bookings. Later tests exposed a duplicate purchase on retry and a malformed edit version that returned HTTP 500. The fixes can be followed in the commits. Browser checks also caught a test that asserted against programme cards before navigation to the ticket wallet had finished.

AI made it practical to try failure cases during this build, including a deliberately interrupted receipt write and two processes competing for inventory. Both cases have executable checks. Personal reflections and claims about what the applicant independently wrote or learned belong to the applicant.

The complete session export is pending the applicant's private submission preparation. [Chat-history handoff](prompts/README.md)
