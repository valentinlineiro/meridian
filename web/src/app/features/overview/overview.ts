import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { StatsService } from '../../core/stats.service';
import { Course, flag, Langs, Section } from '../../core/courses';
import { pc1 } from '../../core/format';
import { ErrorBlock } from '../../shared/error-block';
import { Sparkline } from '../../shared/sparkline';
import { localToday } from '../../core/format';
import { chessRow, ChessRecentIn, ChessSummaryIn, gamesRows, GamesSummaryIn, syncChip, TimelineIn } from './overview.model';

function currentCefr(sections: Section[]): string | null {
  const valid = sections.filter((s) => (s.totalUnits ?? 0) > 0 && s.cefrLevel);
  if (!valid.length) return null;
  const active = valid.find((s) => (s.completedUnits ?? 0) < (s.totalUnits ?? 0)) ?? valid[valid.length - 1]!;
  return active.cefrLevel ?? null;
}

interface CurriculumCourse {
  courseId: string; completedUnits?: number | null; totalUnits?: number | null;
  cefrBreakdown?: { cefrLevel: string | null; completedUnits?: number | null; totalUnits?: number | null }[];
}
interface LangAnalyticsIn { curriculumProgress?: CurriculumCourse[] }
interface ChessRaw { stats: ChessSummaryIn | null; recent: ChessRecentIn | null; timeline: TimelineIn | null }
interface LangRaw { langs: Langs | null; analytics: LangAnalyticsIn | null }

interface LangLevelRow { id: string; title: string; flag: string; level: string | null; pct: number | null; units: string }

const orNull = <T>(o: Observable<T>) => o.pipe(catchError(() => of(null)));
const formatToday = () => {
  const s = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const listEs = (items: string[]) => new Intl.ListFormat('es', { style: 'long', type: 'conjunction' }).format(items);

function chessView(d: ChessRaw, now: number) {
  const snaps = d.timeline?.snapshots ?? [];
  const chessSynced = snaps.filter((s) => s.elo != null).at(-1)?.createdAt ?? null;
  const c = chessRow({ recent: d.recent, summary: d.stats, timeline: d.timeline, now });
  const trend = snaps.filter((s) => s.elo != null).slice(-30).map((s) => ({ date: s.createdAt.slice(0, 10), elo: s.elo! }));
  return { ...c, trend, freshChip: syncChip(chessSynced, now) };
}

function langView(d: LangRaw, now: number) {
  const courses: Course[] = d.langs?.courses ?? [];
  const curList: CurriculumCourse[] = d.analytics?.curriculumProgress ?? [];
  const rows: LangLevelRow[] = courses.map((c) => {
    const cur = curList.find((x) => x.courseId === c.courseId);
    const done = cur?.completedUnits ?? 0, total = cur?.totalUnits ?? 0;
    const sections: Section[] = (cur?.cefrBreakdown ?? []).filter((g) => (g.totalUnits ?? 0) > 0)
      .map((g) => ({ cefrLevel: g.cefrLevel, completedUnits: g.completedUnits, totalUnits: g.totalUnits }));
    const level = total > 0 ? currentCefr(sections) : null;
    const pct = total > 0 ? done / total * 100 : null;
    return {
      id: c.courseId,
      title: c.title || c.courseId,
      flag: flag(c.learningLanguage),
      level,
      pct,
      units: total > 0 ? `${pc1(pct!)} · ${done}/${total} u.` : 'Sin lectura de nivel',
    };
  });
  const active = rows.filter((r) => r.pct !== null && r.pct > 0 && r.pct < 100);
  return {
    rows: (active.length ? active : rows).slice(0, 4),
    freshChip: syncChip(d.langs?.updatedAt ?? null, now),
    failed: !d.langs,
  };
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-overview',
  imports: [ErrorBlock, RouterLink, Sparkline],
  templateUrl: './overview.html',
})
export class Overview {
  private readonly api = inject(ApiClient);
  private readonly stats = inject(StatsService);

  protected readonly chessRes = rxResource<ChessRaw, unknown>({ stream: () => this.loadChess() });
  protected readonly langRes = rxResource<LangRaw, unknown>({ stream: () => this.loadLang() });
  protected readonly gamesRes = rxResource<GamesSummaryIn | null, unknown>({ stream: () => this.loadGames() });

  protected readonly today = signal(formatToday());
  protected readonly chess = computed(() => { const d = this.chessRes.value(); return d ? chessView(d, Date.now()) : null; });
  protected readonly lang = computed(() => { const d = this.langRes.value(); return d ? langView(d, Date.now()) : null; });
  protected readonly games = computed(() => {
    if (!this.gamesRes.hasValue() || this.gamesRes.isLoading()) return null;
    const raw = this.gamesRes.value();
    return raw ? { rows: gamesRows(raw), failed: false } : { rows: [], failed: true };
  });

  protected readonly loading = computed(() => this.chessRes.isLoading() || this.langRes.isLoading() || this.gamesRes.isLoading());

  private readonly failedDomains = computed(() => {
    const bad: string[] = [];
    const c = this.chessRes.value();
    if (c && Object.values(c).some((x) => x === null)) bad.push('Ajedrez');
    const l = this.langRes.value();
    if (l && l.langs === null) bad.push('Idiomas');
    if (this.gamesRes.hasValue() && !this.gamesRes.isLoading() && this.gamesRes.value() === null) bad.push('Games');
    return bad;
  });
  protected readonly failMessage = computed(() => {
    const bad = this.failedDomains();
    if (!bad.length) return '';
    return bad.length === 1 ? `No cargó ${bad[0]}.` : `No cargaron ${listEs(bad)}.`;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    const onVis = () => { if (document.visibilityState === 'visible') this.today.set(formatToday()); };
    document.addEventListener('visibilitychange', onVis);
    destroyRef.onDestroy(() => document.removeEventListener('visibilitychange', onVis));
  }

  protected reload(): void {
    this.chessRes.reload();
    this.langRes.reload();
    this.gamesRes.reload();
  }

  private loadChess(): Observable<ChessRaw> {
    const stat = this.stats.session();
    return forkJoin({
      stats: orNull(stat<ChessSummaryIn>('summary', '/api/stats/summary')),
      timeline: orNull(stat<TimelineIn>('timeline', '/api/stats/timeline')),
      recent: orNull(stat<ChessRecentIn>('recent', '/api/stats/recent', { limit: 50 })),
    });
  }

  private loadLang(): Observable<LangRaw> {
    return forkJoin({
      langs: orNull(this.api.get<Langs>('/api/languages')),
      analytics: orNull(this.api.get<LangAnalyticsIn>('/api/languages/analytics')),
    });
  }

  private loadGames(): Observable<GamesSummaryIn | null> {
    return orNull(this.api.get<{ summary?: GamesSummaryIn }>('/api/me/linkedin-games/summary', { today: localToday() }))
      .pipe(map((r) => r?.summary ?? null));
  }
}
