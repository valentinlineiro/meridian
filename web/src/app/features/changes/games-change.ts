import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { localDateOf } from '../../core/format';
import { safe } from '../../core/guard';
import { VerdictPill } from '../../shared/verdict';
import { GamesChange, gamesChangeView } from './games-change.model';

/** What changed in LinkedIn Games between two instants: shows only meaningful changes instead of listing every game with insufficient data. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-games-change',
  imports: [VerdictPill],
  template: `
    <section id="changesGames" class="mb-lg">
      @if (res.value() === null) {
        <div class="card"><h3 class="m-0">Games</h3><div class="muted t-sm mt-xs">No disponible</div></div>
      } @else if (view(); as v) {
        <h2 class="mt-lg mb-md" id="changesGamesHeading">{{ v.heading }}</h2>
        @if (v.notice) {<div class="empty" id="changesGamesNotice">{{ v.notice }}</div>}
        @else if (signalRows().length) {
          <div class="card cg-ledger">
            @for (r of signalRows(); track r.game) {
              <div class="row cg-row"><app-verdict [verdict]="r.verdict" /> <span class="cg-text">{{ r.text }}</span></div>
            }
          </div>
        } @else {
          <div class="card"><div class="muted t-sm" id="changesGamesSummary">Sin cambios destacables en Games en este periodo.</div></div>
        }
      }
    </section>
  `,
})
export class GamesChangeCard {
  private readonly api = inject(ApiClient);
  readonly since = input<string | null>(null);
  readonly until = input.required<string>();

  protected readonly res = rxResource({
    params: () => ({ since: this.since(), until: this.until() }),
    stream: ({ params }) => this.api.get<{ change: GamesChange }>('/api/me/linkedin-games/changes',
      { ...(params.since ? { since: localDateOf(params.since) } : {}), until: localDateOf(params.until) }).pipe(
      map((b) => b.change), catchError(() => of(null))),
  });
  protected readonly view = computed(() => { const c = this.res.value(); return c ? safe(() => gamesChangeView(c), null) : null; });
  protected readonly signalRows = computed(() => (this.view()?.rows ?? []).filter((r) => r.verdict.state !== 'few-data' && r.verdict.state !== 'no-signal'));
}
