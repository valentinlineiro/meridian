import { afterNextRender, ApplicationRef, ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, finalize, forkJoin, map, Observable, of } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { StatsService } from '../../core/stats.service';
import { SyncService } from '../../core/sync.service';
import { Langs, XpDay } from '../../core/courses';
import { ErrorBlock } from '../../shared/error-block';
import { Help } from '../../shared/help';
import { ResultBars } from '../../shared/result-bars';
import { Sparkline } from '../../shared/sparkline';
import { VerdictPill } from '../../shared/verdict';
import { GamesRegister } from '../../shared/games-register/games-register';
import { localToday } from '../../core/format';
import { chessRow, ChessRecentIn, ChessSummaryIn, gamesRow, GamesSummaryIn, syncChip, TimelineIn } from './overview.model';
import { xpBars, xpSummary, xpWeek, xpWeekLine } from '../../core/xp-week';

/**
 * Hoy: how you are doing against your own normal, one card per domain. Each domain loads independently so Ajedrez
 * paints immediately without waiting on slower endpoints; every request fails on its own into null ("No disponible").
 */
interface Match { played_at?: number | null }
interface ChessRaw { stats: ChessSummaryIn | null; recent: ChessRecentIn | null; timeline: TimelineIn | null; matches: Match[] | null }
interface LangRaw { langs: Langs | null; summaries: XpDay[] | null }

const NA = 'No disponible';
const orNull = <T>(o: Observable<T>) => o.pipe(catchError(() => of(null)));
const formatToday = () => {
  const s = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const listEs = (items: string[]) => new Intl.ListFormat('es', { style: 'long', type: 'conjunction' }).format(items);

function chessView(d: ChessRaw, now: number) {
  const snaps = d.timeline?.snapshots ?? [];
  // /api/stats/timeline lists snapshots of every source: only one with an ELO reading is a chess sync
  const chessSynced = snaps.filter((s) => s.elo != null).at(-1)?.createdAt ?? null;
  const c = chessRow({ recent: d.recent, summary: d.stats, timeline: d.timeline, matches: d.matches, now });
  const trend = snaps.filter((s) => s.elo != null).slice(-30).map((s) => ({ date: s.createdAt.slice(0, 10), elo: s.elo! }));
  return { ...c, form: c.form ?? NA, trend, freshChip: syncChip(chessSynced, now) };
}

function langView(d: LangRaw, now: number) {
  const today = new Date(now).toISOString().slice(0, 10);
  const xpSynced = d.langs?.updatedAt ?? null;
  const w = d.summaries ? xpWeek(d.summaries, xpSynced, now) : null;
  const xb = w?.state === 'ok' ? xpBars(w) : null;
  return {
    ...(w?.state === 'ok' ? (({ big, delta, note }) => ({ big, delta, line: note }))(xpSummary(w, today))
      : { big: '—', delta: '', line: !d.summaries ? NA : !w ? 'Sin sincronizar todavía' : xpWeekLine(w, today) }),
    bars: xb?.bars ?? [],
    aria: xb?.aria ?? '',
    freshChip: syncChip(xpSynced, now),
  };
}

function gamesView(raw: GamesSummaryIn | null, now: number) {
  let g: ReturnType<typeof gamesRow> | null = null;
  try { g = raw ? gamesRow(raw, now) : null; } catch { g = null; }
  return {
    registered: !!raw && raw.to === localToday(),
    line: raw ? g?.line ?? NA : NA,
    verdict: g?.verdict ?? null,
    note: g?.note ?? '',
    recency: g?.recency ?? null,
    link: g?.link ?? '/games',
    linkLabel: g?.linkLabel ?? 'Ver Games',
    focus: g?.focus ?? null,
  };
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-overview',
  imports: [ErrorBlock, GamesRegister, Help, ResultBars, RouterLink, Sparkline, VerdictPill],
  templateUrl: './overview.html',
})
export class Overview {
  private readonly api = inject(ApiClient);
  private readonly stats = inject(StatsService);
  protected readonly sync = inject(SyncService);

  protected readonly chessRes = rxResource<ChessRaw, unknown>({ stream: () => this.loadChess() });
  protected readonly langRes = rxResource<LangRaw, unknown>({ stream: () => this.loadLang() });
  protected readonly gamesRes = rxResource<GamesSummaryIn | null, unknown>({ stream: () => this.loadGames() });

  protected readonly today = signal(formatToday());
  protected readonly chess = computed(() => { const d = this.chessRes.value(); return d ? chessView(d, Date.now()) : null; });
  protected readonly lang = computed(() => { const d = this.langRes.value(); return d ? langView(d, Date.now()) : null; });
  protected readonly games = computed(() => this.gamesRes.hasValue() && !this.gamesRes.isLoading() ? gamesView(this.gamesRes.value() ?? null, Date.now()) : null);

  protected readonly stale = computed(() => !!(this.chess()?.freshChip?.stale || this.lang()?.freshChip?.stale));
  protected readonly loading = computed(() => this.chessRes.isLoading() || this.langRes.isLoading() || this.gamesRes.isLoading());

  /** Names the specific domains that failed to load, for one clear retry banner at the top. */
  private readonly failedDomains = computed(() => {
    const bad: string[] = [];
    const c = this.chessRes.value();
    if (c && Object.values(c).some((x) => x === null)) bad.push('Ajedrez');
    const l = this.langRes.value();
    if (l && Object.values(l).some((x) => x === null)) bad.push('Idiomas');
    if (this.gamesRes.hasValue() && !this.gamesRes.isLoading() && this.gamesRes.value() === null) bad.push('Games');
    return bad;
  });
  protected readonly failMessage = computed(() => {
    const bad = this.failedDomains();
    if (!bad.length) return '';
    return bad.length === 1 ? `No cargó ${bad[0]}.` : `No cargaron ${listEs(bad)}.`;
  });

  private readonly app = inject(ApplicationRef);
  private readonly reg = viewChild.required(GamesRegister);
  /** Today's stored games for the sheet; null when the day could not be read. */
  protected readonly day = signal<Record<string, { score?: string | null; avg?: string | null }> | null>(null);
  /** What the last save from here did, said once in a status region. */
  protected readonly note = signal('');
  protected readonly opening = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (GamesRegister.hasDraft()) this.openRegister();
      const onVis = () => { if (document.visibilityState === 'visible') this.today.set(formatToday()); };
      document.addEventListener('visibilitychange', onVis);
      destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVis));
    });
  }

  protected reload(): void {
    this.chessRes.reload();
    this.langRes.reload();
    this.gamesRes.reload();
  }

  /** Reads today's record, then opens the sheet over it. A failed read opens the sheet empty and says so; nothing stored is touched. */
  protected openRegister(): void {
    if (this.opening()) return;
    this.opening.set(true);
    this.api.get<{ day?: { games?: Record<string, { score?: string | null; avg?: string | null }> } }>('/api/me/linkedin-games', { date: localToday() })
      .pipe(finalize(() => this.opening.set(false)))
      .subscribe({
        next: (r) => this.show(r.day?.games ?? {}),
        error: () => this.show(null),
      });
  }
  private show(day: Record<string, { score?: string | null; avg?: string | null }> | null): void {
    this.day.set(day);
    this.app.tick(); // the sheet reads its input when it opens
    this.reg().open();
  }
  protected saved(note: string): void { this.note.set(note); this.gamesRes.reload(); }

  private loadChess(): Observable<ChessRaw> {
    const stat = this.stats.session();
    return forkJoin({
      stats: orNull(stat<ChessSummaryIn>('summary', '/api/stats/summary')),
      timeline: orNull(stat<TimelineIn>('timeline', '/api/stats/timeline')),
      recent: orNull(stat<ChessRecentIn>('recent', '/api/stats/recent', { limit: 50 })),
      matches: orNull(this.api.get<{ rows?: Match[] }>('/api/matches', { limit: 100 })),
    }).pipe(map((r) => ({ stats: r.stats, timeline: r.timeline, recent: r.recent, matches: r.matches ? r.matches.rows ?? [] : null })));
  }

  private loadLang(): Observable<LangRaw> {
    return forkJoin({
      langs: orNull(this.api.get<Langs>('/api/languages')),
      xp: orNull(this.api.get<{ summaries?: XpDay[] }>('/api/languages/xp', { days: 45 })),
    }).pipe(map((r) => ({ langs: r.langs, summaries: r.xp ? r.xp.summaries ?? [] : null })));
  }

  private loadGames(): Observable<GamesSummaryIn | null> {
    return orNull(this.api.get<{ summary?: GamesSummaryIn }>('/api/me/linkedin-games/summary', { today: localToday() }))
      .pipe(map((r) => r?.summary ?? null));
  }
}
