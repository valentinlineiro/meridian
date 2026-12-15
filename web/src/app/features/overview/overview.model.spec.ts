import { chessRow, eloChange, gamesRows, GamesSummaryIn, syncChip } from './overview.model';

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
    expect(syncChip(at(9, 23, 30), now)).toEqual({ text: 'sincronizado ayer', stale: false });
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
    expect(syncChip(at(10, 23), now)?.text).toBe('sincronizado hoy');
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
  const base = {
    summary: { currentElo: 900, games: 120, winRate: 0.55 },
    timeline: { snapshots: [{ createdAt: iso(40), elo: 850 }, { createdAt: iso(0), elo: 900 }] },
    recent: { games: 50, winRate: 0.6 },
    now: NOW,
  };

  it('shouldGiveGlobalStatsRecentTrendAndDatedEloChange', () => {
    const r = chessRow(base);
    const d = new Date(NOW - 40 * DAY);
    const mon = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getUTCMonth()];
    expect(r.elo).toBe(900);
    expect(r.eloChange).toBe(`+50 desde el ${d.getUTCDate()} ${mon}`);
    expect(r.global).toBe('120 partidas · 55,0 % victorias');
    expect(r.recent).toBe('Reciente (50): 60,0 %');
  });

  it('shouldSayNoGamesWhenSummaryHasNoneAndOmitRecentWhenMissing', () => {
    const r = chessRow({ summary: { currentElo: 900, games: 0 }, timeline: { snapshots: [{ createdAt: iso(0), elo: 900 }] }, recent: null, now: NOW });
    expect(r.global).toBe('Aún sin partidas');
    expect(r.recent).toBeNull();
    expect(r.eloChange).toBeNull();
  });

  it('shouldGiveNoEloWhenTheSummaryHasNone', () => {
    expect(chessRow({ ...base, summary: null })).toMatchObject({ elo: null, eloChange: null, global: 'Aún sin partidas' });
  });
});

describe('gamesRows', () => {
  const g = (label: string, pending: string | null = null, extra: object = {}) => ({ interpretation: { label, pending }, ...extra });
  const sum = (games: GamesSummaryIn['games']): GamesSummaryIn => ({ games, to: day(0) });

  it('shouldOrderGamesByAttentionAndFormatGlobalAndTrend', () => {
    const rows = gamesRows(sum({
      zip: g('mejora_sostenida', null, { windows: { all: { eff: { median: 1.14 } } } }),
      tango: g('deterioro', null, { windows: { '28': { eff: { median: 0.94 } } } }),
      queens: g('estable', null, { n: 12 }),
      patches: g('datos_insuficientes'),
    }));
    expect(rows.map((r) => r.key)).toEqual(['tango', 'zip', 'queens', 'patches']);
    expect(rows[0]).toMatchObject({ name: 'Tango', global: '−6 % vs media', trendLabel: '▼ Bajando', trendCls: 'pill pill-warn' });
    expect(rows[1]).toMatchObject({ name: 'Zip', global: '+14 % vs media', trendLabel: '▲ Mejorando', trendCls: 'pill pill-win' });
    expect(rows[2]).toMatchObject({ name: 'Queens', global: '12 partidas', trendLabel: '▬ Estable', trendCls: 'pill pill-draw' });
    expect(rows[3]).toMatchObject({ name: 'Patches', global: 'Sin datos', trendLabel: '—', trendCls: 'pill pill-draw' });
  });

  it('shouldReturnEmptyArrayWhenNoGamesExist', () => {
    expect(gamesRows(sum({}))).toEqual([]);
  });
});
