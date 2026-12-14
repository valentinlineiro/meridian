import { chessRow, eloChange, gamesRow, GamesSummaryIn, syncChip, windowStart } from './overview.model';
// minimal summaries: only what the Overview reads of each game

// "Now" is 2026-11-10 09:00 UTC (a Tuesday). Every date below is relative to it.
const NOW = Date.parse('2026-11-10T09:00:00Z');
const DAY = 864e5;
const day = (back: number) => new Date(NOW - back * DAY).toISOString().slice(0, 10);
const iso = (back: number, extra = 0) => new Date(NOW - back * DAY - extra).toISOString();

// Local calendar days: "ayer" is the previous calendar day even when it was less than 24 hours ago.
describe('syncChip: when the data was synced, in calendar days', () => {
  const at = (day: number, h: number, min = 0) => new Date(2026, 10, day, h, min).toISOString(); // 10 nov 2026 local = today
  const now = new Date(2026, 10, 10, 10, 0).getTime();
  it('shouldSayTodayForTheSameCalendarDay', () => {
    expect(syncChip(at(10, 0, 30), now)).toEqual({ text: 'sincronizado hoy', stale: false });
  });
  it('shouldSayYesterdayForTheCalendarDayBeforeEvenWhenItWasLessThan24HoursAgo', () => {
    expect(syncChip(at(9, 23, 30), now)).toEqual({ text: 'sincronizado ayer', stale: false }); // 10.5 hours ago, but yesterday
    expect(syncChip(at(9, 10, 1), now)).toEqual({ text: 'sincronizado ayer', stale: false });
  });
  it('shouldCountCalendarDaysWhenOlder', () => {
    expect(syncChip(at(8, 12), now)).toEqual({ text: 'sincronizado hace 2 días', stale: false });
    expect(syncChip(at(5, 12), now)).toEqual({ text: 'sincronizado hace 5 días', stale: true });
  });
  it('shouldKeepTheFreshnessRuleOfTwoDaysUntouched', () => {
    expect(syncChip(new Date(now - 2 * 864e5).toISOString(), now)?.stale).toBe(false);
    expect(syncChip(new Date(now - 2 * 864e5 - 60_000).toISOString(), now)?.stale).toBe(true);
  });
  it('shouldSayTodayForATimestampInTheFuture', () => {
    expect(syncChip(at(10, 23), now)?.text).toBe('sincronizado hoy'); // clock skew
  });
  it('shouldSayNothingWithoutADate', () => {
    expect(syncChip(null, now)).toBeNull();
  });
});

describe('eloChange: the rating between two observed readings', () => {
  const snap = (back: number, elo: number | null) => ({ createdAt: iso(back), elo });
  it('shouldCompareWithTheLastReadingOlderThan28Days', () => {
    expect(eloChange([snap(60, 800), snap(30, 850), snap(10, 880), snap(0, 900)], NOW)).toEqual({ from: 850, to: 900, diff: 50, since: day(30) });
  });
  it('shouldFallBackToTheFirstReadingAndDateIt', () => {
    expect(eloChange([snap(20, 850), snap(5, 870), snap(0, 900)], NOW)).toEqual({ from: 850, to: 900, diff: 50, since: day(20) });
  });
  it('shouldIgnoreReadingsWithoutRating', () => {
    expect(eloChange([snap(40, 800), snap(20, null), snap(0, 820)], NOW)).toMatchObject({ from: 800, to: 820 });
  });
  it('shouldSayNothingWithASingleReading', () => {
    expect(eloChange([snap(0, 900)], NOW)).toBeNull();
    expect(eloChange([], NOW)).toBeNull();
  });
});

describe('chessRow', () => {
  const recent = (delta: { diff: number; lower: number; upper: number } | null, games = 50) =>
    ({ limit: 50, games, decided: games, winRate: 0.6, delta, before: delta ? { games: 100 } : null });
  const matches = Array.from({ length: 60 }, (_, i) => ({ played_at: Math.floor((NOW - i * DAY) / 1000) })); // newest first
  const base = { summary: { currentElo: 900 }, timeline: { snapshots: [{ createdAt: iso(40), elo: 850 }, { createdAt: iso(0), elo: 900 }] }, matches, now: NOW };

  it('shouldSayThePeriodTheWindowCovers', () => {
    const r = chessRow({ ...base, recent: recent({ diff: 0.06, lower: 0.01, upper: 0.11 }) });
    expect(r.form).toContain('Últimas 50 partidas (desde el ' + new Date(NOW - 49 * DAY).getUTCDate());
    expect(r.form).toContain('60,0 % de victorias');
    expect(r.form).toContain('+6,0 puntos de % (entre +1,0 y +11,0)');
    expect(r.verdict).toMatchObject({ label: 'Mejorando' });
  });
  it('shouldSayNoClearChangeWhenTheIntervalIncludesZero', () => {
    const r = chessRow({ ...base, recent: recent({ diff: 0.06, lower: -0.08, upper: 0.2 }) });
    expect(r.verdict).toMatchObject({ state: 'no-signal' });
    expect(r.form).toContain('sin diferencia clara frente a las anteriores');
    expect(r.form).not.toContain('entre'); // an interval that spans 0 prints no number
  });
  it('shouldGiveTheDateOfTheNewestGameApartFromTheSync', () => {
    const t = Date.parse('2026-09-30T10:00:00Z') / 1000;
    expect(chessRow({ ...base, recent: recent(null), matches: [{ played_at: t - 86400 }, { played_at: t }] }).lastGame).toMatch(/^Última partida: 30 sep/);
    expect(chessRow({ ...base, recent: recent(null), matches: [] }).lastGame).toBeNull();
  });
  it('shouldSayFewDataWhenThereAreNoGamesBeforeTheWindow', () => {
    expect(chessRow({ ...base, recent: recent(null) }).verdict).toMatchObject({ state: 'few-data' });
  });
  it('shouldSayThereAreNoGamesInsteadOfAnEmptyWindow', () => {
    for (const games of [0, null]) expect(chessRow({ ...base, recent: { ...recent(null), games } }).form).toBe('Aún sin partidas registradas');
  });
  it('shouldOmitThePeriodWhenTheMatchesDoNotReachTheWindow', () => {
    const r = chessRow({ ...base, matches: matches.slice(0, 10), recent: recent({ diff: 0.06, lower: 0.01, upper: 0.11 }) });
    expect(r.form).toMatch(/^Últimas 50 partidas: /);
  });
  it('shouldGiveTheEloAndItsDatedChangeApart', () => {
    const r = chessRow({ ...base, recent: recent(null) });
    const d = new Date(NOW - 40 * DAY);
    expect(r.elo).toBe(900);
    expect(r.eloChange).toBe(`+50 desde el ${d.getUTCDate()} ${['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'][d.getUTCMonth()]}`);
  });
  it('shouldGiveNoChangeWhenThereIsNothingToDate', () => {
    const r = chessRow({ ...base, timeline: { snapshots: [{ createdAt: iso(0), elo: 900 }] }, recent: recent(null) });
    expect(r.elo).toBe(900);
    expect(r.eloChange).toBeNull();
  });
  it('shouldGiveNoEloWhenTheSummaryHasNone', () => {
    expect(chessRow({ ...base, summary: null, recent: recent(null) })).toMatchObject({ elo: null, eloChange: null });
  });
});

describe('gamesRow: what needs a look first across the games', () => {
  const g = (label: string, pending: string | null = null) => ({ interpretation: { label, pending } });
  const sum = (games: Record<string, ReturnType<typeof g>>, extra: Partial<GamesSummaryIn> = {}): GamesSummaryIn => ({ games, to: day(0), playStreak: { current: 3, max: 9 }, ...extra });

  it('shouldHeadWithTheWorstVerdictAndCountTheRest', () => {
    const r = gamesRow(sum({ zip: g('mejora_sostenida'), tango: g('deterioro'), queens: g('estable'), patches: g('datos_insuficientes') }));
    expect(r!.verdict).toMatchObject({ state: 'confirmed', dir: 'down' });
    expect(r!.name).toBe('Tango'); // the game that originates the verdict
    expect(r!.line).toBe('Tango: Bajando · además 1 mejorando, 1 sin cambios, 1 con pocos datos'); // the others, not the head again
  });
  it('shouldRankAPossibleFallAboveAConfirmedRise', () => {
    const r = gamesRow(sum({ zip: g('mejora_sostenida'), tango: g('estable', 'deterioro') }));
    expect(r!.verdict).toMatchObject({ state: 'possible', dir: 'down' });
    expect(r!.line).toBe('Tango: Bajando · además 1 mejorando');
  });
  it('shouldJustCountWhenNoGameSaysAnything', () => {
    const r = gamesRow(sum({ zip: g('estable'), tango: g('estable'), queens: g('datos_insuficientes') }));
    expect(r!.line).toBe('2 sin cambios · 1 con pocos datos');
  });
  it('shouldLinkToTheReportOfTheGameBehindTheVerdict', () => {
    expect(gamesRow(sum({ zip: g('mejora_sostenida'), tango: g('deterioro'), queens: g('estable') }))!.link).toBe('/games/tango');
    expect(gamesRow(sum({ zip: g('estable'), tango: g('estable', 'deterioro') }))!.link).toBe('/games/tango'); // a possible fall also says something
    expect(gamesRow(sum({ zip: g('estable'), mini_sudoku: g('mejora_sostenida') }))!.link).toBe('/games/mini_sudoku');
  });
  it('shouldLinkToGamesWhenNoGameSaysAnything', () => {
    expect(gamesRow(sum({ zip: g('estable'), tango: g('estable'), queens: g('datos_insuficientes') }))!.link).toBe('/games');
    expect(gamesRow(sum({ zip: g('datos_insuficientes') }))!.link).toBe('/games');
  });
  it('shouldSayFewDataWhenNoGameHasHistory', () => {
    expect(gamesRow(sum({ zip: g('datos_insuficientes') }))!.verdict).toMatchObject({ state: 'few-data' });
  });
  it('shouldGiveNothingWhileLoggingAndTheLastRecordDateWhenTheLogHasLapsed', () => {
    expect(gamesRow(sum({ zip: g('estable') }))!.note).toBe('');
    expect(gamesRow(sum({ zip: g('estable') }, { playStreak: { current: 1, max: 9 } }))!.note).toBe('');
    const now = new Date(2026, 10, 10).getTime();
    expect(gamesRow(sum({ zip: g('estable') }, { playStreak: { current: 0, max: 9 }, to: '2026-11-03' }), now)!.note).toBe('Último registro: 3 nov');
    expect(gamesRow(sum({ zip: g('estable') }, { playStreak: { current: 0, max: 9 }, to: '2025-12-30' }), now)!.note).toBe('Último registro: 30 dic 2025'); // the year shows when it is not this one
  });
  describe('focus: the number of the game behind the verdict', () => {
    const withData = (label: string, median: number | null) => ({ interpretation: { label, pending: null }, series: [{ date: '2026-11-01', eff: 1.3 }, { date: '2026-11-02', eff: 0.7 }], windows: { '28': { eff: { median } } } });
    it('shouldGiveTheSpeedAgainstTheAverageAndTheLastResultsOfThatGame', () => {
      const r = gamesRow(sum({ zip: withData('estable', 1.1), tango: withData('deterioro', 0.94) } as never));
      expect(r!.focus).toMatchObject({ big: '−6 %', cap: 'Tango · más lento que la media' });
      expect(r!.focus!.bars.bars).toHaveLength(2);
    });
    it('shouldSayFasterWhenTheMedianIsAboveTheAverage', () => {
      expect(gamesRow(sum({ zip: withData('mejora_sostenida', 1.14) } as never))!.focus).toMatchObject({ big: '+14 %', cap: 'Zip · más rápido que la media' });
    });
    it('shouldGiveNoFocusWhenNoGameSaysAnythingOrTheMedianIsMissing', () => {
      expect(gamesRow(sum({ zip: withData('estable', 1.1) } as never))!.focus).toBeNull();
      expect(gamesRow(sum({ tango: withData('deterioro', null) } as never))!.focus).toBeNull();
      expect(gamesRow(sum({ tango: g('deterioro') }))!.focus).toBeNull(); // a summary without series or windows
    });
  });
  it('shouldSayTheLogIsEmptyAndGiveNoVerdict', () => {
    expect(gamesRow(sum({}))).toEqual({ verdict: null, name: null, link: '/games', linkLabel: 'Ver Games', line: 'Sin partidas registradas aún', note: '', recency: null, focus: null });
  });
});


describe('windowStart', () => {
  it('shouldGiveTheOldestDateOfTheNewestN', () => {
    const m = [{ played_at: 1_700_000_300 }, { played_at: 1_700_000_200 }, { played_at: 1_700_000_100 }];
    expect(windowStart(m, 2)).toBe(new Date(1_700_000_200 * 1000).toISOString().slice(0, 10));
    expect(windowStart(m, 5)).toBeNull();
  });
});
