// What Hoy says, as pure functions of what the API answered: global + trend for Ajedrez and all Games, and levels for Idiomas.
import { pc1 } from '../../core/format';
import { calendarDaysAgo, DAY, isStale, shortDate, sign } from '../../core/xp-week';
import { attentionOrder, gameName, verdictFor } from '../../core/words';

export interface ChessRecentIn { games?: number | null; winRate?: number | null }
export interface ChessSummaryIn { currentElo?: number | null; latestElo?: number | null; games?: number | null; winRate?: number | null }
export interface TimelineIn { snapshots?: { createdAt: string; elo?: number | null }[] }
export interface GameWinIn { eff?: { median: number | null }; delta?: { effRel?: { value: number | null; arrow?: 'up' | 'down' | 'flat' | null } } | null }
export interface GameIn {
  n?: number;
  interpretation: { label: string; pending: string | null };
  series?: { date: string; eff: number }[];
  windows?: Record<string, GameWinIn>;
}
export interface GamesSummaryIn {
  games: Record<string, GameIn>;
  to?: string | null;
}

export function syncChip(iso: string | null | undefined, now: number): { text: string; stale: boolean } | null {
  if (!iso) return null;
  const days = calendarDaysAgo(iso, now);
  return { text: 'sincronizado ' + (days === 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`), stale: isStale(iso, now) };
}

interface Snap { createdAt: string; elo?: number | null }
export function eloChange(snaps: Snap[], now: number): { from: number; to: number; diff: number; since: string } | null {
  const rated = snaps.filter((s) => s.elo != null).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const latest = rated[rated.length - 1];
  const base = [...rated].reverse().find((s) => Date.parse(s.createdAt) <= now - 28 * DAY) ?? rated[0];
  if (!latest || !base || base === latest) return null;
  return { from: base.elo!, to: latest.elo!, diff: latest.elo! - base.elo!, since: base.createdAt.slice(0, 10) };
}

export function chessRow(i: {
  recent: ChessRecentIn | null; summary: ChessSummaryIn | null; timeline: TimelineIn | null; now: number;
}) {
  const s = i.summary, r = i.recent;
  const elo = s?.currentElo ?? s?.latestElo ?? null;
  const ch = elo != null ? eloChange(i.timeline?.snapshots ?? [], i.now) : null;
  const globalParts: string[] = [];
  if (typeof s?.games === 'number' && s.games > 0) globalParts.push(`${s.games} partidas`);
  if (typeof s?.winRate === 'number') globalParts.push(`${pc1(s.winRate * 100)} victorias`);
  const recentLine = r?.games && typeof r.winRate === 'number' ? `Reciente (${r.games}): ${pc1(r.winRate * 100)}` : null;
  return {
    elo,
    eloChange: ch ? `${sign(ch.diff)} desde el ${shortDate(ch.since, i.now)}` : null,
    global: globalParts.length ? globalParts.join(' · ') : 'Aún sin partidas',
    recent: recentLine,
  };
}

export interface GameOverviewRow {
  key: string;
  name: string;
  global: string;
  trendLabel: string;
  trendCls: string;
}

export function gamesRows(s: GamesSummaryIn): GameOverviewRow[] {
  const keys = attentionOrder(s.games);
  return keys.map((k) => {
    const g = s.games[k]!;
    const allEff = g.windows?.['all']?.eff?.median ?? g.windows?.['28']?.eff?.median ?? null;
    const global = typeof allEff === 'number' && Number.isFinite(allEff)
      ? `${sign(Math.round((allEff - 1) * 100))} % vs media`
      : g.n ? `${g.n} ${g.n === 1 ? 'partida' : 'partidas'}` : 'Sin datos';
    const vd = verdictFor(g.interpretation);
    const trendLabel = vd.state === 'confirmed' || vd.state === 'possible'
      ? (vd.dir === 'up' ? '▲ Mejorando' : '▼ Bajando')
      : vd.state === 'no-signal' ? '▬ Estable' : '—';
    const trendCls = vd.dir === 'up' ? 'pill pill-win' : vd.dir === 'down' ? 'pill pill-warn' : 'pill pill-draw';
    return { key: k, name: gameName(k), global, trendLabel, trendCls };
  });
}
