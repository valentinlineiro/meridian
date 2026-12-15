import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { agoLabel, isStale } from '../../core/xp-week';
import { ErrorBlock } from '../../shared/error-block';
import { Segmented } from '../../shared/segmented';
import { Sparkline } from '../../shared/sparkline';
import { eloTrend, PERIODS, periodSummary, PeriodKey, sliceWeeks, sumTally } from './periods';
import { Weekly } from './weekly.model';

/** Ajedrez: focused on ELO over time by period, with win rate and game count as quiet context. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-chess-periods',
  imports: [NgTemplateOutlet, Segmented, Sparkline, ErrorBlock],
  template: `
    <section id="chessPeriods" aria-labelledby="chessPeriodsH">
      <h2 id="chessPeriodsH" class="sr-only">ELO en el tiempo</h2>
      @if (weekly.isLoading() && !weekly.hasValue()) {
        <span class="sr-only" role="status">Cargando tu ELO</span>
        <div class="hero-card" aria-hidden="true"><i class="sk sk-t"></i><i class="sk sk-n"></i><i class="sk sk-c"></i></div>
      } @else if (failed()) {
        <app-error-block message="No pudimos cargar tu historial de ajedrez." [loading]="weekly.isLoading()" (retry)="weekly.reload()" />
      } @else if (!all().weeks.length) {
        <p class="muted">Aún no hay partidas con fecha para mostrar tu ELO.</p>
      } @else {
        <app-segmented groupId="chessPeriodSeg" label="Periodo" caption="Periodo" idPrefix="chessPeriod-" event="chess-period" [options]="periods" [value]="period()" (picked)="period.set($any($event))" />
        <div class="hero-card mt-md">
          <div class="split-center">
            <div class="baseline-row">
              <span id="chessPeriodElo" class="hc-big">{{ elo() ?? '—' }}</span>
              <span class="muted t-sm">ELO</span>
              @if (trend().delta !== null) { <span id="chessPeriodDelta" class="fw-7">{{ delta() }}</span> }
            </div>
            @if (age(); as a) {
              <span id="chessAge" class="pill" [class.pill-warn]="a.stale">{{ a.text }}</span>
            }
          </div>
          @if (eloRange(); as r) {
            <p class="muted t-sm mt-xs m-0" id="chessEloRange">Mín {{ r.min }} · Máx {{ r.max }} en {{ periodLabel() }}</p>
          }
          @if (eloPoints().length <= 1) {
            <ng-container *ngTemplateOutlet="recent" />
          } @else {
            <div class="mt-md"><m-sparkline [points]="eloPoints()" /></div>
          }
          @if (games()) {
            <p id="chessSummary" class="muted t-sm mt-md m-0">
              @if (summary().rate !== null) { <b>{{ summaryRate() }} de victorias</b> · }{{ games() }} partidas en {{ weeksLabel() }}.
            </p>
          } @else {
            <p class="muted mt-md m-0">Sin partidas en este periodo. Prueba con uno más largo.</p>
          }
        </div>
      }
    </section>
    <ng-template #recent>
      @if (last5().length) {
        <div id="chessLast5" class="mt-md">
          <span class="muted block mb-xs">Últimas {{ last5().length }} partidas</span>
          <div class="stamp-strip">@for (r of last5(); track $index) {<span [class]="r.cls" [attr.title]="r.label">{{ r.short }}</span>}</div>
        </div>
      }
    </ng-template>
  `,
})
export class ChessPeriods {
  private readonly api = inject(ApiClient);
  protected readonly periods = PERIODS;
  protected readonly period = signal<PeriodKey>('90d');
  protected readonly weekly = rxResource<Weekly | null, unknown>({
    stream: () => this.api.get<Weekly>('/api/stats/weekly').pipe(catchError(() => of(null))),
  });

  private readonly needRecent = computed(() => !this.failed() && this.weekly.hasValue() && this.all().weeks.length > 0 && this.eloPoints().length < 2);
  private readonly recentRes = rxResource<{ rows?: { result?: string | null; outcome?: string | null }[] } | null, boolean | undefined>({
    params: () => this.needRecent() || undefined,
    stream: () => this.api.get<{ rows?: { result?: string | null; outcome?: string | null }[] }>('/api/matches', { limit: 5 }).pipe(catchError(() => of(null))),
  });
  protected readonly last5 = computed(() => (this.recentRes.value()?.rows ?? []).slice(0, 5).map((m) => {
    const r = (m.result || m.outcome || '').toLowerCase();
    return r.includes('win') || r === 'won' ? { cls: 'pill pill-win', label: 'Victoria', short: 'G' }
      : r.includes('los') || r.includes('defeat') ? { cls: 'pill pill-loss', label: 'Derrota', short: 'P' }
      : r.includes('draw') || r.includes('tie') ? { cls: 'pill pill-draw', label: 'Tablas', short: 'E' } : null;
  }).filter((x): x is { cls: string; label: string; short: string } => x !== null).reverse());

  protected readonly failed = computed(() => !this.weekly.isLoading() && (!this.weekly.hasValue() || this.weekly.value() === null));
  protected readonly all = computed(() => this.weekly.value() ?? { weeks: [], undated: { games: 0, w: 0, d: 0, l: 0, u: 0, disconnections: 0 } });
  protected readonly slice = computed(() => sliceWeeks(this.all().weeks, this.period(), new Date()));
  protected readonly trend = computed(() => eloTrend(this.slice().current, this.slice().previous));
  protected readonly elo = computed(() => this.trend().now ?? this.all().weeks.map((w) => w.eloEnd).filter((e) => e != null).at(-1) ?? null);
  protected readonly delta = computed(() => { const d = this.trend().delta ?? 0; return `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}`; });
  protected readonly eloPoints = computed(() => this.slice().current.filter((w) => w.eloEnd != null).map((w) => ({ date: w.week, elo: w.eloEnd as number })));
  protected readonly eloRange = computed(() => {
    const pts = this.eloPoints();
    if (pts.length < 2) return null;
    const vals = pts.map((p) => p.elo);
    return { min: Math.min(...vals), max: Math.max(...vals) };
  });
  protected readonly summary = computed(() => periodSummary(this.slice().current, this.slice().previous));
  protected readonly age = computed(() => { const at = this.weekly.value()?.syncedAt; return at ? { text: 'sincronizado ' + agoLabel(at), stale: isStale(at, Date.now()) } : null; });
  protected readonly summaryRate = computed(() => `${Math.round((this.summary().rate ?? 0) * 100)} %`);
  protected readonly periodLabel = computed(() => this.period() === 'all' ? 'todo tu historial' : (PERIODS.find((p) => p.k === this.period())?.l ?? '').toLowerCase());
  protected readonly games = computed(() => { const t = sumTally(this.slice().current.map((w) => w.total)); return t.w + t.d + t.l; });
  protected readonly weeksLabel = computed(() => { const n = this.slice().current.length; return `${n} ${n === 1 ? 'semana' : 'semanas'}`; });
}
