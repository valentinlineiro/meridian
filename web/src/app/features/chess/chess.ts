import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, Injector, input, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, Observable, of } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { StatsService } from '../../core/stats.service';
import { Section } from '../../shared/section';
import { ChessPeriods } from './chess-periods';
import { MatchesService } from './services/matches.service';
import { MatchesTable } from './components/matches-table';
import { MatchDetailModal } from './components/match-detail-modal';
import { ReviewSuggestion } from './components/review-suggestion';
import { EngineProfile, Profile, PROFILE_CUT_KEY } from './components/engine-profile';
import { Openings } from './chess.model';

const orNull = <T>(o: Observable<T>) => o.pipe(catchError(() => of(null)));
// The experiment cut lives in this browser only; storage may be blocked (then it lasts as long as the view).
const readCut = () => { try { return localStorage.getItem(PROFILE_CUT_KEY) || ''; } catch { return ''; } };
const saveCut = (v: string) => { try { if (v) localStorage.setItem(PROFILE_CUT_KEY, v); else localStorage.removeItem(PROFILE_CUT_KEY); } catch { /* storage blocked */ } };

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-chess',
  imports: [ChessPeriods, RouterLink, Section, MatchesTable, MatchDetailModal, ReviewSuggestion, EngineProfile],
  providers: [MatchesService],
  templateUrl: './chess.html',
})
export class Chess {
  private readonly api = inject(ApiClient);
  private readonly stats = inject(StatsService);
  private readonly router = inject(Router);

  /** The `:view` route param: `partidas` is the games list (a mode of this page, like a game's report in Games); absent is the periods view. */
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

  // Engine profile: asked only when needed (partidas, /profile, or once the collapsed disclosure is opened).
  protected readonly cut = signal(readCut());
  private readonly profileRoute = !!inject(ActivatedRoute).snapshot.data['engineSection'];
  private readonly profileOpened = signal(this.profileRoute);
  private readonly wantProfile = computed(() => this.isGames() || this.profileOpened());
  private readonly profileRes = rxResource<Profile | null, string | undefined>({
    params: () => this.wantProfile() ? this.cut() : undefined,
    stream: ({ params: since }) => orNull(this.api.get<Profile>('/api/stats/profile', since ? { since } : undefined)),
  });
  /** undefined = loading, null = failed. */
  protected readonly profile = computed(() => this.profileRes.isLoading() || !this.profileRes.hasValue() ? undefined : this.profileRes.value());
  protected readonly profileLoading = computed(() => this.profileRes.isLoading());

  protected onProfileToggle(open: boolean): void { if (open) this.profileOpened.set(true); }
  protected retryProfile(): void { this.profileRes.reload(); }
  protected setCut(v: string): void {
    saveCut(v);
    this.profileOpened.set(true);
    this.cut.set(v);
  }

  private readonly engineDetails = viewChild<Section>('engineDetails');

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stats.chessUpdated.set(''));
    const injector = inject(Injector);
    effect(() => {
      if (this.s() === 'partidas' && !this.isGames()) {
        afterNextRender(() => void this.router.navigate(['/chess', 'partidas'], { replaceUrl: true }), { injector });
      }
    });
    // /profile (legacy showTab('profile')): open the engine section and scroll to it once its data arrives.
    if (this.profileRoute) {
      const once = effect(() => {
        if (this.profile() === undefined) return;
        once.destroy();
        afterNextRender(() => this.engineDetails()?.reveal(), { injector });
      });
    }
  }
}
