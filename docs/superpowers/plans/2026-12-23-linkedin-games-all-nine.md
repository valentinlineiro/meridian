# LinkedIn Games: nine games Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Record Crossclimb, Sumbreak and Pinpoint in Meridian, by Muse (`/api/v1`) and by hand.

**Architecture:** Crossclimb and Sumbreak are two more time games. Pinpoint is stored in the same day record without `scoreSeconds`, so every time statistic already skips it; only the write paths and the read paths that list it need to know it. No migration.

**Tech Stack:** TypeScript, Hono, zod, D1, vitest; Angular 22 in `web/`.

**Spec:** `docs/superpowers/specs/2026-12-23-linkedin-games-all-nine-design.md`

## Global Constraints

- Keys: `crossclimb`, `sumbreak`, `pinpoint`, appended after the six existing ones.
- Pinpoint stored entry: `{ number, score: "1".."5", guesses, lost }`, never `scoreSeconds`. A loss is `guesses: 5, lost: true`.
- `/api/v1` is additive only: no field or key is removed, renamed or changes shape.
- No Pinpoint analysis, card or report. Not in text paste or CSV.
- UI copy in Spanish. No new dependency.
- Branch `feat/linkedin-games-nine`. No push, merge or deploy without the owner's yes.

## Review Focus

1. Saving the web sheet after Muse stored a Pinpoint average must not clear that average (Task 3).
2. A stored Pinpoint loss reads back as `X`, and the untouched sheet is not dirty (Task 3).
3. `seconds` for Pinpoint, or `guesses` for a time game, writes nothing (Task 2).
4. Correcting a loss to a win removes `lost: true` (Task 1).
5. A history with only Pinpoint does not break `/games`, `/overview` or `/pending` (Task 2).

---

### Task 1: Domain and write paths

**Files:**
- Modify: `src/slices/linkedin-games/domain/LinkedinGames.ts`, `domain/GamesText.ts`, `application/SaveDay.ts`, `delivery/routes.ts`
- Modify: `docs/contracts/2026-10-13-linkedin-games-ingestion-contract.md` (L10, L11, L14)
- Test: `tests/slices/linkedin-games/unit.test.ts`, `saveDay.test.ts`, `gamesText.test.ts`

**Interfaces:**
- Produces: `GAME_KEYS` = the six, then `"crossclimb", "sumbreak", "pinpoint"`.
- Produces: `interface PinpointEntry { number: number | null; score: string; guesses: number; lost: boolean; avg?: string }`.
- Produces: `gameEntry(game, {score, avg?, number?}): GameEntry | PinpointEntry`. For `pinpoint`, `score` is `"1".."5"` or `"X"`/`"x"` (loss → `score:"5", guesses:5, lost:true`); `avg` matches `^[1-5](\.\d+)?$`. Errors are `InvalidGameResult` with field `score` / `avg`.
- Produces: `SaveDay` answers `score: "X"` for a lost Pinpoint.

- [ ] **Step 1: Create the branch and commit spec and plan**

```bash
git switch -c feat/linkedin-games-nine
git add docs/superpowers && git commit -m "docs: design and plan for the nine LinkedIn games"
```

- [ ] **Step 2: Write the failing tests**

In `unit.test.ts`; the case `"a game that is not recorded by hand"` changes its game from `pinpoint` to `nope`.

```ts
it.each(["crossclimb", "sumbreak"])("shouldStoreATimeWhenTheGameIs %s", async (game) => {
  const day = await record.execute({ ownerEmail: OWNER, date: DAY, game, score: "1:05" });
  expect(day.games[game]).toMatchObject({ scoreSeconds: 65 });
});

it("shouldStoreGuessesWithoutSecondsWhenTheGameIsPinpoint", async () => {
  const day = await record.execute({ ownerEmail: OWNER, date: DAY, game: "pinpoint", score: "3", avg: "3.4" });
  expect(day.games.pinpoint).toEqual({ number: null, score: "3", guesses: 3, lost: false, avg: "3.4", avgCapturedAt: expect.any(String) });
});

it("shouldClearTheLossWhenAPinpointLossIsCorrectedToAWin", async () => {
  const lost = await record.execute({ ownerEmail: OWNER, date: DAY, game: "pinpoint", score: "X" });
  expect(lost.games.pinpoint).toMatchObject({ score: "5", guesses: 5, lost: true });
  const won = await record.execute({ ownerEmail: OWNER, date: DAY, game: "pinpoint", score: "4" });
  expect(won.games.pinpoint).toMatchObject({ guesses: 4, lost: false });
});

it.each(["0", "6", "0:30", ""])("shouldRejectPinpointScore '%s'", async (score) => {
  await expect(record.execute({ ownerEmail: OWNER, date: DAY, game: "pinpoint", score })).rejects.toThrow(InvalidGameResult);
  expect(store.versions).toHaveLength(0);
});
```

In `saveDay.test.ts` (use that file's existing setup): saving `{ game: "pinpoint", score: "x" }` answers `games[0].score === "X"`; saving all nine at once through the route schema is accepted.

In `gamesText.test.ts`: `"c 1:05\nsb 40\ncrossclimb 50"` yields games `crossclimb, sumbreak, crossclimb`. The existing `Pinpoint, 3, 4` case stays rejected.

- [ ] **Step 3: Run** `npx vitest run tests/slices/linkedin-games` — expected: the new tests FAIL with `unknown game`.

- [ ] **Step 4: Implement**
  - `GAME_KEYS` and the `pinpoint` branch of `gameEntry`.
  - `SaveDay`: the answered `score` is `"X"` when the entry is lost.
  - `routes.ts`: `dayBody` `set`/`remove` `.max(GAME_KEYS.length)`.
  - `GamesText.ts`: aliases `c`, `crossclimb`, `sb`, `sumbreak`; rewrite the comment (only Pinpoint is left out, because its columns are not seconds).
  - Contract: L10 lists nine games and Pinpoint's shape; L11 says Pinpoint is not in text or CSV; L14 accepts `"1".."5"`/`"X"` for Pinpoint.

- [ ] **Step 5: Run** `npx vitest run tests/slices/linkedin-games && npm run typecheck` — expected: PASS.

- [ ] **Step 6: Commit** `git commit -am "feat(games): record Crossclimb, Sumbreak and Pinpoint"`

---

### Task 2: API v1

**Files:**
- Modify: `src/api/v1.ts`, `src/api/v1.openapi.ts`
- Test: `tests/apiV1.test.ts`

**Interfaces:**
- Consumes: `GAME_KEYS`, `PinpointEntry`, `RECORD_GAME_RESULT` with `score` `"1".."5"|"X"`.
- Produces: `POST /games/results` body `{ game, date, number?, tz?, seconds?, daily_avg_seconds?, guesses?, lost?, daily_avg_guesses? }`. Time games require `seconds` and refuse `guesses`/`lost`/`daily_avg_guesses`. Pinpoint requires `guesses` (integer 1–5), refuses `seconds`/`daily_avg_seconds`, and `lost: true` requires `guesses: 5`. Violations are 400.
- Produces: Pinpoint play `{ date, guesses, lost, daily_avg_guesses: number | null, number: number | null }` (also the POST answer, plus `game`).

Where Pinpoint appears:

| Route | Shape |
|---|---|
| `GET /games/pinpoint/history` | `{ game, from, to, count, series: PinpointPlay[] }`; 404 when none |
| `GET /games` | top-level `pinpoint: { plays: number, last: PinpointPlay } \| null` |
| `GET /overview` | top-level `pinpoint: PinpointPlay \| null` (today's) |
| `GET /export` | top-level `pinpoint: PinpointPlay[]` |
| `GET /pending`, `GET /freshness` | one more entry in `games` / `per_game` |

The `games` arrays and objects of `/games`, `/overview` and `/export` never contain Pinpoint.

- [ ] **Step 1: Write the failing tests**

```ts
const pin = (over: object = {}) => ({ game: "pinpoint", date: "2026-12-15", guesses: 3, ...over });

it("shouldRecordPinpointIdempotentlyAndServeItApartFromTheTimeGames", async () => {
  const first = await call("POST", "/games/results", WRITE, pin({ daily_avg_guesses: 3.4 }));
  expect(first.status).toBe(201);
  expect(await first.json()).toEqual({ game: "pinpoint", date: "2026-12-15", guesses: 3, lost: false, daily_avg_guesses: 3.4, number: null });
  expect((await call("POST", "/games/results", WRITE, pin())).status).toBe(200);
  const list = (await (await call("GET", "/games", READ)).json()) as any;
  expect(list.games).toEqual([]);
  expect(list.pinpoint).toMatchObject({ plays: 1, last: { guesses: 3, daily_avg_guesses: 3.4 } });
  const h = (await (await call("GET", "/games/pinpoint/history", READ)).json()) as any;
  expect(h.count).toBe(1);
  expect(((await (await call("GET", "/export", READ)).json()) as any).pinpoint).toHaveLength(1);
  expect((await call("GET", "/overview", READ)).status).toBe(200);
  const pending = (await (await call("GET", "/pending", READ)).json()) as any;
  expect(pending.games.map((g: any) => g.game)).toEqual(expect.arrayContaining(["crossclimb", "sumbreak", "pinpoint"]));
  expect(pending.games).toHaveLength(9);
});

it.each([
  [pin({ seconds: 20 })], [pin({ guesses: 6 })], [pin({ guesses: undefined })], [pin({ guesses: 3, lost: true })],
  [result({ guesses: 3 })], [result({ seconds: undefined })],
])("shouldWriteNothingWhenTheResultMixesTimeAndGuesses %j", async (body) => {
  expect((await call("POST", "/games/results", WRITE, body)).status).toBe(400);
  expect(((await (await call("GET", "/export", READ)).json()) as any)).toMatchObject({ games: {}, pinpoint: [] });
});
```

- [ ] **Step 2: Run** `npx vitest run tests/apiV1.test.ts` — expected: the new tests FAIL.

- [ ] **Step 3: Implement**
  - `loadGames` also returns `pinpoint: PinpointPlay[]` (entries with numeric `guesses`), ascending; `plays` is unchanged.
  - `resultBody`: the new optional fields and a `superRefine` for the rules above; build `score` as `lost ? "X" : String(guesses)`.
  - The routes in the table.
  - OpenAPI: history `enum` = `GAME_KEYS`; POST `required: ["game","date"]`, new fields, a `PinpointPlay` schema, the new keys, and `/pending` says nine games.

- [ ] **Step 4: Run** `npx vitest run && npm run typecheck` — expected: PASS.

- [ ] **Step 5: Commit** `git commit -am "feat(api): v1 records and serves Crossclimb, Sumbreak and Pinpoint"`

---

### Task 3: Web

**Files:**
- Modify: `web/src/app/core/words.ts`, `shared/games-register/games-register.ts`, `games-register.model.ts`, `features/games/games.ts`, `features/actions/actions.ts`
- Test: `games-register.spec.ts`, `games-register.model.spec.ts`, `actions.spec.ts`

**Interfaces:**
- Consumes: the day entry `{ score, lost?, avg? }`; `PUT …/day` accepting `"1".."5"|"X"` for `pinpoint` and answering `"X"` for a loss.
- Produces: `GAME_NAMES` = the eight time games (cards, routes, report: unchanged use). `LOG_NAMES = { ...GAME_NAMES, pinpoint: 'Pinpoint' }`, used by `gameName`, the sheet rows, `todayGames` and the actions counter.
- Produces: `maskGuesses(raw: string): string` — the last of `1`–`5` or `X` typed, uppercased, else `''`.
- Produces: `toSheet(day: Stored): Stored` — the `pinpoint` entry becomes `{ score: lost ? 'X' : score, avg: '' }`; the rest is untouched. Applied wherever the sheet reads a stored day.

- [ ] **Step 1: Write the failing tests**

```ts
it.each([['3', '3'], ['x', 'X'], ['35', '5'], ['7', ''], ['0', '']])('shouldReadGuesses %s as %s', (raw, shown) => expect(maskGuesses(raw)).toBe(shown));

it('shouldNotTouchThePinpointAverageNorBeDirtyWhenALossIsReadBack', () => {
  const stored = toSheet({ pinpoint: { score: '5', lost: true, avg: '3.4' } });
  const values = { pinpoint: { score: 'X', avg: '' } };
  expect(plan(values, new Set(), stored, ['pinpoint']).set).toEqual([{ game: 'pinpoint', score: 'X' }]);
  expect(dirtyGames(values, new Set(), stored, ['pinpoint'])).toEqual([]);
});

it('shouldRefuseAPinpointScoreThatIsNotGuesses', () => {
  expect(plan({ pinpoint: { score: '0:30', avg: '' } }, new Set(), {}, ['pinpoint']).errors['pinpoint']).toBeDefined();
});
```

In `games-register.spec.ts`: the row list test expects `zip, tango, queens, mini_sudoku, patches, wend, crossclimb, sumbreak, pinpoint`; the `pinpoint` row has one input and no `.lgreg-addavg`; opening with `{ pinpoint: { score: '5', lost: true } }` shows `X`.
In `actions.spec.ts`: `'1 de 6 hoy'` becomes `'1 de 9 hoy'`.

- [ ] **Step 2: Run** `npm run web:test` — expected: the new tests FAIL.

- [ ] **Step 3: Implement**
  - `plan` validates `pinpoint` with `/^[1-5X]$/` instead of `isTime`; its error: `«…» no vale. Escribe el número de pistas (1 a 5) o X si no lo resolviste.`
  - Sheet: the `pinpoint` row uses `maskGuesses`, `inputmode="text"`, placeholder `1-5 o X`, aria-label `Pinpoint: pistas`, no average control; the third grid cell stays empty.
  - Saved note: `Pinpoint 3 pistas`, `Pinpoint 1 pista`, `Pinpoint perdido`.
  - Help text and the class comment: Pinpoint is the one row that is not a time.

- [ ] **Step 4: Run** `npm run web:test && npm run web:lint && npm test && npm run web:build && npm run test:e2e` — expected: PASS. Fix any test that counted six games.

- [ ] **Step 5: Look at the sheet in the local app at phone width** (nine rows; Save reachable).

- [ ] **Step 6: Commit** `git commit -am "feat(web): register the nine LinkedIn games by hand"`
