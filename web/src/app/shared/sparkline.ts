import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { fmtDate } from '../core/format';

export interface EloPoint { date: string; elo: number }

const W = 520, H = 90, PAD = 10;

/** Port of legacy sparkline(points): ELO line over time; one point is shown as the first snapshot. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'm-sparkline',
  template: `
    @let ps = points();
    @if (!ps.length) {
      <div class="muted">Sin datos</div>
    } @else if (ps.length === 1) {
      <div class="sp-empty">
        <div class="big-num big-num-tight">{{ ps[0].elo }}</div>
        <div class="muted mt-xs">Primera lectura · {{ firstLabel() }}</div>
        <div class="muted sp-note">La evolución aparecerá con la próxima lectura de otro día.</div>
      </div>
    } @else {
      @let c = chart()!;
      <div class="sp-wrap" role="img" [attr.aria-label]="c.aria">
        <svg class="block" aria-hidden="true" [attr.viewBox]="'0 0 ' + W + ' ' + H" width="100%" height="96">
          <path [attr.d]="c.area" fill="var(--accent-tint)" stroke="none" />
          <path [attr.d]="c.line" fill="none" stroke="var(--info)" stroke-width="1.8" stroke-linejoin="round" />
        </svg>
        <!-- html, not svg text: svg text scaled with the width (6.6px on a phone, 19px on a desktop) -->
        <span class="sp-lbl sp-max" aria-hidden="true">{{ c.max }}</span><span class="sp-lbl sp-min" aria-hidden="true">{{ c.min }}</span>
      </div>
      <div class="muted split" aria-hidden="true"><span>{{ axis(ps[0].date) }}</span><span>{{ axis(ps[ps.length - 1].date) }}</span></div>
    }
  `,
})
export class Sparkline {
  readonly points = input.required<readonly EloPoint[]>();
  protected readonly W = W;
  protected readonly H = H;
  protected readonly PAD = PAD;

  protected readonly axis = (d: string) => fmtDate(d).replace(/ \d{4}$/, ''); // axis: day and month, the year is not needed in a 30-day window

  protected readonly firstLabel = computed(() =>
    new Date(this.points()[0].date + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }));

  protected readonly chart = computed(() => {
    const ps = this.points();
    if (ps.length < 2) return null;
    const xs = ps.map((_, i) => PAD + i / (ps.length - 1) * (W - PAD * 2));
    const elos = ps.map((p) => p.elo);
    const min = Math.min(...elos), max = Math.max(...elos);
    const span = Math.max(5, max - min);
    const y = (v: number) => H - PAD - ((v - min) / span) * (H - PAD * 2);
    const line = ps.map((p, i) => (i ? 'L' : 'M') + xs[i].toFixed(1) + ' ' + y(p.elo).toFixed(1)).join(' ');
    const area = `${line} L${xs[xs.length - 1].toFixed(1)} ${H - PAD} L${xs[0].toFixed(1)} ${H - PAD} Z`;
    const aria = `Evolución de ELO del ${this.axis(ps[0].date)} al ${this.axis(ps[ps.length - 1].date)}: mínimo ${min}, máximo ${max}.`;
    return { line, area, min, max, aria };
  });
}
