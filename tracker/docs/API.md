# API

Base URL: `https://apps.biffis.com/tracker/api`
(local dev: `http://localhost:8080/api`, fronted by Vite at `http://localhost:5173/api` via dev proxy)

All responses are JSON. Times are ISO 8601 UTC. IDs are UUID v4.

## Auth

### `POST /auth/login`
Exchange email + password for a JWT.

Request:
```json
{ "email": "carley401@gmail.com", "password": "…" }
```

Response 200:
```json
{
  "token": "eyJhbGciOi…",
  "user": { "id": "…", "email": "carley401@gmail.com", "displayName": "Carley", "gender": "female" },
  "mustChangePassword": false
}
```

`mustChangePassword: true` means the account still has its temp password — the
client must route the user to the change-password flow before anything else.

Response 401: `{ "error": "invalid_credentials" }`

Token: HS256 JWT, claims `{ sub: <userId>, email, exp }`. TTL 30 days. Sent on every subsequent request as `Authorization: Bearer <token>`.

### `POST /auth/change-password`
Set a new password for the authenticated user (forced first-login change or a
voluntary change). Verifies the current password, clears the force-change flag,
and returns a fresh token so the client drops the stale one.

Request:
```json
{ "currentPassword": "…", "newPassword": "… (min 8 chars)" }
```

Response 200: same shape as login (`mustChangePassword` is now `false`).
Response 401: `{ "error": "invalid_credentials" }` (wrong current password).

### `POST /auth/logout`
Optional. Client-side simply deletes the token. Server may keep a denylist in a later phase.

## Catalog

### `GET /event-types`
Returns all event types the caller can see (audience-filtered for their gender by default; pass `?include=all` to bypass).

Response 200:
```json
[
  {
    "id": "…",
    "parentId": null,
    "slug": "health",
    "name": "Health",
    "icon": "Heart",
    "colorClass": "t-coral",
    "isCategory": true,
    "isSeed": true,
    "audience": "all",
    "sortOrder": 1,
    "children": [
      { "id": "…", "slug": "headache", "name": "Headache", "icon": "Habit", "isCategory": false, "audience": "all", "properties": [ /* see below */ ] },
      …
    ]
  },
  …
]
```

Properties on a leaf event type:
```json
{
  "id": "…", "name": "Severity", "required": true, "sortOrder": 1,
  "preset": {
    "id": "…", "slug": "severity-1-5", "widget": "step",
    "options": [{"value":1,"label":"Mild"}, {"value":2,"label":"Annoying"}, …]
  }
}
```

### `GET /event-types/{slug}`
Single event type with properties. Used when navigating directly to `/log/{slug}`.

### `POST /event-types`
Create a new (non-seed) event type. Available to all authenticated users; the result is visible to everyone. This is what the in-app **"+ New"** tile drives (Home grid, the log picker, and any category drill-down) → the `/new?parent=<slug>` create screen.

Request:
```json
{
  "parentSlug": "medication",
  "name": "Aleve",
  "icon": "Pill",
  "colorClass": "t-amber",
  "audience": "all",
  "isCategory": false,
  "properties": [
    { "name": "Dose", "presetSlug": "dose-tablets", "required": true, "sortOrder": 1 },
    { "name": "With", "presetSlug": "with-food-single", "sortOrder": 2 }
  ]
}
```

- `name` and `icon` are required; missing/blank → `422 validation_failed`.
- `parentSlug` optional — omit/null for a top-level type; unknown slug → 404.
- `isCategory: true` makes a grouping node (no `properties`); leaves omit it / pass `false`.
- `colorClass` and `audience` optional (`audience` defaults `"all"`); the create UI doesn't set `colorClass` today.
- The slug is derived from `name`. A name already in use → `409 conflict` (the UI surfaces this inline). If only the slug is held, by a tracker that has since been renamed, the new one gets a `-2` suffix.

Response 201: the created event type with properties hydrated.

### `PUT /event-types/{id}`
Edit a tracker's name, icon and fields. Any authenticated user may edit any tracker, built-in or user-created; the change is visible to everyone. Categories and the Weight / Height trackers (BMI is derived from them) return 403 — event types carry an `editable` flag so the UI can tell.

Request:
```json
{
  "name": "Aleve",
  "icon": "Pill",
  "properties": [
    { "id": "…", "name": "Dose", "required": true },
    { "name": "Reason", "presetSlug": "text-short", "required": false }
  ],
  "removedPropertyIds": ["…"]
}
```

- `properties` are in display order. With an `id` = update that field (its preset can't change; `presetSlug` is ignored); without = add a new field.
- A field is removed only if listed in `removedPropertyIds`. An active field in neither list is kept, after the listed ones.
- Removed fields are archived: past entries keep and still show their values, and the name can be reused.
- The slug never changes, even on rename.
- 409 if the name belongs to another event type, two fields share a name, or a listed `id` is no longer an active field of this tracker.

Response 200: the updated event type with properties hydrated.

### `DELETE /event-types/{id}`
Only allowed if `is_seed = false` and `created_by = <caller>`. Otherwise 403.

### `GET /property-presets`
Lists all property presets. Used by the "new tracker" form so the user can pick widgets.

## Logged events

### `POST /logged-events`
Save an entry.

Request:
```json
{
  "eventTypeSlug": "advil-200mg",
  "occurredAt": "2026-05-19T13:41:00Z",
  "note": "after lunch",
  "options": [
    { "propertyName": "Dose", "value": 2 },
    { "propertyName": "With", "value": "Lunch" }
  ]
}
```

(`propertyName` is convenience; resolved server-side. Alternatively pass `propertyId`.)

Response 201:
```json
{
  "id": "…",
  "eventType": { "slug": "advil-200mg", "name": "Advil 200 mg" },
  "occurredAt": "2026-05-19T13:41:00Z",
  "note": "after lunch",
  "options": [
    { "property": "Dose", "value": 2 },
    { "property": "With", "value": "Lunch" }
  ],
  "createdAt": "2026-05-19T13:41:02Z"
}
```

### `GET /logged-events`
Lists the caller's entries. Always scoped to the authenticated user — no cross-user reads possible.

Query params:
- `from`, `to` — ISO timestamps, half-open `[from, to)`. Defaults to last 24h.
- `eventTypeSlug` — filter by tracker.
- `limit` — default 50, max 200.

Response:
```json
{ "events": [ /* same shape as POST 201 */ ], "nextCursor": null }
```

### `GET /logged-events/{id}`
One entry. 404 if the caller isn't the owner (we don't distinguish to avoid leaking IDs).

### `PUT /logged-events/{id}`
Replace an entry the caller owns (edit flow). Same body as `POST`; `occurredAt`/`note` are overwritten and the option set is fully replaced. Keeps the same id. 404 if the caller isn't the owner. Response 200: same shape as the `POST` 201.

### `DELETE /logged-events/{id}`
**Soft-delete** (Phase 2): sets `deleted_at` so the entry drops out of every read but the row survives. 204. 404 if the caller isn't the owner. Idempotent.

### `POST /logged-events/{id}/restore`
Undo a soft-delete — clears `deleted_at`, keeping the same id/createdAt. Used by the "Undo" toast in Home and History. Response 200: same shape as `POST`. 404 if the caller isn't the owner.

## Me / preferences

### `GET /me/tracker-prefs`
The caller's per-tracker preferences. Only trackers with a saved pref are returned (absence = default: visible, default order).
```json
[ { "eventTypeSlug": "water", "hidden": true, "sortOrder": null } ]
```

### `PUT /me/tracker-prefs/{slug}`
Upsert the caller's pref for one tracker. Partial — null fields are left unchanged. `{ "hidden": true }` hides it from the home grid + log picker; `{ "sortOrder": 3 }` sets its position (Phase 2d). 404 if the slug is unknown. Response 200: the updated `TrackerPrefView`.

### `GET /me/biometrics`
The caller's biometric profile. **Stored** fields are stable facts on the user row; **derived** fields are computed at read time so they never go stale — `age` from `dateOfBirth`, `latestWeightKg`/`latestHeightCm` from the most recent logged Weight/Height entry, and `bmi` from the two latest measurements. Weight/height are never stored here; log the Weight/Height trackers to change them.
```json
{
  "dateOfBirth": "1990-05-15", "biologicalSex": "male", "bloodType": "O+",
  "activityLevel": "moderate", "weightGoal": "maintain",
  "drugAllergies": "penicillin", "chronicConditions": "none",
  "age": 36, "latestWeightKg": 70.5, "latestHeightCm": 165.0, "bmi": 25.9
}
```
Any field may be null (unset / never logged).

### `PUT /me/biometrics`
Replace the **stored** fields (the derived fields are read-only and ignored if sent). Each field is optional; null or `""` clears it. Validated against the same vocabularies as the DB constraints: `biologicalSex` ∈ {male, female, intersex}; `bloodType` ∈ {A+, A−, B+, B−, AB+, AB−, O+, O−}; `activityLevel` ∈ {sedentary, light, moderate, active, very_active}; `weightGoal` ∈ {lose, maintain, gain}; `dateOfBirth` must be in the past. Invalid values → `422 validation_failed`. Response 200: the full `BiometricsView` (stored + freshly-derived).

### `GET /me/preferences`
The caller's measurement unit preferences. **Presentation only** — logged
values are always stored in canonical metric; these just tell the client how to
show and enter them. Fresh accounts default to metric.
```json
{ "weightUnit": "kg", "heightUnit": "cm", "temperatureUnit": "c" }
```
- `weightUnit` ∈ {`kg`, `lb`}
- `heightUnit` ∈ {`cm`, `ftin`} (`ftin` = feet/inches, shown as `6′1″`)
- `temperatureUnit` ∈ {`c`, `f`}

### `PUT /me/preferences`
Update the unit preferences. **Partial** — each field is optional; a null field
is left unchanged. Values are validated against the vocabularies above; invalid
values → `422 validation_failed`. Response 200: the full `PreferencesView`.
```json
{ "weightUnit": "lb", "heightUnit": "ftin", "temperatureUnit": "f" }
```

## Prescriptions

Private to the caller; another user's id is a 404. Doses are ordinary logged events on the tracker.

### `GET /prescriptions?tz=America/Toronto`
All of them, newest first. `tz` decides what "in date today" means (default UTC).
```json
[ { "id": "…", "tracker": { "slug": "tylenol", "name": "Tylenol", "icon": "Pill" },
    "doseMin": 1, "doseMax": 2, "doseUnit": "tablet",
    "intervalMinMinutes": 240, "intervalMaxMinutes": 360, "timesPerDay": null,
    "asNeeded": true, "maxPerDay": 6, "startDate": "2026-12-01", "endDate": null,
    "instructions": null, "prescriber": null, "pharmacy": null, "issuedOn": null,
    "phase": "current",
    "status": { "lastTakenAt": "…", "lastAmount": 2, "takenLast24h": 4,
                "opensAt": "…", "closesAt": "…", "limitedByMax": false,
                "dosePropertyId": "…" } } ]
```
- `phase`: `current` | `superseded` (a newer in-date one exists for the same tracker) | `upcoming` | `ended`. `status` is null unless `current`.
- The dose window opens at last dose + shorter interval (`opensAt`) and closes at last dose + longer interval (`closesAt`). `timesPerDay` is treated as an even spacing over 24 h. If another dose would exceed `maxPerDay` within a rolling 24 h, `opensAt` moves later and `limitedByMax` is true; `closesAt` is null if that passes the window's end.
- Every logged dose of the tracker counts. One without an amount counts as `doseMax`.

### `POST /prescriptions`, `PUT /prescriptions/{id}`
Body: the stored fields above with `eventTypeSlug` in place of `tracker`. Give **either** both interval fields or `timesPerDay`. `204`. If the tracker has no dose field for the unit, an optional one is added to it (trackers are shared, so both users see it). `403` for categories and Weight/Height.

### `DELETE /prescriptions/{id}`
`204`. Logged doses are kept.

### `GET /prescriptions/parse`
`{ "available": true }` if an Anthropic API key is configured.

### `POST /prescriptions/parse`
`{ "text": "Take 1-2 tablets every 4-6 hours" }` (max 500 chars) → suggested field values plus `durationDays` and `notes[]`; null = not stated. Saves nothing. **Sends the text to Anthropic** (see PRIVACY.md). `503 unavailable` if not configured or the call fails.

## Stats

### `GET /stats?days=N`
Activity aggregates for the caller over the trailing `N` days (default 84, max 366). UTC-day buckets.
```json
{
  "from": "…", "to": "…",
  "totalEntries": 1234,
  "currentStreakDays": 4, "longestStreakDays": 19,
  "perTracker": [ { "eventTypeSlug": "water", "name": "Water", "icon": "Water", "count": 410 }, … ],
  "daily": [ { "date": "2026-05-21", "count": 17 }, … ]
}
```

## Home aggregates

These are convenience endpoints to keep the Home screen fast (one round-trip).

### `GET /home/hero`
Returns the 3 hero cards (Phase 1: hardcoded order — Medication, Water, Sleep).

```json
[
  { "eventTypeSlug": "medication", "name": "Medication", "icon": "Pill", "primary": true,
    "valueText": "2", "subText": "/3", "captionText": "1 left", "progress": 0.66 },
  { "eventTypeSlug": "water", "name": "Water", "icon": "Water", "primary": false,
    "valueText": "5", "subText": "/8", "captionText": "glasses", "progress": 0.625 },
  { "eventTypeSlug": "sleep", "name": "Sleep", "icon": "Sleep", "primary": false,
    "valueText": "7.2", "subText": "h", "captionText": "last night", "progress": 0.90 }
]
```

### `GET /home/today`
Today's entries for the home feed (newest first), max 10. "Today" starts at midnight Eastern (`HomeZone`), here and in `/home/hero`. Same shape as `/logged-events`.

## Errors

Uniform shape:
```json
{ "error": "snake_case_code", "message": "Optional human-readable detail" }
```

Common codes: `invalid_credentials`, `unauthorized`, `forbidden`, `not_found`, `validation_failed` (with `fieldErrors: {field: message}`), `conflict`, `unavailable`.

HTTP status mirrors REST convention (400 / 401 / 403 / 404 / 409 / 422 / 500 / 503).

## Versioning

No version in the URL in Phase 1. If the contract has to break later, introduce `/v2/...` and keep `/api/...` (= v1) running for one release.
