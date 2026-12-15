import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { SyncService } from '../../core/sync.service';
import { Course, CourseDetail, es, Langs, resolveSelectedCourseId, SELECTED_COURSE_KEY, XpDay } from '../../core/courses';
import { list, safe } from '../../core/guard';
import { calendarDaysAgo, isStale } from '../../core/xp-week';
import { Choice, Segmented } from '../../shared/segmented';
import { CourseDetailView } from './course-detail';
import {
  account, accountActivity, Analytics, concentration, Detail, intensity, LangData, legacyAccount, LegacyLang, Load, NA, staleLabel, weekdays,
} from './languages.view';
import { courseRows, periodSummary } from './scoreboard';

type PeriodKey = '7' | '30' | '90';
const PERIODS: readonly Choice[] = [{ k: '7', l: '7 días' }, { k: '30', l: '30 días' }, { k: '90', l: '90 días' }];

// Port of loadLanguagesDashboard/selectCourse/showCourseDetail (src/dashboard.client.js:298–419, 1143–1179).

/** 404: the source has nothing yet, a genuine empty answer (not a failure). */
const NONE = 'none' as const;
const attempt = <T>(o: Observable<T>): Observable<T | typeof NONE | null> =>
  o.pipe(catchError((e) => of(e instanceof HttpErrorResponse && e.status === 404 ? NONE : null)));
const ok = <T>(v: T | typeof NONE | null): v is T => v !== null && v !== NONE && !(v as { error?: unknown }).error;

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-languages',
  imports: [CourseDetailView, NgTemplateOutlet, Segmented],
  templateUrl: './languages.html',
})
export class Languages {
  /** The `:courseId` route param (absent on /languages). */
  readonly courseId = input<string>();

  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  protected readonly sync = inject(SyncService);

  // The route is one for /languages and /languages/:id: choosing a course reuses this view, so the catalogue is read once.
  protected readonly data = rxResource<Load, unknown>({ stream: () => this.load() });
  protected readonly state = computed(() => this.data.hasValue() ? this.data.value() : undefined);
  protected readonly d = computed(() => { const s = this.state(); return s?.kind === 'ok' ? s.d : null; });
  /** Some of the page's requests failed: its blocks say "No disponible", and this is where the owner can try again. */
  protected readonly partial = computed(() => { const d = this.d(); return !!d && (d.xp === null || d.analytics === null || d.goal === undefined); });

  /** URL param if in the catalogue, else the saved choice, else the most-XP course (resolveSelectedCourseId :388). */
  protected readonly selected = computed(() => { const d = this.d(); return d ? resolveSelectedCourseId(d.courses, this.courseId()) : null; });
  // A new selection cancels the request of the one before and empties the value: an old course never paints.
  private readonly detailRes = rxResource<CourseDetail | null, string | undefined>({
    params: () => this.showDetail() ? this.selected() ?? undefined : undefined,
    stream: ({ params: id }) => attempt(this.api.get<CourseDetail>('/api/languages/courses/' + encodeURIComponent(id))).pipe(
      map((r) => r === NONE ? {} : ok(r) ? r : null),
    ),
  });
  protected readonly detail = computed<Detail>(() => this.detailRes.hasValue() ? this.detailRes.value() : undefined);

  /** Level 2 is open whenever the URL names a valid course in the catalogue (survives page refresh and mobile tab reloads). */
  protected readonly showDetail = computed(() => {
    const id = this.courseId(), d = this.d();
    return !!id && !!d?.courses.some((c) => c.courseId === id);
  });
  protected readonly selectedCourse = computed(() => this.d()?.courses.find((c) => c.courseId === this.selected()));

  protected readonly staleAge = computed(() => { const d = this.d(); return d ? staleLabel(d) : null; });
  protected readonly account = computed(() => {
    const s = this.state();
    if (s?.kind === 'legacy') return safe(() => ({ ...legacyAccount(s.legacy), courses: '—', gap: '' }), { xp: '—', days: '—', daysSub: '', sync: NA, courses: '—', gap: '' });
    const d = this.d();
    if (!d) return null;
    return { ...safe(() => account(d), { xp: '—', courses: '—', gap: '' }), ...safe(() => accountActivity(d), { days: '—', daysSub: '', sync: NA }) };
  });
  protected readonly periods = PERIODS;
  protected readonly period = signal<PeriodKey>('30');
  protected pickPeriod(k: string) { this.period.set(k as PeriodKey); }
  /** The account's XP over the chosen period; null while unknown (the XP request failed). */
  protected readonly summary = computed(() => {
    const d = this.d();
    if (!d) return null;
    if (!d.xp) return { text: NA };
    const days = Number(this.period()), s = periodSummary(d.xp, days, new Date());
    if (!d.xp.length) return { text: 'Sin actividad registrada.' };
    // stale data: the period is measured against today, so a 0 here is "not observed", not "no activity"; no delta, say what we last saw
    const at = d.langs.updatedAt;
    if (at && isStale(at, Date.now())) {
      const ago = calendarDaysAgo(at, Date.now());
      return { text: ago >= days ? `Sin datos nuevos en los últimos ${days} días.` : `Últimos ${days} días, toda la cuenta: ${es(s.xp)} XP · ${s.activeDays} ${s.activeDays === 1 ? 'día' : 'días'} con actividad` };
    }
    return { text: `Últimos ${days} días, toda la cuenta: ${es(s.xp)} XP · ${s.activeDays} ${s.activeDays === 1 ? 'día' : 'días'} con actividad`
      + (s.delta === null ? '' : ` · ${s.delta > 0 ? '+' : s.delta < 0 ? '−' : ''}${Math.abs(Math.round(s.delta))} % frente a los ${days} anteriores`) };
  });
  /** One row per course: the ones under way (and those whose units were not read) first, the finished or not started ones folded. */
  private readonly allRows = computed(() => {
    const d = this.d();
    if (!d) return null;
    return safe(() => courseRows(d.courses, d.analytics?.curriculum?.courses ?? [], d.analytics?.curriculum?.recentDeltas ?? []), null);
  });
  protected readonly rows = computed(() => this.allRows()?.filter((r) => r.state === 'progress' || r.state === 'unread') ?? null);
  protected readonly restRows = computed(() => this.allRows()?.filter((r) => r.state === 'done' || r.state === 'new') ?? []);
  // The four analytics cards: unavailable when the request failed, blank when the source sent no activity (legacy).
  private readonly a = computed(() => { const d = this.d(); return !d ? undefined : !d.analytics ? null : d.analytics.activity ? d.analytics : undefined; });
  protected readonly intensity = computed(() => this.card((a) => intensity(a)));
  protected readonly weekdays = computed(() => this.card((a) => weekdays(a)));
  protected readonly concentration = computed(() => this.card((a) => concentration(a)));

  private card<T>(build: (a: Analytics) => T): T | typeof NA | undefined {
    const a = this.a();
    return a === undefined ? undefined : a === null ? NA : safe(() => build(a), NA);
  }
  protected readonly NA = NA;
  protected isNA = (v: unknown): v is typeof NA => v === NA;

  /** selectCourse :398 — remember the choice and put it in the URL; the course already in the URL adds no history entry. */
  protected select(id: string) {
    try { localStorage.setItem(SELECTED_COURSE_KEY, id); } catch { /* storage blocked: the URL still carries it */ }
    if (id !== this.courseId()) void this.router.navigate(['/languages', id]);
  }

  protected openDetail(id: string) {
    this.select(id);
  }

  protected back() {
    if (this.courseId()) void this.router.navigate(['/languages']);
  }

  private load(): Observable<Load> {
    return attempt(this.api.get<Langs>('/api/languages')).pipe(switchMap((langs) => {
      const courses = ok(langs) ? (list<Course>(langs.courses) ?? []).filter((c) => typeof c?.courseId === 'string') : [];
      if (ok(langs) && courses.length) {
        return forkJoin({
          xp: attempt(this.api.get<{ summaries?: XpDay[] }>('/api/languages/xp', { days: 90 })),
          analytics: attempt(this.api.get<Analytics>('/api/languages/analytics')),
          settings: attempt(this.api.get<{ dailyGoalXp?: unknown }>('/api/me/settings')),
        }).pipe(map(({ xp, analytics, settings }): Load => {
          const d: LangData = {
            langs, courses,
            xp: ok(xp) ? list<XpDay>(xp.summaries ?? []) : null,
            analytics: ok(analytics) ? analytics : null,
            goal: ok(settings) ? (typeof settings.dailyGoalXp === 'number' ? settings.dailyGoalXp : null) : undefined,
          };
          return { kind: 'ok', d };
        }));
      }
      // No catalogue: the older single-snapshot summary, else the empty state — or a failure when a request failed.
      return attempt(this.api.get<LegacyLang>('/api/stats/lang')).pipe(map((legacy): Load =>
        ok(legacy) && legacy.totals?.days ? { kind: 'legacy', legacy }
        : langs === null || legacy === null ? { kind: 'failed' }
        : { kind: 'empty' }));
    }));
  }
}
