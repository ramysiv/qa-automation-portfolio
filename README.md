# QA Automation Portfolio

[![CI](https://github.com/ramysiv/qa-automation-portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/ramysiv/qa-automation-portfolio/actions/workflows/ci.yml)
![Playwright](https://img.shields.io/badge/Playwright-1.65-2EAD33?logo=playwright&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![SQL](https://img.shields.io/badge/SQL-SQLite_validation-003B57?logo=sqlite&logoColor=white)
![BDD](https://img.shields.io/badge/BDD-Gherkin-23D96C?logo=cucumber&logoColor=white)
![k6](https://img.shields.io/badge/k6-performance-7D64FF?logo=k6&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Repo](https://img.shields.io/badge/GitHub-ramysiv%2Fqa--automation--portfolio-181717?logo=github)](https://github.com/ramysiv/qa-automation-portfolio)

A production-style **test automation framework** built the way I build them on real teams:
UI (E2E) + API contract tests + **SQL / database validation** + **BDD (Gherkin)** + performance checks,
containerised and wired into CI/CD with fast feedback, readable reports and zero local setup.

> **Author:** Ramy Bezerra — Senior QA Engineer & Automation Specialist · [GitHub @ramysiv](https://github.com/ramysiv)

---

## What's inside

| Layer                   | Tooling                                                                                                                              | Target (public demo systems)                                                                                                                           | Where                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------- |
| **UI / E2E**            | Playwright + TypeScript, Page Object Model, custom fixtures                                                                          | [SauceDemo](https://www.saucedemo.com)                                                                                                                 | `tests/ui`, `src/pages`               |
| **API / contract**      | Playwright `APIRequestContext`, [zod](https://zod.dev) schemas, typed client                                                         | [Restful-Booker](https://restful-booker.herokuapp.com) (full CRUD + auth) and [JSONPlaceholder](https://jsonplaceholder.typicode.com) (read contracts) | `tests/api`, `src/api`, `src/schemas` |
| **SQL / DB validation** | Node's built-in `node:sqlite` (in-process SQLite, zero native builds), parameterised SQL, Playwright runner                          | Self-contained schema (users, products, orders, order_items, bookings) + a live Restful-Booker → SQLite consistency check                              | `tests/db`, `src/db`                  |
| **BDD / Gherkin**       | [`playwright-bdd`](https://github.com/vitalets/playwright-bdd): `.feature` files → native Playwright tests, reusing the Page Objects | [SauceDemo](https://www.saucedemo.com) (login + cart/checkout)                                                                                         | `tests/bdd`                           |
| **Performance**         | [k6](https://k6.io) with scenarios, tags and SLO thresholds                                                                          | JSONPlaceholder                                                                                                                                        | `performance/`                        |
| **Containers**          | Official Playwright Docker image + Compose                                                                                           | –                                                                                                                                                      | `Dockerfile`, `docker-compose.yml`    |
| **CI/CD**               | GitHub Actions: static checks → parallel API/UI jobs → HTML report artifacts → optional k6                                           | –                                                                                                                                                      | `.github/workflows/ci.yml`            |

**Test inventory:** 91 tests

| Project       | Tests | Scope                                                                            |
| ------------- | ----- | -------------------------------------------------------------------------------- |
| `ui-chromium` | 13    | Login, inventory, checkout (POM)                                                 |
| `ui-mobile`   | 4     | `@smoke` subset on a Pixel 7 viewport                                            |
| `api`         | 21    | Restful-Booker CRUD/auth/negative + JSONPlaceholder contracts                    |
| `db`          | 38    | Integrity, aggregations, API↔DB consistency, idempotency/rollback, SQL injection |
| `bdd`         | 15    | 2 `.feature` files: 6 scenarios + 3 outlines (Gherkin) over the same POM         |

## Architecture

```mermaid
flowchart LR
    subgraph Tests["tests/"]
        UI["ui/*.spec.ts"]
        API["api/*.spec.ts"]
        DB["db/*.spec.ts"]
        BDD["bdd/features/*.feature<br/>bdd/steps/*.ts"]
    end
    subgraph Src["src/"]
        FX["fixtures/<br/>(DI of page objects & clients)"]
        PO["pages/<br/>Page Objects"]
        CL["api/<br/>BookerClient"]
        SC["schemas/<br/>zod contracts"]
        HP["helpers/<br/>builders, assertContract"]
        DT["data/<br/>test data"]
        DBL["db/<br/>schema, repository, sync"]
    end
    UI --> FX --> PO
    API --> FX --> CL
    BDD -->|steps| FX
    DB --> FX --> DBL
    DBL -->|node:sqlite| SQ[(in-memory SQLite)]
    DB -->|HTTP| RB
    CL --> SC
    API --> HP --> SC
    PO --> DT
    PO -->|browser| SD[(SauceDemo)]
    CL -->|HTTP| RB[(Restful-Booker)]
    API -->|HTTP| JP[(JSONPlaceholder)]
    K6["performance/load-test.js (k6)"] -->|HTTP| JP
```

```
.
├── .github/workflows/ci.yml    # lint/typecheck → API + DB + BDD + UI (matrix) → Docker → optional k6
├── performance/                # k6 script (profiles + thresholds) and docs
├── src/
│   ├── api/                    # Typed API client (Restful-Booker)
│   ├── data/                   # Test data / constants
│   ├── db/                     # SQLite layer: schema, seed, transactional repository, API→DB sync
│   ├── fixtures/               # Playwright fixtures: UI (index.ts), API (api.ts), DB (db.ts)
│   ├── helpers/                # Data builders, contract assertion helper
│   ├── pages/                  # Page Objects (Base, Login, Inventory, Cart, Checkout)
│   └── schemas/                # zod schemas = executable API contracts
├── tests/
│   ├── api/                    # CRUD, auth, negative and contract specs
│   ├── bdd/
│   │   ├── features/           # login.feature, checkout.feature (Gherkin)
│   │   └── steps/              # step definitions + scenario-scoped "world" fixture
│   ├── db/                     # database-validation.spec.ts
│   └── ui/                     # login, inventory, checkout specs
├── Dockerfile · docker-compose.yml
└── playwright.config.ts        # projects: ui-chromium, ui-mobile, api, db, bdd
```

### Design decisions

- **Page Object Model + fixtures.** Specs read like business scenarios; locators live in one place.
  Fixtures inject page objects and an authenticated state, so tests stay short and independent.
- **Resilient locators.** `getByTestId` (mapped to SauceDemo's `data-test`) and role-based locators.
  No `waitForTimeout`, enforced by ESLint (`eslint-plugin-playwright`).
- **Contracts as code.** API responses are validated with **zod** schemas through `assertContract()`,
  which prints precise field-level diffs when a contract drifts.
- **Self-cleaning data.** The `seededBooking` fixture creates data via API and deletes it in teardown,
  so tests are isolated and safe to run in parallel against a shared public service.
- **Fast feedback.** `@smoke` tag for quick checks, fully parallel execution, retries only in CI
  (with trace/video on first retry) and a mobile-viewport smoke project.
- **SQL validation without infrastructure.** The DB layer uses Node's built-in `node:sqlite`:
  no native compilation, no service container, works identically on laptops, Docker and Ubuntu runners.
  Every test gets a fresh seeded in-memory database through a fixture, so tests are isolated and parallel-safe.
  Foreign keys are switched on explicitly (`PRAGMA foreign_keys = ON`; SQLite ships with them off) and
  money is stored as integer cents to avoid floating-point drift.
- **What the DB suite proves:** referential integrity (`RESTRICT`/`CASCADE`, orphan queries), `CHECK`/`UNIQUE`/`NOT NULL`
  constraints and a trigger; order totals reconciled against `SUM(quantity × unit_price)`; API→DB mirroring with
  idempotent upserts; idempotency keys and all-or-nothing transactions (rollback on stock failure);
  SQL-injection safety with a negative control proving string concatenation _would_ be exploitable.
- **BDD that reuses the framework.** Gherkin scenarios (`Background`, `Scenario Outline`, data tables,
  `@bdd` / `@smoke` tags) compile to native Playwright tests via `bddgen`; step definitions are thin
  and delegate to the same Page Objects and fixtures as the plain specs, so there is no duplicated locator logic.
- **Quality gates.** `tsc --noEmit` (strict + `noUncheckedIndexedAccess`), ESLint, Prettier.
- **Pinned toolchain.** Playwright version is pinned and matches the Docker image tag.

## Getting started

Prerequisites: Node.js ≥ 22.13 (required by the built-in `node:sqlite` module).

```bash
git clone https://github.com/ramysiv/qa-automation-portfolio.git
cd qa-automation-portfolio
npm ci
npx playwright install chromium     # add --with-deps on Linux CI/containers
cp .env.example .env                # optional: override targets/credentials
```

### Run locally

```bash
npm test                  # everything (generates BDD specs first, then UI + API + DB + BDD)
npm run test:ui           # UI only (chromium)
npm run test:api          # API only
npm run test:db           # SQL / database validation (no browser needed)
npm run test:bdd          # Gherkin scenarios (bddgen + Playwright)
npm run bddgen            # only regenerate specs from .feature files
npm run test:smoke        # @smoke subset (UI + BDD)
npm run test:headed       # watch the browser
npm run report            # open the last HTML report
npm run verify            # typecheck + lint + format check
```

### Run in Docker

```bash
docker compose build
docker compose run --rm tests                      # full suite
docker compose run --rm tests --project=api        # only API tests
docker compose run --rm tests --project=db         # SQL validation only
docker compose run --rm tests --project=bdd        # Gherkin scenarios only
docker compose --profile perf run --rm k6          # k6 smoke test
# Reports land in ./playwright-report and ./test-results
```

### Performance (k6)

```bash
k6 run performance/load-test.js                       # smoke profile (15s, 1 VU)
k6 run -e PROFILE=load performance/load-test.js       # ramp to 10 VUs
```

Thresholds fail the run (non-zero exit) when SLOs are breached: `p(95)<800ms`, `p(99)<1500ms`,
`http_req_failed<1%`, `checks>99%`, plus per-endpoint latency. See [`performance/README.md`](performance/README.md).

### CI/CD (GitHub Actions)

| Job             | Trigger                                                     | What it does                                                     |
| --------------- | ----------------------------------------------------------- | ---------------------------------------------------------------- |
| `static-checks` | every push/PR                                               | `tsc`, ESLint, Prettier                                          |
| `api-tests`     | after static checks                                         | Playwright API project; uploads HTML report                      |
| `db-tests`      | after static checks                                         | Playwright `db` project (in-process SQLite); uploads report      |
| `bdd-tests`     | after static checks                                         | `bddgen` + Playwright `bdd` project (Chromium); uploads report   |
| `ui-tests`      | after static checks                                         | matrix `ui-chromium` / `ui-mobile`; uploads HTML report + traces |
| `docker-build`  | after static checks                                         | builds the image and smoke-runs it                               |
| `k6-load-test`  | nightly schedule or manual (`workflow_dispatch` → _run_k6_) | k6 with thresholds; uploads JSON summary                         |

Reports are published as workflow **artifacts** (`playwright-report-*`). Download and open `index.html`,
or run `npx playwright show-report <folder>`. A nightly schedule detects drift in the third-party targets.

## Notes on the test targets

SauceDemo, Restful-Booker and JSONPlaceholder are free, public sandboxes built for practice.
Restful-Booker data is shared and periodically reset, so tests create their own data and clean up.
JSONPlaceholder simulates writes (it echoes them but does not persist), which the tests document explicitly.
Retries on the API project absorb the occasional cold-start latency of free hosting.

## How this maps to a Senior QA / SDET role

- Designing **maintainable automation architecture** (POM, fixtures, builders, typed clients).
- Shifting left with **API contract testing**, **SQL/data-layer validation** and fast, parallel pipelines.
- **BDD collaboration**: living documentation in Gherkin that stays executable and reuses the automation core.
- **CI/CD ownership**: quality gates, artifacts, containerised and reproducible runs.
- **Non-functional** testing with SLO-driven thresholds (k6).
- Pragmatic risk-based coverage: smoke vs. regression, positive vs. negative paths.

Related work: [`demoqa-automation-cypress`](https://github.com/ramysiv/demoqa-automation-cypress) (Cypress).

### Roadmap

- [ ] Game QA automation sample (Godot/Unity: headless smoke tests, GUT/GdUnit4, crash & perf telemetry checks)
- [ ] Visual regression with Playwright screenshots
- [ ] Allure / trend reporting
- [ ] Accessibility checks with `@axe-core/playwright`

## GitHub repository metadata (recommended)

**Description**

> Senior QA automation portfolio: Playwright + TypeScript (UI, API, SQL/DB validation, BDD/Gherkin), k6 performance, Docker and GitHub Actions CI.

**Topics**

`playwright` · `typescript` · `qa-automation` · `api-testing` · `bdd` · `gherkin` · `sql` · `k6` · `docker` · `github-actions`

With the GitHub CLI:

```bash
gh repo edit ramysiv/qa-automation-portfolio \
  --description "Senior QA automation portfolio: Playwright + TypeScript (UI, API, SQL/DB validation, BDD/Gherkin), k6 performance, Docker and GitHub Actions CI." \
  --add-topic playwright,typescript,qa-automation,api-testing,bdd,gherkin,sql,k6,docker,github-actions
```

## License

[MIT](LICENSE) © Ramy Bezerra
