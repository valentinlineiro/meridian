import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, Injector, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, Observable, of } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { trackEvent } from '../../core/analytics';
import { StatsService } from '../../core/stats.service';
import { ChessPeriods } from './chess-periods';
import { MatchesService } from './services/matches.service';
import { MatchesTable } from './components/matches-table';
import { MatchDetailModal } from './components/match-detail-modal';
import { Openings } from './chess.model';

const orNull = <T>(o: Observable<T>) => o.pipe(catchError(() => of(null)));

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-chess',
  imports: [ChessPeriods, RouterLink, MatchesTable, MatchDetailModal],
  providers: [MatchesService],
  templateUrl: './chess.html',
})
export class Chess {
  private readonly api = inject(ApiClient);
  private readonly stats = inject(StatsService);
  private readonly router = inject(Router);
  protected readonly track = trackEvent;

  /** The `:view` route param: `partidas` is the games list; absent is the periods view. */
  readonly view = input<string>();
  /** The `?s=` query param (bound by the router): legacy `?s=partidas` links redirect to `/chess/partidas`. */
  readonly s = input<string>();
  protected readonly isGames = computed(() => this.view() === 'partidas');

  // Openings are only needed for the filter dropdown on /chess/partidas.
  private readonly openingsRes = rxResource<Openings | null, boolean | undefined>({
    params: () => this.isGames() || undefined,
    stream: () => orNull(this.api.get<Openings>('/api/stats/openings')),
  });
  protected readonly openings = computed(() => this.openingsRes.hasValue() ? this.openingsRes.value() ?? null : null);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stats.chessUpdated.set(''));
    const injector = inject(Injector);
    effect(() => {
      if (this.s() === 'partidas' && !this.isGames()) {
        afterNextRender(() => void this.router.navigate(['/chess', 'partidas'], { replaceUrl: true }), { injector });
      }
    });
  }
}
