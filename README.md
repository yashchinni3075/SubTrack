# SubTrack

A subscription dashboard with separate accounts for tracking recurring expenses in Indian rupees. Compare monthly and annual costs, find the next three renewals and see how much each category contributes.

Built with React, Vite, Node.js, Express and MongoDB using JavaScript. Select **Try demo** on the sign-in page to explore the dashboard without an account.

![SubTrack with sample subscriptions](dashboard.png)

<details>
<summary>Sign-in screen and mobile renewal alerts</summary>

<img src="signin.png" alt="Sign-in screen with guest demo access" width="640">
<img src="mobile.png" alt="Dark mode on a phone showing subscriptions due within three days" width="280">

</details>

## Run locally

Use Node.js 22.13 or newer on the Node 22 line, npm and a running MongoDB server. Clone or download the repository and open a terminal in the folder containing package.json.

```sh
npm ci
npm run build
npm start
```

Open http://127.0.0.1:4160. The default database is mongodb://127.0.0.1:27017/subtrack. To override it, set MONGODB_URI in a local .env file. PORT is optional. Keep credentials out of Git. Rebuild after editing the frontend and restart after backend changes.

## Walkthrough

1. Select **Try demo** to explore sample data. Demo edits disappear on exit or refresh.
2. Exit demo, select **Create an account** and enter a name, email and unique password of 12–128 characters. Add a monthly plan with a price, category and billing date. Reload to verify persistence.
3. Add an annual plan. The dashboard divides annual costs by 12 to estimate average monthly spend.
4. Search by name, edit a plan to mark it cancelled and filter by status. Cancelled plans remain searchable but no longer count towards spending or renewals.
5. Delete a record after confirmation. Use the moon button to switch themes.

## Budget, alerts and export

- Select **Set budget** to compare average monthly spending against a limit saved to your MongoDB account record. Demo mode uses a separate temporary budget.
- **View due** shows active plans renewing today through the next three calendar days. The alert totals full charges, including yearly payments. Alerts appear inside the dashboard only.
- **Export CSV** downloads the visible rows. Use search or status filters first to narrow the report. Keep exports private if they contain personal spending details.

## Design

- Account.jsx handles registration, sign-in and guest access. auth.mjs uses salted scrypt password hashes, rate limits login and registration, and sets a seven-day JWT in an HttpOnly, SameSite Strict cookie. Each login replaces the previous session key. Logout revokes it. The server scopes subscription queries and budget updates to the authenticated user.
- POST /api/register, /api/login and /api/logout handle sessions. GET /api/me returns the current profile. PUT /api/budget accepts a numeric budget in rupees. Send JSON for all writes.

- React and Vite render the dashboard and native form dialog in main.jsx. The browser stores the theme locally.
- Express on Node.js serves the production build and JSON API. GET and POST use /api/subscriptions. PUT and DELETE use /api/subscriptions/:id. PUT expects all plan fields.
- api.mjs validates input and uses Mongoose to persist subscriptions in MongoDB. The server accepts only known fields.
- billing.mjs calculates costs in paise and projects renewals from the original billing date. A January 31 plan renews on February's last day and returns to March 31. Dates follow the browser's local calendar.

## Tests

Run `npm test` with MongoDB running locally. Tests cover date boundaries, spending totals, invalid input and database operations in a randomly named test database. For browser checks, build first and install Google Chrome. In PowerShell run the following commands.

```powershell
$env:UI_TEST='1'
npm test
```

API tests cover expired and revoked sessions and cross-account isolation. Browser checks include registration, logout, re-login, saved budgets, cancellation, deletion, CSV export, demo search and mobile width. The browser run regenerates dashboard.png with sample data.

## Limitations

Designed for localhost. Use HTTPS with secure cookies for production. Email verification and password recovery are outside this build. One session is active per account. Older unowned records are excluded from account dashboards, and legacy browser budgets must be re-entered. Changing a status does not cancel a provider subscription. Renewal notices appear in the dashboard only.

## AI development experience

Codex assisted with implementation, tests and documentation.

### Code0 activity 1 — Architecture and data flow review

Code0 traced requests from React through Express to MongoDB and suggested extending budget tests. A separate source review with Codex checked those suggestions against the implementation. In particular, `main.jsx` already imports categories from `billing.mjs`, and `test.mjs` already uses a unique database per run and checks subscription ownership.

The review identified a narrower gap in budget coverage. Codex added API tests that save a fractional budget, reject invalid values without changing the saved amount, verify two accounts can hold different budgets and reset a budget to zero. All three test groups passed with `npm test`.

### Code0 activity 2 — Authentication and sign-in experience

Code0 reviewed the account flow and suggested password visibility controls, clearer session messages, handling non-JSON API responses and tests for session rotation. Codex checked the existing React forms and Express middleware. Registration already displayed the minimum password length. The existing tests covered expiry and logout but did not check whether signing in again invalidated the previous session.

Codex added a Show/Hide control, clarified the session-ended message and added a readable fallback for unexpected server responses. Chrome tests verified that toggling visibility preserves the password and that sign-in succeeds on retry after a simulated HTML error. API tests confirmed that signing in again invalidates the old cookie and that the current cookie works alongside other cookies. All three test groups passed using an isolated local MongoDB instance. Set `TEST_MONGO_PORT` to test on a different local port.

### Code0 activity 3 — MongoDB and subscription API review

Code0 suggested schema validation and raised concerns about the update route and email indexing. Codex traced the middleware in `api.mjs` and confirmed that `check` populates `res.locals.plan` before the update runs. Inspection of the local users collection confirmed the unique email index already exists.

The form, API and Mongoose schema now share the allowed categories and billing cycles. Codex enabled update validators and used `lean()` for read-only subscription lists. New tests checked that edits persist and that rejected updates leave the saved subscription unchanged. All four test groups passed, including the Chrome workflow, against an isolated MongoDB instance.
