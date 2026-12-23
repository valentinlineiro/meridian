import { describe, it, expect, beforeEach } from "vitest";
import { RecordGameResult } from "../../../src/slices/linkedin-games/application/RecordGameResult.ts";
import { GetSummary } from "../../../src/slices/linkedin-games/application/GetSummary.ts";
import { GetDay } from "../../../src/slices/linkedin-games/application/GetDay.ts";
import { comparableDays, InvalidGameResult, InvalidPlayDate } from "../../../src/slices/linkedin-games/domain/LinkedinGames.ts";
import { NotFoundError } from "../../../src/application/errors.ts";
import { InMemoryDayRecordStore, owners } from "./fakes.ts";

const OWNER = "owner@example.com";
const DAY = "2026-10-13";
let store: InMemoryDayRecordStore;
let record: RecordGameResult;
let get: GetDay;
let tick = 0;

beforeEach(() => {
  store = new InMemoryDayRecordStore();
  const lookup = owners({ [OWNER]: "u1" });
  record = new RecordGameResult(lookup, store, () => new Date(Date.UTC(2026, 9, 13, 10, 0, tick++)));
  get = new GetDay(lookup, store);
});

const zip = { ownerEmail: OWNER, date: DAY, game: "zip", score: "0:08", avg: "0:17", number: 449 };

describe("RecordGameResult", () => {
  it("shouldStoreTimeInSecondsAndKeepOriginalStringsWhenResultIsValid", async () => {
    const day = await record.execute(zip);
    expect(day.games.zip).toEqual({ number: 449, score: "0:08", scoreSeconds: 8, avg: "0:17", avgSeconds: 17, avgCapturedAt: expect.any(String) });
  });

  it("shouldStampTheAverageWhenNewOrChangedAndKeepTheStampWhenItIsTheSameOrAbsent", async () => {
    const first = (await record.execute(zip)).games.zip as { avgCapturedAt?: string };
    expect(first.avgCapturedAt).toMatch(/^2026-10-13T10:00:0\d\.000Z$/);
    await record.execute(zip); // a retry: same average, nothing new, no duplicate version
    expect(store.versions).toHaveLength(1);
    const timeOnly = (await record.execute({ ownerEmail: OWNER, date: DAY, game: "zip", score: "0:09" })).games.zip as { avgCapturedAt?: string };
    expect(timeOnly.avgCapturedAt).toBe(first.avgCapturedAt); // correcting the time does not re-capture the average
    const recaptured = (await record.execute({ ...zip, avg: "0:12" })).games.zip as { avgCapturedAt?: string; avgSeconds: number };
    expect(recaptured.avgSeconds).toBe(12);
    expect(recaptured.avgCapturedAt! > first.avgCapturedAt!).toBe(true); // a recapture updates average and stamp together
    const noAvg = (await record.execute({ ownerEmail: OWNER, date: DAY, game: "tango", score: "0:30" })).games.tango as Record<string, unknown>;
    expect(noAvg).not.toHaveProperty("avgCapturedAt");
  });

  it("shouldDropOnlyTheAveragesWithoutACaptureTimeWhenSelectingComparableDays", () => {
    const days = [
      { schema: 1 as const, date: "2026-12-10", games: { zip: { scoreSeconds: 20, avg: "0:17", avgSeconds: 17 } } }, // before the stamp existed
      { schema: 1 as const, date: "2026-12-18", games: { zip: { scoreSeconds: 25, avg: "0:17", avgSeconds: 17, avgCapturedAt: "2026-12-18T21:30:00.000Z" } } },
    ];
    const out = comparableDays(days);
    expect(out[0]!.games.zip).toEqual({ scoreSeconds: 20 }); // the time stays, the incomparable average goes
    expect(out[1]!.games.zip).toEqual(days[1]!.games.zip);
    expect(days[0]!.games.zip).toHaveProperty("avgSeconds"); // the input is untouched
  });

  it("shouldKeepEarlierGamesWhenAnotherGameIsRecordedTheSameDay", async () => {
    await record.execute(zip);
    const day = await record.execute({ ownerEmail: OWNER, date: DAY, game: "tango", score: "1:02" });
    expect(Object.keys(day.games).sort()).toEqual(["tango", "zip"]);
    expect((await get.execute({ ownerEmail: OWNER, date: DAY })).games).toEqual(day.games);
  });

  it("shouldNotAppendAVersionWhenTheSameResultIsSavedAgain", async () => {
    await record.execute(zip);
    await record.execute(zip);
    expect(store.versions).toHaveLength(1);
  });

  it("shouldAppendADistinctVersionWhenAValueIsCorrectedBackToAnEarlierOne", async () => {
    await record.execute(zip);
    await record.execute({ ...zip, score: "0:09" });
    await record.execute(zip);
    const stamps = store.versions.map((v) => v.record.capturedAt);
    expect(new Set(stamps).size).toBe(3);
    expect(store.versions.at(-1)!.record.games.zip).toMatchObject({ score: "0:08" });
  });

  it("shouldKeepAverageAndPuzzleNumberWhenOnlyTheTimeIsCorrected", async () => {
    await record.execute(zip);
    const day = await record.execute({ ownerEmail: OWNER, date: DAY, game: "zip", score: "0:09" });
    expect(day.games.zip).toEqual({ number: 449, score: "0:09", scoreSeconds: 9, avg: "0:17", avgSeconds: 17, avgCapturedAt: expect.any(String) });
  });

  it("shouldReplaceAverageAndNumberWhenNewValuesAreGiven", async () => {
    await record.execute(zip);
    const day = await record.execute({ ...zip, avg: "0:20", number: 450 });
    expect(day.games.zip).toMatchObject({ number: 450, avg: "0:20", avgSeconds: 20 });
  });

  it("shouldKeepMetadataFromAnotherCaptureWhenTheTimeIsCorrected", async () => {
    store.versions.push({ ownerId: "u1", record: { schema: 1, date: DAY, games: { zip: { number: 449, score: "0:08", scoreSeconds: 8, raw: { from: "other" } } } } });
    const day = await record.execute({ ownerEmail: OWNER, date: DAY, game: "zip", score: "0:09" });
    expect(day.games.zip).toMatchObject({ score: "0:09", number: 449, raw: { from: "other" } });
  });

  it("shouldKeepGamesCapturedByOtherSourcesWhenRecordingByHand", async () => {
    store.versions.push({ ownerId: "u1", record: { schema: 1, date: DAY, games: { pinpoint: { number: 530, score: "3", guesses: 3 } } } });
    const day = await record.execute(zip);
    expect(Object.keys(day.games).sort()).toEqual(["pinpoint", "zip"]);
  });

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

  it("shouldKeepEachOwnersDaysSeparate", async () => {
    const lookup = owners({ [OWNER]: "u1", "b@example.com": "u2" });
    const rec = new RecordGameResult(lookup, store, () => new Date());
    await rec.execute(zip);
    const other = await rec.execute({ ...zip, ownerEmail: "b@example.com", game: "queens" });
    expect(Object.keys(other.games)).toEqual(["queens"]);
  });

  it.each([
    ["a time that is not M:SS", { score: "8" }],
    ["seconds above 59", { score: "0:75" }],
    ["an unknown game", { game: "chess" }],
    ["a game that is not recorded by hand", { game: "nope" }],
    ["a malformed average", { avg: "fast" }],
    ["a non-positive puzzle number", { number: 0 }],
  ])("shouldRejectWhenResultHas %s", async (_l, over) => {
    await expect(record.execute({ ...zip, ...over })).rejects.toBeInstanceOf(InvalidGameResult);
    expect(store.versions).toHaveLength(0);
  });

  it.each(["2026-02-30", "13/10/2026", ""])("shouldRejectWhenDateIs(%s)", async (date) => {
    await expect(record.execute({ ...zip, date })).rejects.toBeInstanceOf(InvalidPlayDate);
  });

  it("shouldFailWhenTheOwnerHasNoAccount", async () => {
    await expect(record.execute({ ...zip, ownerEmail: "nobody@example.com" })).rejects.toBeInstanceOf(NotFoundError);
  });
});

describe("RecordGameResult play date vs today", () => {
  const at = (iso: string) => new RecordGameResult(owners({ [OWNER]: "u1" }), store, () => new Date(iso));
  const NEAR_MIDNIGHT_UTC = "2026-10-13T23:30:00Z";

  it("shouldAcceptTodayInThePlayersTimezoneWhenItIsAlreadyTomorrowInUtc", async () => {
    await expect(at(NEAR_MIDNIGHT_UTC).execute({ ...zip, date: "2026-10-14", tz: "Pacific/Auckland" })).resolves.toBeDefined();
  });

  it("shouldRejectTomorrowInThePlayersTimezoneWhenItIsStillTodayThere", async () => {
    await expect(at(NEAR_MIDNIGHT_UTC).execute({ ...zip, date: "2026-10-14", tz: "America/Los_Angeles" })).rejects.toBeInstanceOf(InvalidPlayDate);
  });

  it.each([[undefined], ["Mars/Base"]])("shouldTolerateTheEarliestTimezoneWhenTimezoneIsMissingOrUnknown (%s)", async (tz) => {
    const r = at(NEAR_MIDNIGHT_UTC);
    await expect(r.execute({ ...zip, date: "2026-10-14", tz })).resolves.toBeDefined();
    await expect(r.execute({ ...zip, date: "2026-10-15", tz })).rejects.toBeInstanceOf(InvalidPlayDate);
  });
});

describe("GetSummary", () => {
  it("shouldUseTheLatestVersionOfEachDateWhenAGameWasEdited", async () => {
    await record.execute(zip);
    await record.execute({ ...zip, score: "0:05" });
    const summary = await new GetSummary(owners({ [OWNER]: "u1" }), store).execute({ ownerEmail: OWNER, today: DAY });
    expect(summary.days).toBe(1);
    expect(summary.games.zip!.best).toEqual({ seconds: 5, date: DAY });
  });

  it("shouldNotCountAnotherOwnersDays", async () => {
    await record.execute(zip);
    const other = await new GetSummary(owners({ "b@example.com": "u2" }), store).execute({ ownerEmail: "b@example.com", today: DAY });
    expect(other.days).toBe(0);
  });

  it("shouldListTheLastFivePinpointResultsNewestFirst", async () => {
    for (const d of ["07", "08", "09", "10", "11", "12"]) await record.execute({ ownerEmail: OWNER, date: `2026-10-${d}`, game: "pinpoint", score: d === "12" ? "X" : "3" });
    const summary = await new GetSummary(owners({ [OWNER]: "u1" }), store).execute({ ownerEmail: OWNER, today: DAY });
    expect(summary.pinpoint.map((p) => p.date.slice(-2))).toEqual(["12", "11", "10", "09", "08"]);
    expect(summary.pinpoint[0]).toEqual({ date: "2026-10-12", guesses: 5, lost: true });
  });

  it("shouldRejectWhenTodayIsNotARealDate", async () => {
    await expect(new GetSummary(owners({ [OWNER]: "u1" }), store).execute({ ownerEmail: OWNER, today: "nope" })).rejects.toBeInstanceOf(InvalidPlayDate);
  });

  it("shouldFailWhenThereIsNoOwnerAccount", async () => {
    await expect(new GetSummary(owners({}), store).execute({ ownerEmail: OWNER, today: DAY })).rejects.toBeInstanceOf(NotFoundError);
  });
});
