import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideRouter, UrlSegment, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { StatsService } from '../../core/stats.service';
import { Chess } from './chess';
import { chessMatcher, routes } from '../../app.routes';

// Ports of tests/chessDashboard, chessDashboardThreats, chessDashboardEngine (chess tab), frontendErrorIsNotZero and
// frontendEmptyAndErrorStates (chess cases), frontendNetwork (chess), frontendWinRateCi, frontendDeltas (colour/form),
// uxPhase2/uxPhase4 (chess cases). An unanswered or failed request is "No disponible" / "—", never 0 or an empty state.
export const FAIL = Symbol('500');
export const MISSING = Symbol('404'); // the route does not exist (an older deploy): the only failure of the bundle that still falls back to each stat's own route
export type Api = Record<string, unknown>;
export const group = (o: object) => ({ key: 'white', games: 10, wins: 5, losses: 4, draws: 1, unknown: 0, decided: 10, winRate: 0.5, scoreRate: 0.55, winRateCi: { lower: 0.2, upper: 0.8 }, ...o });
const tally = (faced: number, neutralized: number, missed: number, unpunished: number) => ({ faced, neutralized, missed, unpunished, rate: faced ? neutralized / faced : null });
export const THREATS = {
  analysed: 326, pending: 12, invalid: 2, unknownVersion: 1, gamesWithMissed: 104,
  totals: tally(499, 283, 104, 112),
  byPhase: { opening: tally(74, 53, 13, 8), middlegame: tally(268, 132, 64, 72), endgame: tally(157, 98, 27, 32) },
  recent: { games: 100, ...tally(150, 90, 30, 30) },
  rest: { games: 226, ...tally(349, 193, 74, 82) },
};
const summary = { games: 100, wins: 50, losses: 20, draws: 30, winRate: 0.5, scoreRate: 0.65, currentElo: 1000, firstElo: 900, currentStreak: 3, currentStreakKind: 'loss', longestWin: 5, longestLoss: 2 };
const BUNDLE_ROUTES = { summary: 'summary', results: 'results', color: 'color', opponents: 'opponents', opponentElo: 'opponent-elo', timeline: 'timeline', recent: 'recent' };

export const chessApi = (over: Api = {}): Api => {
  const api: Api = {
    '/api/stats/summary': summary,
    '/api/stats/results': { endConditions: {
      checkmate: { loss: 4, draw: 0 }, disconnection: { loss: 2, draw: 0 }, resignation: { loss: 3, draw: 0 },
      stalemate: { loss: 0, draw: 1 }, repetition: { loss: 0, draw: 2 }, insufficient_material: { loss: 0, draw: 1 }, fifty_moves: { loss: 0, draw: 1 },
    } },
    '/api/stats/color': { groups: [group({ key: 'white', winRate: 0.7 }), group({ key: 'black', winRate: 0.45 })], difference: { diff: 0.25, lower: 0.038, upper: 0.433 } },
    '/api/stats/opponents': {
      macro: [{ key: 'bot', games: 60, winRate: 0.6 }, { key: 'pvp', games: 40, winRate: 0.4 }],
      segments: [group({ key: 'neural', games: 30 }), group({ key: 'pvp', games: 7 })],
    },
    '/api/stats/opponent-elo': { count: 40, buckets: { '<800': 4, '800-1000': 20 }, min: 700, max: 1500, average: 1000, note: '40 / 100 matches have known opponent ELO' },
    '/api/stats/timeline': { snapshots: [{ createdAt: '2026-10-01T10:00:00Z', elo: 900 }, { createdAt: '2026-10-08T10:00:00Z', elo: 1000 }] },
    '/api/stats/openings': { white: [group({ key: 'ruy_lopez', name: 'Española (Ruy López)' })], black: [group({ key: 'sicilian', name: 'Siciliana' })], unclassified: 0, population: { hydrated: 5, totalMatches: 100 } },
    '/api/stats/mates': { given: [{ type: 'back_rank', label: 'Mate del pasillo', games: 3 }], received: [{ type: 'smothered', label: 'Mate ahogado', games: 1 }], unclassified: 2 },
    '/api/stats/phases': { phases: [group({ key: 'endgame', label: 'Final' })], medianPlies: 42, population: { hydrated: 10, totalMatches: 100 } },
    '/api/stats/threats': THREATS,
    '/api/stats/recent': { limit: 50, games: 50, wins: 25, losses: 20, draws: 5, winRate: 0.5, winRateCi: { lower: 0.36, upper: 0.64 }, scoreRate: 0.55, delta: { diff: 0.025, lower: -0.23, upper: 0.254 },
      before: { games: 50, wins: 25, losses: 25, draws: 0, winRate: 0.5, winRateCi: { lower: 0.4, upper: 0.7 }, scoreRate: 0.5 } },
    '/api/stats/weekly': { weeks: [], undated: { games: 0, w: 0, d: 0, l: 0, u: 0, disconnections: 0 } },
    '/api/stats/profile': { analysed: 0, pending: 3, all: null, blocks: [], review: { worst: [], best: [] } },
    '/api/trajectory': { evaluations: [{ id: 'CHESS_COLOR_ASYMMETRY_LONGITUDINAL', status: 'not_emitted', criteria: { minDiffPp: 15 }, metrics: {} }] },
    '/api/matches': { rows: [], total: 0 },
    ...over,
  };
  if (!('/api/stats/bundle' in over)) api['/api/stats/bundle'] = Object.fromEntries(Object.entries(BUNDLE_ROUTES).map(([k, r]) => [k, api[`/api/stats/${r}`]]));
  return api;
};

@Component({ template: '' })
class Elsewhere {}

export const setupChess = async () => {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideRouter([{ matcher: chessMatcher, component: Chess }, routes.find((r) => r.path === 'profile')!, { path: ':other', component: Elsewhere }], withComponentInputBinding()), provideHttpClient(), provideHttpClientTesting()],
  });
  const http = TestBed.inject(HttpTestingController);
  const harness = await RouterTestingHarness.create();
  const pending = (): TestRequest[] => http.match(() => true).filter((r) => !r.cancelled);
  const flush = (r: TestRequest, body: unknown) => body === FAIL ? r.flush({ ok: false }, { status: 500, statusText: 'Internal Server Error' }) : body === MISSING ? r.flush({ ok: false }, { status: 404, statusText: 'Not Found' }) : r.flush(body as object);
  // Answers every request the page makes, in rounds (the fallback routes are asked after the bundle), then renders.
  const answer = async (api: Api) => {
    for (let round = 0, quiet = 0; round < 12; round++) {
      const reqs = pending();
      // a child asks only once the parent has rendered its data (the colour persistence): wait one more pass
      if (!reqs.length) { if (++quiet > 2) break; TestBed.tick(); await new Promise((r) => setTimeout(r)); TestBed.tick(); continue; }
      quiet = 0;
      for (const r of reqs) {
        if (r.cancelled) continue; // a failure earlier in the round can cancel its siblings
        if (!(r.request.url in api)) throw new Error('unexpected request ' + r.request.urlWithParams);
        flush(r, api[r.request.url]);
      }
      TestBed.tick();
      await new Promise((r) => setTimeout(r));
    }
    await harness.fixture.whenStable();
    return harness.routeNativeElement as HTMLElement;
  };
  const open = async (api: Api = chessApi(), url = '/chess') => { await harness.navigateByUrl(url); return answer(api); };
  const el = () => harness.routeNativeElement as HTMLElement;
  // Renders what has arrived without waiting for open requests (whenStable() would).
  const tick = async () => { TestBed.tick(); await new Promise((r) => setTimeout(r)); TestBed.tick(); };
  const text = (id: string) => el().querySelector('#' + id)!.textContent!.trim();
  return { http, harness, pending, flush, answer, open, el, text, tick };
};

describe('Chess', () => {
  let t: Awaited<ReturnType<typeof setupChess>>;
  beforeEach(async () => { t = await setupChess(); });

  describe('game viewer', () => {
    it('shouldOpenTheGameOfAClickedRowInTheViewer', async () => {
      await t.open(chessApi({ '/api/matches': { rows: [{ match_id: 'm1', ply_count: 2, opponent_name: 'Bot 8', result: 'win' }], total: 1 } }), '/chess/partidas');
      t.el().querySelector<HTMLElement>('#mb tr.gamerow')!.click();
      await t.tick();
      const asked = t.pending().filter((x) => x.request.url === '/api/me/matches/m1/game');
      expect(asked).toHaveLength(1); // one viewer, one request
      asked[0].flush({ ok: true, userColor: 'white', opponent: 'Bot 8', startFen: '8/8/8/8/8/8/8/8 w - - 0 1', plies: [] });
      await t.tick();
      t.http.verify();
      expect(t.text('gTitle')).toBe('vs Bot 8 · blancas');
      expect(document.querySelectorAll('[role=dialog]')).toHaveLength(1);
      expect(document.querySelectorAll('#gameModal')).toHaveLength(1);
    });
  });

  describe('/profile route', () => {
    it('shouldKeepTheGlobalHeaderCleanOnProfile', async () => {
      const stats = TestBed.inject(StatsService);
      await t.harness.navigateByUrl('/profile');
      await t.answer(chessApi({ '/api/stats/weekly': { syncedAt: new Date(Date.now() - 3 * 864e5).toISOString(), weeks: [], undated: { games: 0, w: 0, d: 0, l: 0, u: 0, disconnections: 0 } } }));
      expect(stats.chessUpdated()).toBe('');
      await t.harness.navigateByUrl('/elsewhere');
      expect(stats.chessUpdated()).toBe('');
    });
  });

  describe('page index', () => {
    it('shouldLandOnTheGamesListWhenAnOldPartidasLinkIsOpened', async () => {
      await t.open();
      Element.prototype.scrollIntoView = function () {};
      await t.harness.navigateByUrl('/chess?s=partidas');
      await t.tick();
      await t.tick();
      expect(t.el().querySelector('#allMatchesCard')).not.toBeNull();
    });

  });
});

describe('Ajedrez: the games list lives in /chess/partidas', () => {
  const seg = (...p: string[]) => p.map((path) => new UrlSegment(path, {}));
  it('shouldMatchChessAndChessPartidasOnlyWhenTheUrlIsOneOfThem', () => {
    expect(chessMatcher(seg('chess'), null as never, null as never)).not.toBeNull();
    expect(chessMatcher(seg('chess', 'partidas'), null as never, null as never)!.posParams!['view']!.path).toBe('partidas');
    expect(chessMatcher(seg('chess', 'otra'), null as never, null as never)).toBeNull();
    expect(chessMatcher(seg('chess', 'partidas', 'x'), null as never, null as never)).toBeNull();
    expect(chessMatcher(seg('games'), null as never, null as never)).toBeNull();
  });

  describe('without the legacy blocks (what production ships)', () => {
    let t: Awaited<ReturnType<typeof setupChess>>;
    beforeEach(async () => { t = await setupChess(); });
    const asked = () => t.pending().map((r) => r.request.url);

    it('shouldAskOnlyForTheWeeklyWhenOnChess', async () => {
      await t.harness.navigateByUrl('/chess');
      expect(asked().sort()).toEqual(['/api/stats/weekly']);
    });

    it('shouldAskForTheOpeningsButNotTheOldBundleWhenOnChessPartidas', async () => {
      await t.harness.navigateByUrl('/chess/partidas');
      const urls = asked();
      expect(urls).toContain('/api/stats/openings');
      expect(urls).toContain('/api/matches'); // the list is on screen here
      for (const gone of ['/api/stats/bundle', '/api/stats/summary', '/api/stats/timeline', '/api/stats/recent', '/api/stats/phases', '/api/stats/weekly'])
        expect(urls, gone).not.toContain(gone);
    });

    it('shouldNotRenderTheLegacyBlockWhenItIsOff', async () => {
      await t.open(chessApi());
      expect(t.el().querySelector('#chessLegacy')).toBeNull();
    });
  });

  describe('views', () => {
    let t: Awaited<ReturnType<typeof setupChess>>;
    beforeEach(async () => { t = await setupChess(); });

    it('shouldShowThePeriodsAndALinkToThePartidasWhenOnChess', async () => {
      await t.open(chessApi());
      const el = t.el();
      expect(el.querySelector('#chessPeriods')).not.toBeNull();
      expect(el.querySelector('#allMatchesCard')).toBeNull();
      expect(el.querySelector('#chessGamesLink')!.getAttribute('href')).toBe('/chess/partidas');
    });

    it('shouldTagThePeriodButtonsAndTheGamesLinkForUsageCounts', async () => {
      await t.open(chessApi({ '/api/stats/weekly': { weeks: [{ week: '2026-11-16', games: 10, total: { w: 5, d: 0, l: 5, u: 0, disconnections: 0 }, byColor: {}, byFamily: {}, byPhase: {}, eloEnd: 900 }], undated: { games: 0, w: 0, d: 0, l: 0, u: 0, disconnections: 0 } } }));
      const el = t.el();
      expect(el.querySelectorAll('#chessPeriods button[data-umami-event="chess-period"]')).toHaveLength(4);
      expect(el.querySelector('#chessGamesLink')!.getAttribute('data-umami-event')).toBe('chess-games-open');
    });

    it('shouldShowTheGamesListWithABackLinkWhenOnChessPartidas', async () => {
      await t.open(chessApi(), '/chess/partidas');
      const el = t.el();
      expect(el.querySelector('#allMatchesCard')).not.toBeNull();
      expect(el.querySelector('#chessPeriods')).toBeNull();
      expect(el.querySelector('#chessGamesBack')!.getAttribute('href')).toBe('/chess');
    });
  });
});
