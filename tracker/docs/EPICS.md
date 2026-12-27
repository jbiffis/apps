# Epics — status tracker

> **Resumable work log.** If a new agent picks this up, read this file first, then `README.md` + `CLAUDE.md`. Update this file as work progresses.

## Status legend

- 🟢 **Done** — merged to main
- 🟡 **In progress** — actively being worked on; see "Current work" below
- 🔵 **Blocked** — waiting on external input (decision, secret, deploy access)
- ⚪ **Not started**

## Current work

**Epic:** Phase 1 screens complete (6–9). Remaining: Epic 10 — deploy + initial users (owner-gated; agent is fenced out of the prod tracker stack).
**Branch:** Epics 1-9 are merged to `main`.

**Epics 1–9 signed off (1–8 on 2026-05-20, 9 on 2026-05-21).** Java is 21. Backend on `main`, suite 31 green. Frontend on `main`: scaffold, login/guard/logout, Home, Entry, History — plus refinements: case-insensitive login, catalog tree-truncation fix (Epic 3 note), hierarchical tracker picker, long-press Edit/Delete on Today (+ `PUT /logged-events/{id}`). Local test env at `tracker/testenv` (4 users / `test123`, ~11.5k events across all 42 trackers — `./run.sh`). In-browser visual checks aren't done headless — owner confirms via the test env / deploy.

**Frontend data layer:** `hooks/useApi.js` (GET → `{data,loading,error,reload}`). Auth/token in `auth.js`; `api.js` attaches Bearer + clears session on 401. Catalog helpers in `lib/catalog.js`, formatting in `lib/format.js`.

**Refinement (2026-05-21): long-press Edit/Delete on the Today list.** Long-pressing (or right-clicking) a Today row opens an `ActionSheet` (Edit / Delete). Delete removes the entry and shows an undo toast (re-creates from the row data). Edit opens the Entry screen in edit mode (`/log/:slug?edit=<id>`), prefilled, saving via the new `PUT /api/logged-events/{id}` (user-scoped in-place update; another user's id → 404). Backend: `LoggedEventService.update` (flushes option deletes before re-insert to avoid the unique-constraint clash), 31 tests green.

**Next (Epic 10): Deploy + initial users** — owner-gated. The agent is fenced out of the prod `tracker` Komodo stack (own stack, ungranted), so deploying the built `dist/` + backend image and running the `set-password` ritual for the real users is the owner's task. Phase 2 candidates: Stats/Me tabs, cursor pagination for History (`nextCursor`), long-press reorder, soft-delete.

**Test infra note:** the JUnit suite now runs two ways — Testcontainers (CI / Docker-compatible hosts) *or* against an external Postgres via `TRACKER_TEST_DB_URL` (this dev box, where Testcontainers can't talk to Docker 29.x). `AbstractIntegrationTest` picks automatically. The reproduce recipe is in the Epic 4 proof block.

**Frontend dev:** `cd tracker/frontend && npm install && npm run dev` (Vite at :5173, proxies `/tracker/api`→`localhost:8080/api`). After any frontend change, `npm run build` and **commit `dist/`** — Komodo deploy is restart-only and bind-mounts the committed build. The agent is fenced out of the prod `tracker` Komodo stack, so deploy + the in-browser visual check stay with the owner.

**Next (Epic 7): Home screen** — replace the `pages/Home.jsx` placeholder with real data: greeting, top-3 hero cards from `GET /api/home/hero`, "All trackers" 4-col grid from `GET /api/event-types` tree, "Today" list from `GET /api/home/today`, FAB. Add `AppShell` + `BottomNav` (only Home wired). Use `src/api.js` (`api.get`) — it already attaches the Bearer token and clears the session on 401. The icon set + `DynamicIcon` map `event_types.icon` values. Read `docs/DESIGN.md` (cards/tiles/app bar/bottom nav) + `docs/API.md` (home + catalog).

**Epic 3 recap (Catalog API):** `GET /api/event-types` (audience-filtered tree, `?include=all` bypass), `GET /api/event-types/{slug}`, `POST /api/event-types` (creates a shared non-seed type, auto-slugified from name), `DELETE /api/event-types/{id}` (creator-only, non-seed-only), `GET /api/property-presets`. Verified against throwaway Postgres: 26 presets, tree with categories+children, `lady-stuff` (female) visible to carley / hidden from jeremy / shown to jeremy with `?include=all`, leaf hydration (headache → severity-1-5 + headache-location-multi), create→204-delete by creator, seed delete→403, unknown→404.

Design notes for Epic 3 (mirror these going into Epic 4):
- `EventType`/`EventProperty` use **plain UUID** `parentId`/`createdBy`/`presetId` (not @ManyToOne) so `CatalogService` assembles the tree from 3 bulk queries — no lazy loading (open-in-view is off).
- `PropertyPreset.options` is a `JsonNode` mapped with `@JdbcTypeCode(SqlTypes.JSON)` — serializes as raw JSON in responses.
- `UserService` split out from `AuthService` (as predicted) — `currentGender()` drives audience filtering.
- Errors: added `exception/` package + `ApiExceptionHandler` (@RestControllerAdvice) for the uniform `{error,message}` shape (not_found/forbidden/conflict/validation_failed). Epic 4+ should throw these.

**Next (Epic 4): Logged events API — privacy-critical.** Every read/write MUST filter by `CurrentUser.id()`. No `findAll` on logged_events. See `docs/API.md` logged-events + home sections and the TC-4.x cross-user isolation cases in `docs/TEST_CASES.md`.

**Backend smoke-test note** (still relevant): Testcontainers can't reach Docker 29.x from this box (docker-java negotiates API 1.32, daemon needs ≥1.40). Two ways around it now: (a) the full JUnit suite via `TRACKER_TEST_DB_URL` against an external Postgres (see Epic 4 proof block), or (b) build the jar and boot against a throwaway `postgres:16-alpine` for manual curl checks.

> **Smoke-test note for future agents:** `./mvnw test` (Testcontainers) does **not** work against very new Docker daemons (29.x) with this Testcontainers version — the bundled docker-java client negotiates API 1.32, which the daemon rejects ("client version 1.32 is too old, minimum 1.40"). Pinning `DOCKER_API_VERSION` didn't help. Instead of fighting it, Epic 1 was verified the prod-equivalent way: built the jar (`mvn -DskipTests package`), booted it against a throwaway `postgres:16-alpine` container on a private network, and confirmed:
> - Flyway **applied all 4 migrations** cleanly, `validate` passed (no Hibernate drift).
> - All 6 tables + `flyway_schema_history` created.
> - Seed counts: **26** property_presets, **52** event_types, **59** event_properties, **2** users.
> - `GET /api/health` → `{"ok":true,"app":"tracker","version":"0.0.1-SNAPSHOT"}`.
>
> If someone wants the Testcontainers path green, bump Testcontainers (and transitively docker-java) — but that needs sign-off per CLAUDE.md ("don't bump versions unless asked").

**Epic 2 plan:** replace permit-all `SecurityConfig` with a stateless JWT filter chain. `User` entity/repo/service, `JwtService` (HS256, secret from `tracker.jwt.secret`), `JwtAuthFilter`, `CurrentUser` helper, `AuthController` (`POST /api/auth/login`), DTOs as records. Only `/api/auth/**` permit-all; everything else authenticated. BCrypt password checks. Testcontainers tests for login happy-path / wrong-password 401 / missing-token 401 (will run them via the real-postgres boot pattern above since Testcontainers itself is blocked).

**If you need to take over:** `git log` this branch for the latest commit, then update this section.

---

## Phase 1 epics

Scope: **Home + Entry + basic history**, two seeded users (Carley, Jeremy). Stats/Me/long-press-reorder are Phase 2.

### Epic 1 — Backend scaffold + schema 🟢 (signed off 2026-05-20)

Set up the Spring Boot project, get Postgres talking, run migrations, expose a health check.

- [x] `tracker/backend/pom.xml` (Spring Boot 3.4.1, Java 21, web, jpa, security, validation, flyway, postgres, h2-test, testcontainers, jjwt)
- [x] `tracker/backend/mvnw` + `mvnw.cmd` + `.mvn/wrapper/`
- [x] `tracker/backend/Dockerfile` (multi-stage temurin 21 jdk → jre, runs as non-root `tracker` user)
- [x] `tracker/backend/run.sh`
- [x] `tracker/backend/.gitignore`
- [x] `tracker/backend/.dockerignore`
- [x] `src/main/java/com/biffis/tracker/TrackerApplication.java`
- [x] `src/main/resources/application.properties` (env-driven DB + app config)
- [ ] ~~`src/main/resources/application-dev.properties` (H2 in-memory)~~ — skipped; H2 doesn't support `gen_random_uuid()` or `jsonb`, so dev uses real Postgres via compose
- [x] `src/main/resources/db/migration/V1__schema.sql` (all 6 tables + indexes + FKs + CHECK constraints)
- [x] `src/main/resources/db/migration/V2__seed_presets.sql` (26 presets)
- [x] `src/main/resources/db/migration/V3__seed_event_types.sql` (full catalog from `SEED_CATALOG.md`)
- [x] `src/main/resources/db/migration/V4__seed_users.sql` (Carley + Jeremy with placeholder bcrypt; passwords reset out-of-band on prod)
- [x] `config/SecurityConfig.java` — Epic 1 permit-all placeholder; Epic 2 will replace
- [x] `controller/HealthController.java` — `GET /api/health` → `{"ok": true, "app": "tracker", "version": "0.0.1-SNAPSHOT"}`
- [x] `compose.yaml` additions: `tracker-backend`, `tracker-db`, `tracker-net` network, `tracker-uploads` volume; mount `tracker-proxy.conf` into `web`
- [x] `tracker-proxy.conf` at repo root (API only for now; frontend block commented out for Epic 5)
- [x] `Dockerfile` updated to COPY new proxy conf
- [x] `.env.example` (top-level) with `TRACKER_DB_PASSWORD`, `TRACKER_JWT_SECRET` keys (no values)
- [x] Top-level `.gitignore` (covers `.env`, tracker dev artifacts)
- [x] `tracker/` added to `.dockerignore` (prevent source from being bundled into Apache image)
- [x] `mvnw package` builds cleanly
- [x] `TrackerApplicationTests` smoke test (Testcontainers Postgres + Spring context load + Flyway run)
- [x] **Smoke test on a machine with Docker** — Testcontainers blocked by Docker 29.x API-version mismatch (see Current work note); verified instead by booting the jar against a throwaway `postgres:16-alpine`: all 4 migrations applied, `validate` passed, health 200, seeds correct (26/52/59/2).
- [ ] **Verify on prod** (`curl https://apps.biffis.com/tracker/api/health` returns 200) — gated on deploy; tracked in Epic 10.
- [x] Commit + push (Epic 1 code)

**Definition of done:** `docker compose up tracker-db tracker-backend` from a clean checkout boots the API, Flyway applies all four migrations, `curl https://apps.biffis.com/tracker/api/health` returns 200 on prod.

---

### Epic 2 — Auth (Spring Security + JWT) 🟢 (signed off 2026-05-20)

Per-user login, JWT issuance, auth filter, current-user helper.

- [x] `model/User.java` (entity)
- [x] `repository/UserRepository.java`
- [x] `service/AuthService.java` (login: load by username + bcrypt verify + issue token) — folded the planned `UserService` responsibilities in here; a separate UserService can split out in Epic 3 when catalog needs user lookups by gender.
- [x] `config/SecurityConfig.java` (stateless, JWT filter chain, CSRF off). **Refinement:** only `/api/auth/login` + `/api/health` are permit-all, not all of `/api/auth/**` — `/api/auth/me` requires a token. `@ConditionalOnWebApplication` so the CLI run doesn't build a servlet chain. `PasswordEncoder` lives in `config/PasswordConfig.java` (always-on, used by both web + CLI).
- [x] `security/JwtService.java` (HS256, sign + parse + validate; secret ≥32 bytes enforced at startup)
- [x] `security/JwtAuthFilter.java`
- [x] `security/CurrentUser.java` helper + `security/AuthUser.java` principal record
- [x] `controller/AuthController.java` — `POST /api/auth/login` → `{token, user}` + `GET /api/auth/me`
- [x] `dto/LoginRequest.java`, `dto/LoginResponse.java`, `dto/UserView.java` (records; UserView never carries the hash)
- [x] CLI: `cli/SetPasswordRunner.java` + `TrackerApplication` runs `set-password <user>` as `WebApplicationType.NONE`. Reads stdin (no echo on a TTY), bcrypts, updates. **Gotcha fixed:** must NOT be `@Transactional` while calling `System.exit` — exit kills the JVM before the tx commits, silently rolling back the write. Spring Data `save()` commits per-call without it.
- [x] Tests: `AuthControllerTest` — login happy path, wrong password 401, unknown user 401, missing token 401, valid token 200, garbage token 401. (`AbstractIntegrationTest` base shares one Testcontainers Postgres.)

**Definition of done:** ✅ verified on aivm (Java 21 jar booted against throwaway Postgres). Login as `carley`/`jeremy` returns a working JWT; `/api/auth/me` returns 200 with the token, 401 without; wrong/unknown creds return 401 `{"error":"invalid_credentials"}`; `set-password` rotates the hash (old pw → 401, new pw → 200 after).

---

### Epic 3 — Catalog API 🟢 (signed off 2026-05-20)

Read + write `event_types`, `event_properties`, `property_presets`. Tree response for home.

- [x] `model/EventType.java` (plain-UUID parent/createdBy, audience, is_category, is_seed)
- [x] `model/EventProperty.java`
- [x] `model/PropertyPreset.java` (jsonb options via `@JdbcTypeCode(SqlTypes.JSON)` on a `JsonNode`)
- [x] Repositories + `CatalogService` with audience filtering by current user gender (+ `UserService` split)
- [x] `controller/EventTypeController.java`: tree (`?include=all`), `/{slug}`, POST create, DELETE
- [x] `controller/PropertyPresetController.java` — `GET /api/property-presets`
- [x] DTOs in `dto/` (records) + `exception/` package & `ApiExceptionHandler` for uniform errors
- [x] Tests: `CatalogControllerTest` — tree shape, audience (carley vs jeremy + include=all), leaf hydration, preset count, create + delete (creator 204 / seed 403 / unknown 404), unauth 401

**Definition of done:** ✅ verified vs throwaway Postgres — Jeremy's default tree excludes `lady-stuff`, Carley's includes it, `?include=all` shows it to both; a POST-created type (audience defaults to `all`) is in the shared tree for everyone. (`create_thenDelete_byCreator` covers create+delete; cross-user *visibility* is inherent since catalog reads have no per-user filter beyond audience.)

**Bug fix (2026-05-20, found while building the test env):** `CatalogService.tree()` converted each root to an immutable `EventTypeView` *inside* the parent/child linking loop. Because nodes iterate by sort order (parents interleaved with children), a root was frozen via `toView()` before all its descendants were linked — silently truncating the tree to ~17 of 42 leaves (`health` showed only `headache`; `mood`, all symptom sub-trees, most meds/food were dropped). Fixed by linking the whole tree first, then mapping roots to views. Added regression test `tree_assemblesAllLevels_noTruncation` (asserts `mood`, `eyes`, the 3-level `double-vision`, and ≥40 leaves). This was a real product bug (Home grid / Entry navigation), not just a seeder issue.

---

### Epic 4 — Logged events API 🟢 (signed off 2026-05-20)

Save and read entries. **User-scoped at every layer** — there is no `findAll`.

- [x] `model/LoggedEvent.java` / `model/LoggedEventOption.java` (option value = JsonNode jsonb)
- [x] Repositories: `findByIdAndUserId`, `deleteByIdAndUserId`, `findScoped(userId, from, to, eventTypeId?, Pageable)`, `countScopedForTypes`. No unbounded queries — every method takes a userId.
- [x] `service/LoggedEventService.java` — every method derives owner from `CurrentUser.id()`; batch hydration (3 queries) for views.
- [x] `controller/LoggedEventController.java`: POST, GET list (`?from=&to=&eventTypeSlug=&limit=`, default 24h / 50, max 200), GET `/{id}`, DELETE `/{id}`.
- [x] `controller/HomeController.java`: `GET /api/home/hero` (medication/water/sleep, hardcoded targets — no goals schema yet), `GET /api/home/today` (today's entries oldest→newest, max 10).
- [x] DTOs (records): LogEventRequest/LogOptionRequest, LoggedEventView (+EventTypeRef/OptionView), LoggedEventsResponse, HeroCard.
- [x] Tests: `LoggedEventControllerTest` (11) — save+read round-trip, unknown type 404, **cross-user 404 on GET/DELETE of another's id**, **list excludes others' events**, filter by type, date-window excludes old, today/hero shapes, unauth 401.

**Definition of done:** ✅ verified by the full JUnit suite run against a real Postgres (see proof below) — `Tests run: 27, Failures: 0, Errors: 0`. Cross-user isolation holds: Jeremy gets 404 on Carley's event id and his list never contains it.

> **Proof (2026-05-20):** ran the whole suite against an external `postgres:16-alpine` (Testcontainers can't negotiate with this box's Docker 29.x; `AbstractIntegrationTest` now falls back to `TRACKER_TEST_DB_URL`). Result:
> ```
> CatalogControllerTest      Tests run: 9,  Failures: 0, Errors: 0
> AuthControllerTest         Tests run: 6,  Failures: 0, Errors: 0
> LoggedEventControllerTest  Tests run: 11, Failures: 0, Errors: 0
> TrackerApplicationTests    Tests run: 1,  Failures: 0, Errors: 0
> ---------------------------------------------------------------
> Tests run: 27, Failures: 0, Errors: 0, Skipped: 0   →  BUILD SUCCESS
> ```
> To reproduce on a host without Testcontainers-compatible Docker:
> ```bash
> docker network create tt && \
> docker run -d --name tt-db --network tt -e POSTGRES_DB=tracker \
>   -e POSTGRES_USER=tracker -e POSTGRES_PASSWORD=pw postgres:16-alpine
> docker run --rm --network tt -v "$PWD":/work -v "$HOME/.m2":/root/.m2 -w /work \
>   -e TRACKER_TEST_DB_URL=jdbc:postgresql://tt-db:5432/tracker \
>   -e TRACKER_TEST_DB_USER=tracker -e TRACKER_TEST_DB_PASSWORD=pw \
>   maven:3.9-eclipse-temurin-21 mvn -B test
> ```

---

### Epic 5 — Frontend scaffold 🟢 (signed off 2026-05-20)

React 19 + Vite SPA (JS) with Tailwind, PWA, JWT-aware fetch client, palette tokens, icon set.

- [x] `tracker/frontend/package.json`, `vite.config.js` (`base: '/tracker/'`, vite-plugin-pwa, dev proxy `/tracker/api`→`:8080/api`)
- [x] `tracker/frontend/eslint.config.js`, `postcss.config.js`, `tailwind.config.js` (tokens mapped to CSS vars, `darkMode: 'class'`)
- [x] `index.html` with Google Fonts preconnect (Nunito + DM Sans + JetBrains Mono)
- [x] `src/main.jsx` (applies stored theme before render), `src/App.jsx` (styled Home placeholder + theme toggle)
- [x] `src/theme.css` (CSS variables from `docs/DESIGN.md`, light `:root` + `.dark`) + `src/theme.js` (light/dark/system, `localStorage tracker.theme`)
- [x] `src/api.js` — base-relative fetch wrapper (`${BASE_URL}api`), `Authorization: Bearer …`, 401 clears session
- [x] `src/auth.js` — token/user storage + JWT-payload decode + `isExpired`/`isAuthenticated`
- [x] `src/icons/index.jsx` — 27 icons (24px/2px/currentColor) per DESIGN.md + `DynamicIcon`
- [x] `public/favicon.svg` + `scripts/generate-icons.mjs` → PWA manifest icons (192/512/maskable/apple)
- [x] `compose.yaml` mounts `./tracker/frontend/dist` at `/var/www/html/tracker`
- [x] `tracker-proxy.conf` serves `/tracker/` (FallbackResource SPA routing + asset/SW cache headers); `/tracker/api/` still proxied to backend

**Deviations from the original plan (intentional):**
- **No `tracker-frontend` nginx container / Dockerfile / nginx.conf.** This repo's other SPAs (book-log, dreamworld) are served as committed `dist/` bind-mounts into the shared Apache `web`; the tracker follows that convention. `dist/` is committed (see `.gitignore`) so Komodo's restart-only deploy can bind-mount it. The frontend carries no secret, so it doesn't belong in the isolated tracker stack.
- `postcss.config.js` (not `.cjs`) — the package is `type: module`.
- Icons authored fresh from the DESIGN.md spec (the `polished-icons.jsx` prototype wasn't in the repo).

**Proof (build + serve, 2026-05-20):**
```
npm install   → added 472 packages, 0 vulnerabilities
npm run lint  → 0 errors (1 react-refresh warning on the icons barrel)
npm run icons → icon-192/512, maskable-512, apple-touch-icon generated
npm run build → 18 modules transformed; dist/index.html + assets + sw.js + manifest; built in ~1.3s
# vite preview smoke (all asset paths are /tracker/-based):
GET /                          → 302 → /tracker/
GET /tracker/                  → 200   (<title>LifeTracker</title>)
GET /tracker/log/water         → 200   (SPA fallback to index.html)
GET /tracker/assets/index.css  → 200
GET /tracker/manifest.webmanifest → 200
```
Reproduce: `cd tracker/frontend && npm install && npm run build && npm run preview`.

**Not verified headless:** the actual in-browser render and the light/dark visual switch (the toggle button is wired to `theme.js`; the build/serve pass but a real browser check is the owner's to do on deploy).

**Definition of done:** `https://apps.biffis.com/tracker/` loads a styled page in both light + dark, installable as a PWA. *(Local build + serve green; prod load gated on the owner's deploy — agent is fenced out of the tracker stack. Tracked in Epic 10.)*

---

### Epic 6 — Login screen 🟢 (signed off 2026-05-20)

- [x] `src/pages/Login.jsx` (form + submit + inline error; 401 → "Incorrect username or password", other → generic; submit disabled until both fields filled; redirects to `state.from` or `/`)
- [x] `src/components/RequireAuth.jsx` auth guard (unauth/expired → `/login`, remembers `from`)
- [x] Logout button in the Home app bar (clears session, redirects to `/login`)
- [x] React Router wired: `BrowserRouter basename=/tracker` in `main.jsx`; routes `/login`, `/` (guarded Home), `*`→`/`. Home extracted to `src/pages/Home.jsx`; greeting now uses `user.displayName`.

**Verified:** login response shape (`{token, user:{id,username,displayName,gender}}`) matches what `Login.jsx`/`Home.jsx` consume. Build: lint 0 errors, 31 modules → dist. Serve (vite preview): `/tracker/`, `/tracker/login`, unknown paths all 200 (SPA fallback). **Not verified headless:** the actual in-browser redirect/login round-trip (needs a running backend + browser) — owner to confirm on deploy.

**Definition of done:** Visiting any path while unauthenticated lands on /tracker/login. Valid creds redirect to home. *(Logic in place + build/serve green; live round-trip gated on deploy.)*

---

### Epic 7 — Home screen 🟢 (signed off 2026-05-20)

- [x] `components/AppShell.jsx` (app bar slot + scrollable content + bottom nav)
- [x] `components/BottomNav.jsx` (Home/Log/Stats/Me — only Home active; Log opens the FAB picker)
- [x] `pages/Home.jsx`:
    - Greeting (`Thursday · May 20` / `Good morning, Carley.`) — `lib/format.js`
    - Hero cards from `GET /api/home/hero` (first/`primary` card uses the gradient)
    - "All trackers" 4-col grid from `GET /api/event-types` (top-level nodes)
    - "Today" list from `GET /api/home/today`
    - FAB (gradient, bottom-right, centered-column aware)
- [x] `components/TrackerPickerSheet.jsx` — **hierarchical** bottom sheet from the FAB (tree roots) or a category tile (its children); sub-categories (e.g. Health → Eyes) drill down, leaves → `/log/:slug`. (Refined 2026-05-21 from a flat list so nested categories like Eyes/ENT/Digestive stay grouped.)
- [x] Dark mode toggle + logout in the app bar (persisted via `theme.js`)
- [x] `hooks/useApi.js` (light GET hook), `lib/catalog.js` (flatten leaves), `pages/Entry.jsx` + `/log/:slug` route (stub — real form is Epic 8)

**Deviations (intentional):**
- Used a small `useApi` hook instead of TanStack Query (DESIGN.md's suggestion) — Phase 1 doesn't need cache/invalidation yet; can swap in behind the hook later.
- `/home/today` (and logged-event views) only return `eventType {slug, name}` — **no icon**. Home derives the Today-row icons client-side from the `/event-types` tree it already fetches. If other surfaces need it, add `icon` to `LoggedEventView.EventTypeRef` in a later epic.
- Added a minimal Entry stub now so picking a tracker navigates somewhere instead of bouncing off the `*` redirect; Epic 8 replaces it.

**Verified:** lint 0 errors; build 38 modules → dist; the test env (nginx bind-mount) serves the new bundle; `/tracker/log/water` serves the SPA (200). `/home/hero`, `/home/today`, `/event-types` all return populated data for the seeded users. **Not verified headless:** the in-browser visual match to the prototype — owner's check (open http://&lt;host&gt;:18080/tracker/, log in as carley/test123).

**Definition of done:** Home screen pulls real data for the logged-in user and matches the prototype layout. *(Data + layout in place + build/serve green; pixel match is the owner's visual check.)*

---

### Epic 8 — Entry screen 🟢 (signed off 2026-05-20)

- [x] `pages/Entry.jsx` route `/log/:slug` (replaces the Epic 7 stub) — loads the type via `GET /event-types/{slug}`
- [x] `components/FieldRenderer.jsx` — switch on `preset.widget`:
    - `step`/`single_select`/`multi_select`/`face_select` → chip/pill groups (multi = array, face shows emoji)
    - `number`/`dose`/`duration` → stepper (−/+ with min/max/step, unit, numeric input)
    - `text` → textarea, `bool` → Yes/No toggle
- [x] `components/TimeChips.jsx` (Just now / 15m / 1h / Yesterday / Pick…) + native `datetime-local` fallback
- [x] Save flow: `POST /logged-events` → navigate Home → `Toast` w/ 5s auto-dismiss + Undo (DELETE the created id; no extra call if the window passes). Toast handed off via router state.
- [x] "Save another" — stays on screen, resets the form, brief "Saved ✓"
- [x] Validation: required fields flagged inline; submit blocked until satisfied; server errors surfaced

**Design notes:**
- `values` state holds only user edits; unedited fields fall back to their widget default via `valueFor()`. This sidesteps seeding state in an effect (the eslint config rejects both setState-in-effect and ref-writes-in-render), and "Save another" resets by clearing to `{}`.
- Home shows the undo toast from `location.state.saved`, reloads hero+today, and clears the history state so a refresh doesn't re-show it.

**Verified (live API, test env):** the four DoD trackers POST 201 with the exact widget→value shapes the form emits — Headache (Severity `step`→1, Location `multi_select`→["front","temple"]), advil-200mg (Dose `dose`→1, With `single_select`→"none"), Water (Glasses `dose`→1), Mood (How `face_select`→1). Undo: DELETE→204, subsequent GET→404. lint 0 errors; build → dist; test-env serves the new bundle; `/tracker/log/headache` → 200. **Not verified headless:** the in-browser interaction/visual — owner's check via the test env.

**Definition of done:** ✅ can log Headache (severity + locations + note), a medication (dose + with food), Water (count), and a Mood face; entries appear in the Today feed. (Save/undo contract proven against the live API; interactive pass is the owner's.)

---

### Epic 9 — History screen 🟢 (signed off 2026-05-21)

- [x] `pages/History.jsx` route `/history` (guarded); reachable via a "See all →" link on the Home Today section
- [x] Fetches a 30-day window from `GET /logged-events?from&to&limit=200`; grouped by local day (Today / Yesterday / "Tuesday, May 20") — `lib/format.js` `dayKey`/`dayHeading`
- [x] Tap a row → read-only `EntryDetail` bottom sheet (icon, name, day+time, each option property/value, note)
- [x] Icons resolved from the `/event-types` tree (logged-event view carries only slug+name)

**Notes:**
- Phase-1 cap: the list is one request capped at the API's `limit=200` (newest-first); when ≥200 it shows a "most recent 200" footer. The seeded test users log ~30/day, so 200 ≈ the last ~7 days; real-density users span the full 30. Cursor pagination (`nextCursor` is currently null) is Phase 2.
- `path` is computed once via a lazy `useState` initializer (computing `new Date()` in `useMemo` trips the eslint purity rule).

**Verified (test env):** `/tracker/history` → 200; the 30-day query returns 200 entries across 7 distinct days for carley (newest 2026-05-20, oldest 2026-05-14). lint 0 errors; build → dist; test env serves the new bundle. **Not verified headless:** the in-browser grouping/detail UI — owner's check.

**Definition of done:** entries grouped by day and readable with a tap-through detail. (✅ within the Phase-1 200-entry cap; full 30-day depth for dense users needs Phase-2 pagination.)

---

### Epic 10 — Deploy + initial users ⚪

- [ ] Register `tracker/compose.yaml` as its own Komodo stack (NOT part of biffis-apps)
- [ ] Set `TRACKER_DB_PASSWORD` + `TRACKER_JWT_SECRET` in that stack's Komodo Environment
- [ ] Confirm `opencode-homelab` has NO permission on the tracker stack (secret isolation — see below)
- [ ] Push branch, merge to main
- [ ] On prod: `docker compose -f tracker/compose.yaml build`
- [ ] Deploy tracker stack first (creates `tracker-net`), then biffis-apps if its proxy changed
- [ ] Verify migrations ran
- [ ] Set Carley's + Jeremy's real passwords via the `set-password` CLI
- [ ] Smoke test login + log an entry from a phone
- [ ] Add PWA to home screen
- [ ] Document any surprises in this file

**Secret isolation (why the tracker is its own stack):** the agent's Komodo API
user (`opencode-homelab`) is non-admin but has explicit grants on several
stacks incl. biffis-apps. Any plain env-var secret on a stack it can reach is
readable via `InspectStackContainer` (resolved `Config.Env`). Splitting the
tracker into its own stack — and not granting that user on it — keeps
`TRACKER_JWT_SECRET` / `TRACKER_DB_PASSWORD` out of the agent's reach entirely.
`web` (in biffis-apps, which the agent can inspect) proxies to the backend over
`tracker-net` but carries no tracker secret.

**Definition of done:** Carley and Jeremy can log in on their phones at `apps.biffis.com/tracker`, save an entry, and see it in history.

---

## Phase 2

Underway 2026-05-21. Building the deferred backlog epic-by-epic.

- **2a — History cursor pagination 🟢** — `GET /api/logged-events` now returns a base64url `nextCursor` (keyset on `occurredAt`+`id`, `order by occurredAt desc, id desc`); `findScoped` takes a `noCursor` boolean (avoids an untyped-null param Postgres can't type). History page accumulates pages behind a "Load more" button (100/page), ends with "End of the last 30 days". Suite 32 green (added `list_cursorPagination_noOverlap`).
- **2b — Soft-delete 🟢** — V5 adds `logged_events.deleted_at` (+ partial live index); every per-user read filters `deleted_at IS NULL`; `DELETE` sets `deleted_at` (idempotent), new `POST /logged-events/{id}/restore` clears it (same id/createdAt). Home long-press "undo" now restores the row instead of re-creating it. Edits reject deleted rows. Suite 34 green (delete→restore, cross-user restore 404).
- **2c — Me tab 🟢** — V6 adds `user_tracker_prefs` (hidden + sort_order, unique per user/type). New `GET /api/me/tracker-prefs` + `PUT /api/me/tracker-prefs/{slug}` (`TrackerPrefService`, user-scoped). `pages/Me.jsx` (wired to the Me nav tab): profile card, theme toggle, **hide/show trackers** (optimistic toggles → prefs API; hidden trackers drop from the Home grid + picker), **CSV/JSON export** of the caller's full history (`lib/export.js`, paginates the keyset cursor, client-side download). Suite 37 green (`MeControllerTest`: hide+list+cross-user isolation, unknown-tracker 404).
- **2d — Long-press reorder 🟢** — frontend-only (reuses V6 `sort_order` + `PUT /me/tracker-prefs/{slug}`). Long-press a Home "All trackers" tile → reorder mode; ◀ ▶ move tiles, **Done** persists `sortOrder` for each; the grid sorts by saved order (stable, unset keep catalog order). Used ◀▶ moves rather than touch drag-and-drop (a hand-rolled touch DnD can't be verified headless). "Create categories" from that backlog bullet is deferred (separate feature).
- **2e — Stats tab 🟢** — Backend `GET /api/stats?days=N` (`StatsService`/`StatsController`): per-tracker totals + a daily activity series (UTC-day buckets via two native aggregate queries on live rows) + current/longest streaks computed from the day set. `pages/Stats.jsx` (Stats nav tab): summary cards (entries / current streak / best streak), a 12-week activity **heatmap** (CSS grid, accent-opacity tiers), and a "Most logged" bar list. Suite 39 green (`StatsControllerTest`). Day buckets are UTC (documented) — slight skew vs the client's local-day grouping elsewhere.

**Phase 2 complete (2a–2e), 2026-05-21.** All five backlog items shipped to `main`. Remaining out-of-scope items below (notifications, sharing, goals, smart suggestions) are untouched.

## Phase 3

- **User-created trackers + categories 🟢 (2026-06-01)** — users build their own things to log. Backend already supported it (`POST /event-types` creates trackers *and* categories with properties; per-user hide via `PUT /me/tracker-prefs/{slug}`), so this was mostly frontend. New `pages/CreateTracker.jsx` at `/new?parent=<slug>`: Tracker|Category toggle, name, **icon picker** (curated `pickableIconNames` set), and a tracker-only **fields builder** (pick one of the 28 presets, name it, mark required, reorder ▲▼, remove). Submits to `POST /event-types`; 409 (duplicate name) surfaces inline. **"+ New" tiles** added to the Home top-level grid and the `TrackerPickerSheet` (creates inside the level you're viewing — `rootSlug` threads the parent). Home long-press **edit mode** reworked: tiles now carry a ✕ **hide** badge alongside ◀▶ move, plus a **"Hidden (n)" tray** to restore — hide/restore write `{hidden}` to tracker-prefs optimistically, **Done** persists `sortOrder`. Everything created is **global** (shared with all users) for now; per-user ownership is deferred, and *hide* is the forward-compatible escape hatch (also still available per-leaf in the Me tab). No schema change. `CatalogControllerTest` extended (top-level tracker, category, tracker-with-properties, duplicate 409, missing name/icon 422). **Deferred:** color picker (the stored `colorClass` isn't rendered anywhere yet, so a picker would be invisible), true drag-and-drop, audience/gender in the form (defaults `all`), and any UI to globally delete a shared tracker (hide-only — restore from the Me tab).
- **Edit existing trackers 🟢 (2026-12-27)** — `PUT /event-types/{id}` + `pages/EditTracker.jsx` at `/edit/:slug` (shares `components/TrackerForm.jsx` with the create screen): rename, change icon, add / rename / reorder / require / remove fields. Owner decisions: either user may edit any tracker, built-ins included; Weight / Height are locked because BMI derives from them. V10 adds `event_properties.archived_at` — removed fields are archived so past entries keep their values. Entry editing now keys values by property id and shows never-recorded number/toggle fields as "Not recorded" rather than saving the default. `EditTrackerTest` + `e2e/edit-tracker.spec.js`. **Not covered:** editing categories, changing a field's type.
- **Entry detail panel everywhere, no long-press 🟢 (2026-12-27)** — tapping an entry on Home or in History opens the shared `components/EntryDetail.jsx` sheet with **Edit entry** and **Delete** (soft-delete + Undo toast). Long-press is gone app-wide (owner preference): the reorder/hide mode now opens from an **Edit** button beside "All trackers". Supersedes the long-press notes above.
- **Prescriptions 🟢 (2026-12-27)** — private per-user dosing instructions on a medication tracker (V11 `prescriptions`), at `/prescriptions` (from the Me tab). Each current one gets a standard-size Home hero card with the last dose and the next dose window, replacing the generic Medication card. Owner decisions: the window opens at the low end of an interval range and closes at the high end; max per day is a rolling 24 h; early logging warns but never blocks; tapping a card logs a dose pre-filled from the prescription. Dosing text can be read by the Claude API (text only, see PRIVACY.md). **Deferred:** photo scanning (owner deciding), a notification when a window closes without a dose (`closesAt` is there for it).

## Out of scope (Phase 2+)

Logged here so they don't get sneaked in:

- Stats tab (charts, streaks, heatmaps, correlations)
- Me tab (profile, hide/show trackers, export to CSV/JSON)
- True touch drag-and-drop reorder (we ship ◀▶ move instead)
- Smart suggestions / time-of-day pinning
- Notifications / reminders
- Sharing / read-only doctor link
- Goals & streaks as first-class fields
- Encrypted backups to off-site storage (Phase 1.5 — recommended sooner than later)

---

## Cross-cutting follow-ups

Track small tech debt or follow-ups discovered during epic work here. Each should become its own epic or a bullet under an existing one once big enough.

- *(empty)*
