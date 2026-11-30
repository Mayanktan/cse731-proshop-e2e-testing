# End-to-end testing of the ProShop MERN e-commerce app

CSE731 Software Testing, course project, Term I 2026-27.
Team: IMT2023012 and IMT2023049

This repository holds:

- **`app/`**: the web application under test, [ProShop v2](https://github.com/bradtraversy/proshop-v2). It is an open-source MERN e-commerce app (MongoDB, Express, React, Node.js) under the MIT licence. It was imported unmodified from upstream commit `e23e3a8`. Every later change in `app/` is a fix for a defect found by the tests (see [Defects](#defects-found-and-fixed)).
- **`tests/`**: the Playwright end-to-end test suite. It has 131 test cases (145 counting parameterised variants), giving 219 executions per run across Chromium, WebKit and the API project. A Firefox project is also configured.
- **`postman/`**: a Postman collection of API and bypass checks, which can be run headless with Newman.
- **`scripts/`**: a one-command test environment with an embedded MongoDB, a PayPal API stub and the app's own seeder. It needs no Docker, no MongoDB install and no PayPal account.
- **`reports/`**: archived results of the same suite against the original code (`baseline/`) and the fixed code (`final/`).
- **`docs/`**: the project report ([`IMT2023012_IMT2023049_CSE731_Project_Report.pdf`](docs/IMT2023012_IMT2023049_CSE731_Project_Report.pdf)) and the scripts that build it.
- **`docs/guides/`**: two explanatory guides for the team. `Guide-1-Project-Explained.pdf` covers what we did and how, with diagrams. `Guide-2-Run-and-Results.pdf` covers how to run everything, read the results and present them. Rebuild them with `npm run guides`.

## Results at a glance

| Run | Executions | Passed | Failed | Pass rate |
|---|---:|---:|---:|---:|
| Original ProShop (`reports/baseline`) | 219 | 130 | 89 | 59.4 % |
| After fixes (`reports/final`) | 219 | 219 | 0 | 100 % |

There are 31 defects, all fixed: 1 critical, 6 high, 16 medium and 8 low. 29 of them are detected by automated tests that fail on the original code and pass on the fixed code. The other two came from installation and code review: the lockfile and a latent hook bug.

## Requirements

- Node.js 20 or newer (developed on Node 22) and npm.
- About 2 GB of free disk space for the browsers and the MongoDB binary, which are downloaded on first use.
- Internet access during setup only. The tests run fully offline.

## Install

```bash
git clone https://github.com/Mayanktan/cse731-proshop-e2e-testing.git proshop-e2e && cd proshop-e2e
node scripts/setup.mjs
```

`setup.mjs` does the following:

1. Installs the test-harness dependencies.
2. Runs `npm ci` for the ProShop backend and frontend.
3. Builds the React frontend.
4. Downloads Chromium, Firefox and WebKit for Playwright.

## Run the application

```bash
npm run app:start          # http://localhost:5055
```

This starts an embedded MongoDB and a PayPal stub, seeds the database with the app's sample data, and serves the backend and the built frontend on one port.

Seeded accounts:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@email.com` | `123456` |
| Customer | `john@email.com` | `123456` |

## Run the tests

```bash
npm test                                   # everything: api + chromium + firefox + webkit
npx playwright test --project=chromium     # one browser (plus the API tests it depends on)
npx playwright test --grep @bypass         # one technique: @auth @workflow @admin @security @session @network @validation @bypass
npm run test:report                        # open the HTML report (traces and screenshots of failures)
node scripts/summarize-results.mjs         # pass/fail summary of the last run
node scripts/archive-results.mjs final     # copy the last run to reports/final (local paths removed)
npm run report:pdf                         # rebuild the PDF report from reports/baseline + reports/final
```

Playwright starts the test environment by itself, or reuses one that `npm run app:start` already started. A setup project re-seeds the database before every run. Tests that place orders create their own products, so runs are independent and can run in parallel.

### Postman / Newman

```bash
npm run app:start        # in a second terminal
npm run postman          # runs postman/ProShop-API-bypass.postman_collection.json
```

To use the Postman app instead, import the collection and `postman/local.postman_environment.json`.

### Re-running the suite against the original code

```bash
git worktree add ../proshop-original 1b0cc8f     # the last commit before any fix
ln -s "$PWD/app/node_modules" ../proshop-original/app/node_modules
ln -s "$PWD/app/frontend/node_modules" ../proshop-original/app/frontend/node_modules
(cd ../proshop-original/app/frontend && npx react-scripts build)
APP_DIR=../proshop-original/app APP_PORT=5056 MONGO_PORT=27028 PAYPAL_STUB_PORT=5098 \
  npx playwright test --project=api --project=chromium --project=webkit
```

## Test suite

| Suite | File | Technique | Cases |
|---|---|---|---:|
| Registration and authentication | `tests/e2e/auth.spec.ts` | E2E workflow | 12 |
| Shopping and checkout (critical workflow) | `tests/e2e/checkout.spec.ts` | E2E workflow, test oracle for prices | 10 |
| Admin management (CRUD) | `tests/e2e/admin.spec.ts` | E2E workflow | 6 |
| Unauthorized access (UI) | `tests/e2e/unauthorized.spec.ts` | Route guards, IDOR | 5 |
| Session data manipulation | `tests/e2e/session.spec.ts` | **Session-data based**: forged/tampered/expired tokens, edited localStorage, user-session replay | 11 |
| Network failures | `tests/e2e/network.spec.ts` | Fault injection: `page.route`, `setOffline` | 12 |
| Form validation | `tests/e2e/validation.spec.ts` | Equivalence classes, boundary values | 11 |
| Bypass via the UI | `tests/e2e/bypass-ui.spec.ts` | **Bypass testing**: DOM edits, request rewriting, skipped steps | 7 |
| Access control (API) | `tests/api/access-control.api.spec.ts` | Unauthorized access | 9 |
| Bypass, value level | `tests/api/bypass-value.api.spec.ts` | **Bypass testing** (Offutt et al.) | 14 (26 with parameters) |
| Bypass, parameter level | `tests/api/bypass-parameter.api.spec.ts` | **Bypass testing** | 15 |
| Bypass, control-flow level | `tests/api/bypass-control-flow.api.spec.ts` | **Bypass testing** | 10 |
| Business rules | `tests/api/business-rules.api.spec.ts` | Oracle, boundary values | 8 (10 with parameters) |
| Robustness (runs last) | `tests/destructive/upload-robustness.spec.ts` | Crash detection | 1 |

The page objects are in `tests/pages/shop.ts`. Fixtures, the API client, token helpers and test data are in `tests/support/`.

## Defects found and fixed

The full reports, with steps to reproduce, expected and actual behaviour and the fix, are in the project report (`docs/`) and in `docs/bugs.mjs`.

| ID | Severity | Defect |
|---|---|---|
| BUG-01 | Critical | Upload request without a file crashes the server |
| BUG-02 | High | Image upload needs no login |
| BUG-03 | High | Any user can read/pay another customer's order (IDOR) |
| BUG-04 | High | Order quantities not validated (negative, fractional, above stock) |
| BUG-05 | High | Stock never reduced; products oversold |
| BUG-06 | High | Review rating not validated (rating 100 accepted) |
| BUG-07 | High | Orders with totals like $33.00 can never be paid |
| BUG-08 | Medium | Session token valid after logout |
| BUG-09 | Medium | Deleted account's session causes 500s |
| BUG-10 | Medium | Frontend crashes on network errors at checkout/order page |
| BUG-11 | Medium | "Place Order" enabled with an empty cart |
| BUG-12 | Medium | Double click creates two orders |
| BUG-13 | Medium | Pagination links do not navigate |
| BUG-14 | Medium | Search for "(" or "*" fails; bad page numbers give 500 |
| BUG-15 | Medium | Registration accepts malformed emails; missing fields give 500 |
| BUG-16 | Medium | Email addresses are case-sensitive |
| BUG-17 | Medium | Product edit accepts negative price/stock |
| BUG-18 | Medium | Order creation trusts/omits client parameters |
| BUG-19 | Low | Shipping form accepts spaces only |
| BUG-20 | Medium | Delivered before payment; paid twice |
| BUG-21 | Medium | Login accepts operator objects (NoSQL injection payload) |
| BUG-22 | Low | Malformed order id gives 500 |
| BUG-23 | Low | 401 instead of 403 for customers on admin endpoints |
| BUG-24 | Medium | Updating a user without isAdmin removes admin rights |
| BUG-25 | Medium | Uploaded images not served in production |
| BUG-26 | Low | Email already in use gives 500 |
| BUG-27 | Low | Rejected payments answered with 500 |
| BUG-28 | Low | Logout while offline fails silently |
| BUG-29 | Medium | Admin user list returns password hashes |
| BUG-30 | Low | Upstream package-lock.json out of sync (`npm ci` fails) |
| BUG-31 | Low | Password hook missing `return` after `next()` |

## Browser compatibility

The same UI specs run in Chromium, Firefox and WebKit (Safari's engine). The archived results cover Chromium and WebKit, which gave identical outcomes in both runs.

The Firefox project is configured (`npx playwright test --project=firefox`). Its results are not part of the archived runs; to add them, run it, archive the run with `node scripts/archive-results.mjs final`, and rebuild the report.

## Repository history

```text
Import ProShop v2 (unmodified)  ->  add test suite  ->  baseline run
  ->  backend fixes  ->  frontend fixes  ->  missing pieces  ->  final run
```

Use `git log` and `git show <commit>` to see each fix next to the defects it closes.
