import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideRouter, UrlSegment, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { StatsService } from '../../core/stats.service';
import { Chess } from './chess';
import { MatchesService } from './services/matches.service';
import { EngineProfile, Profile } from './components/engine-profile';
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

  describe('review suggestion', () => {
    it('shouldSayTheCoverageIsUnavailableNotZeroWhenTheProfileFails', async () => {
      Element.prototype.scrollIntoView = () => {};
      await t.open(chessApi({ '/api/stats/profile': FAIL }), '/chess/partidas');
      expect(t.text('chessPatternSuggested')).toContain('No pudimos cargar la partida sugerida.');
      await t.open(chessApi({ '/api/stats/profile': FAIL }), '/profile');
      expect(t.text('profileKpis')).toContain('No pudimos cargar el análisis del motor.');
    });

    it('shouldOfferTheSuggestedGameAndOpenItSafely', async () => {
      const worst = [{ matchId: 'game_malicious"onclick=alert(1)', opponent: 'Stockfish 8', serious: 4, acpl: 250 }];
      await t.open(chessApi({ '/api/stats/profile': { ...PROFILE, review: { worst, best: [] } } }), '/chess/partidas');
      expect(t.text('chessPatternSuggested')).toContain('Partida sugerida para revisión (mayor pérdida media por jugada)');
      const btn = t.el().querySelector<HTMLButtonElement>('#chessPatternSuggested button')!;
      expect(btn.textContent).toBe('Revisar vs Stockfish 8 (4 errores graves)');
      btn.click();
      await t.tick();
      expect(t.pending().some((r) => r.request.url === '/api/me/matches/' + encodeURIComponent(worst[0].matchId) + '/game')).toBe(true);
    });
  });

  describe('review actions', () => {
    const rows = { rows: [{ match_id: 'new1', ply_count: 40, opponent_name: 'Bot 8', result: 'win' }, { match_id: 'old', ply_count: 30, result: 'loss' }], total: 2 };

    it('shouldOfferTheNewestGameWithMovesNextToTheSuggestedOne', async () => {
      await t.open(chessApi({ '/api/matches': rows }), '/chess/partidas');
      const btn = [...t.el().querySelectorAll<HTMLButtonElement>('#chessPatternSuggested button')].find((b) => b.textContent === 'Última partida')!;
      btn.click();
      await t.tick();
      expect(t.pending().some((r) => r.request.url === '/api/me/matches/new1/game')).toBe(true);
    });

    it('shouldNotOfferTheNewestGameWhenItHasNoStoredMoves', async () => {
      await t.open(chessApi({ '/api/matches': { rows: [{ match_id: 'm1', opponent_name: 'Bot 8' }], total: 1 } }), '/chess/partidas');
      expect(t.text('chessPatternSuggested')).not.toContain('Última partida');
    });
  });

  describe('engine profile', () => {
    beforeEach(() => { Element.prototype.scrollIntoView = () => {}; });
    it('shouldAskForTheProfileWithTheSavedCutAndKeepProfileCutAcrossReloadWithSameStorageKey', async () => {
      localStorage.setItem('profile_since', 'cut');
      await t.harness.navigateByUrl('/profile');
      expect(t.pending().find((r) => r.request.url === '/api/stats/profile')!.request.urlWithParams).toBe('/api/stats/profile?since=cut');
    });

    it('shouldRememberTheCutAndAskAgainWhenAppliedOrCleared', async () => {
      await t.open(chessApi({ '/api/stats/profile': PROFILE }), '/profile');
      const input = t.el().querySelector<HTMLInputElement>('#profileSinceInput')!;
      input.value = '  bot|1793359067|5j8ad1m8 ';
      t.el().querySelector<HTMLButtonElement>('#profileSinceApply')!.click();
      await t.tick();
      expect(localStorage.getItem('profile_since')).toBe('bot|1793359067|5j8ad1m8');
      const r = t.pending().find((x) => x.request.url === '/api/stats/profile')!;
      expect(r.request.urlWithParams).toBe('/api/stats/profile?since=' + encodeURIComponent('bot|1793359067|5j8ad1m8'));
      r.flush(PROFILE);
      await t.tick();
      t.el().querySelector<HTMLButtonElement>('#profileSinceClear')!.click();
      await t.tick();
      expect(localStorage.getItem('profile_since')).toBeNull();
      expect(t.pending().find((x) => x.request.url === '/api/stats/profile')!.request.urlWithParams).toBe('/api/stats/profile');
    });

    it('shouldSendOneRequestPerCutAndNeverPaintAnOlderOneThatArrivesLate', async () => {
      await t.open(chessApi({ '/api/stats/profile': PROFILE }), '/profile');
      const input = t.el().querySelector<HTMLInputElement>('#profileSinceInput')!;
      const apply = t.el().querySelector<HTMLButtonElement>('#profileSinceApply')!;
      input.value = 'a';
      apply.click();
      await t.tick();
      const first = t.http.match((r) => r.url === '/api/stats/profile');
      expect(first.map((r) => r.request.urlWithParams)).toEqual(['/api/stats/profile?since=a']);
      input.value = 'b';
      apply.click();
      await t.tick();
      expect(first[0].cancelled).toBe(true); // the older cut's request is dropped, so it can never paint
      const second = t.http.match((r) => r.url === '/api/stats/profile');
      expect(second.map((r) => r.request.urlWithParams)).toEqual(['/api/stats/profile?since=b']);
      second[0].flush({ ...PROFILE, since: { matchId: 'b', playedAt: 5 }, before: sec({ games: 60 }), after: sec({ games: 70 }) });
      await t.tick();
      t.http.verify();
      expect(t.text('profileCut')).toContain('Partidas6070');
      expect(t.el().querySelector<HTMLInputElement>('#profileSinceInput')!.value).toBe('b');
    });

    it('shouldSurviveLocalStorageBeingUnavailable', async () => {
      const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
      const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
      try {
        await t.open(chessApi({ '/api/stats/profile': PROFILE }), '/profile');
        expect(t.text('profileKpis')).toContain('Errores graves');
        t.el().querySelector<HTMLInputElement>('#profileSinceInput')!.value = 'x';
        t.el().querySelector<HTMLButtonElement>('#profileSinceApply')!.click();
        await t.tick();
        expect(t.pending().find((r) => r.request.url === '/api/stats/profile')!.request.urlWithParams).toBe('/api/stats/profile?since=x');
      } finally { get.mockRestore(); set.mockRestore(); }
    });
  });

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

  // Legacy showTab('profile') (src/dashboard.client.js:71–135): /profile is the chess view with the engine section open and scrolled to.
  describe('/profile route', () => {
    let scrolled: string[];
    beforeEach(() => { scrolled = []; Element.prototype.scrollIntoView = function (this: Element) { scrolled.push(this.id); }; });

    it('shouldOpenTheChessViewWithTheEngineSectionOpenAndScrolledToWhenTheRouteIsProfile', async () => {
      await t.harness.navigateByUrl('/profile');
      const asked = t.http.match((r) => r.url === '/api/stats/profile');
      expect(asked).toHaveLength(1); // asked once, like /chess
      asked[0].flush(PROFILE);
      await t.tick();
      await t.answer(chessApi());
      t.http.verify();
      expect(t.el().querySelector('#chessTab')).not.toBeNull();
      expect(t.el().querySelector('#profileTab')).toBeNull(); // one panel only
      expect(t.el().querySelector<HTMLDetailsElement>('#chessEngineProfileDetails')!.open).toBe(true);
      expect(scrolled).toEqual(['chessEngineProfileDetails']);
    });

    it('shouldNotScrollToTheEngineSectionWhenTheRouteIsChess', async () => {
      await t.open();
      expect(scrolled).toEqual([]);
    });

    it('shouldKeepTheGlobalHeaderCleanOnProfile', async () => {
      const stats = TestBed.inject(StatsService);
      await t.harness.navigateByUrl('/profile');
      await t.answer(chessApi({ '/api/stats/weekly': { syncedAt: new Date(Date.now() - 3 * 864e5).toISOString(), weeks: [], undated: { games: 0, w: 0, d: 0, l: 0, u: 0, disconnections: 0 } } }));
      expect(stats.chessUpdated()).toBe('');
      await t.harness.navigateByUrl('/elsewhere');
      expect(stats.chessUpdated()).toBe('');
    });

    it('shouldAskForTheProfileWithTheSavedCutWhenOpenedDirectlyOnProfile', async () => {
      localStorage.setItem('profile_since', 'cut');
      await t.harness.navigateByUrl('/profile');
      expect(t.pending().find((r) => r.request.url === '/api/stats/profile')!.request.urlWithParams).toBe('/api/stats/profile?since=cut');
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

// Port of paintProfile (src/dashboard.client.js:1680–1770) and tests/chessDashboardEngine "profile tab".
const sec = (o: object = {}) => ({
  games: 100, moves: 4000, serious: 388, ratePer100: 9.7, acpl: 102.5,
  byPhase: { opening: { moves: 1000, serious: 85, ratePer100: 8.5 }, middlegame: { moves: 2400, serious: 271, ratePer100: 11.3 }, endgame: { moves: 600, serious: 26, ratePer100: 4.3 } },
  byColor: { white: { games: 50, moves: 2000, serious: 184, ratePer100: 9.2 }, black: { games: 50, moves: 2000, serious: 204, ratePer100: 10.2 } },
  decisive: { lossGames: 40, withDecisive: 30, medianMove: 10, byPhase: { opening: 15, middlegame: 14, endgame: 1 },
    competitive: { lossGames: 30, withDecisive: 24, medianMove: 12, byPhase: { opening: 12, middlegame: 11, endgame: 1 } },
    disconnection: { lossGames: 10, withDecisive: 6, byPhase: { opening: 3, middlegame: 3, endgame: 0 } } },
  conversion: { advantage: { games: 80, win: 62, draw: 6, loss: 12 }, disadvantage: { games: 20, win: 10, draw: 2, loss: 8 }, thrown: 12 },
  ...o,
});
const row = (id: string, acpl: number, o: object = {}) => ({ matchId: id, result: 'loss', opponent: 'Stockfish Bot', playedAt: 1790000000, color: 'white', moves: 30, serious: 6, acpl, decisivePly: 12, ...o });
const PROFILE = {
  analysed: 100, pending: 3, invalid: 1, unknownVersion: 2, bots: { games: 98, total: 100, share: 0.98 }, since: null,
  all: sec(), before: null, after: null,
  blocks: [{ games: 50, moves: 2000, serious: 200, ratePer100: 10, acpl: 100, partial: false }, { games: 50, moves: 2000, serious: 188, ratePer100: 9.4, acpl: 90, partial: true }],
  review: { worst: [row('bot|111|aaaaaaaa', 395)], best: [row('bot|222|bbbbbbbb', 5)] },
};
const EMPTY = { ...PROFILE, analysed: 0, pending: 1648, all: sec({ games: 0, moves: 0, serious: 0, ratePer100: null, acpl: null }), blocks: [], review: { worst: [], best: [] } };

describe('EngineProfile', () => {
  let el: HTMLElement;
  let fixture: ReturnType<typeof TestBed.createComponent<EngineProfile>>;
  const render = async (profile: unknown, cut = '') => {
    fixture.componentRef.setInput('profile', profile as Profile);
    fixture.componentRef.setInput('cut', cut);
    TestBed.tick();
    // the matches list the panel opens games into asks for its first page: answer it, or whenStable() waits on it
    for (const r of TestBed.inject(HttpTestingController).match(() => true)) r.flush({ rows: [], total: 0 });
    await fixture.whenStable();
    return el;
  };
  const text = (id: string) => el.querySelector('#' + id)!.textContent!.trim();

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [MatchesService, provideHttpClient(), provideHttpClientTesting()] });
    fixture = TestBed.createComponent(EngineProfile);
    el = fixture.nativeElement;
  });

  it('shouldSayTheReviewListIsOrderedByAverageLossPerMoveNotBySeriousErrors', async () => { // tests/uxPhase4.test.ts
    await render(PROFILE);
    expect(text('profileReviewCard')).toContain('ordenadas por pérdida media por jugada');
    expect(text('profileReviewCard')).toContain('información adicional, no como criterio de orden');
  });

  it('shouldHeadlineFourPlainLanguageFiguresWithTheirDenominators', async () => {
    await render(PROFILE);
    expect([...el.querySelectorAll('#profileKpis m-kpi')].map((k) => [k.querySelector('b')!.textContent, k.querySelector('small')!.textContent])).toEqual([
      ['9,7', 'por 100 jugadas · 388 de 4000'],
      ['1,0', 'peones por jugada'],
      ['80 %', '24 de 30 derrotas sin desconexión · 10 por desconexión aparte'],
      ['78 %', '62 de 80 · 12 perdidas'],
    ]);
  });

  it('shouldNameTheWorstPhaseInAFixedRuleSentence', async () => {
    await render(PROFILE);
    expect(text('profileVerdict')).toBe('Mayor tasa observada de errores graves: medio juego (11,3 por 100 jugadas; final: 4,3). Hay un momento decisivo en 80 % de tus derrotas sin desconexión (24 de 30), con mediana en tu jugada 12.');
  });

  it('shouldDrawPhaseAndColourBarsWithRateAndCount', async () => {
    await render(PROFILE);
    const bars = (id: string) => [...el.querySelectorAll(`#${id} .prof-bar`)].map((b) => [...b.children].map((c) => c.textContent));
    expect(bars('profilePhases')[1]).toEqual(['Medio juego', '', '11,3', '271 de 2400']);
    expect(el.querySelector<HTMLElement>('#profilePhases .prof-bar:nth-child(2) i')!.style.width).toBe('100%');
    expect(bars('profileColors').map((b) => b[3])).toEqual(['184 de 2000', '204 de 2000']);
  });

  it('shouldDrawTheTrendByBlocksAndMarkThePartialOne', async () => {
    await render(PROFILE);
    const cols = [...el.querySelectorAll<HTMLElement>('#profileTrend .prof-cols i')];
    expect(cols.map((c) => c.title)).toEqual(['Partidas 1–50: 10,0 por 100 jugadas (200 de 2000 jugadas)', 'Partidas 51–100: 9,4 por 100 jugadas (188 de 2000 jugadas) · bloque incompleto']);
    expect(cols.map((c) => c.className)).toEqual(['', 'partial']);
    expect(text('profileTrend')).toContain('Primeras partidas · 10,0');
    expect(text('profileTrend')).toContain('Últimas · 9,4 (incompleto)');
  });

  it('shouldExplainWhenThereAreNotEnoughBlocksForATrend', async () => {
    await render({ ...PROFILE, blocks: [PROFILE.blocks[0]] });
    expect(text('profileTrend')).toContain('al menos dos bloques');
  });

  it('shouldRenderDecisiveMomentsSharesByPhase', async () => {
    await render(PROFILE);
    const d = text('profileDecisive');
    expect(d).toContain('24 de 30 derrotas sin desconexión tienen un momento decisivo, a la mitad de los casos antes de tu jugada 12.');
    expect([...el.querySelectorAll('#profileDecisive .prof-bar b')].map((b) => b.textContent)).toEqual(['50 %', '46 %', '4 %']);
    expect(d).toContain('Aparte: 10 derrotas por desconexión (6 con un momento decisivo registrado)');
  });

  it('shouldNotRenderZeroOfZeroWhenEveryLossWasADisconnection', async () => {
    const all = sec({ decisive: { lossGames: 10, withDecisive: 6, medianMove: 5, byPhase: { opening: 6, middlegame: 0, endgame: 0 },
      competitive: { lossGames: 0, withDecisive: 0, medianMove: null, byPhase: { opening: 0, middlegame: 0, endgame: 0 } },
      disconnection: { lossGames: 10, withDecisive: 6, byPhase: { opening: 6, middlegame: 0, endgame: 0 } } } });
    await render({ ...PROFILE, all });
    expect(text('profileDecisive')).not.toContain('0 de 0');
    expect(text('profileDecisive')).toContain('Ninguna derrota fue una partida competitiva');
    expect(text('profileDecisive')).toContain('Aparte: 10 derrotas por desconexión');
    expect(text('profileKpis')).not.toContain('0 de 0');
    expect(text('profileVerdict')).not.toContain('0 de 0');
  });

  it('shouldRenderConversionWithDrawsApartAndNoUnexplainedThreshold', async () => {
    await render(PROFILE);
    const c = text('profileConversion');
    expect(c).toContain('Con ventaja de más de 3 peones');
    expect(c).toContain('Ganadas 78 % (62)');
    expect(c).toContain('Tablas 6');
    expect(c).toContain('Con desventaja de más de 3 peones');
  });

  it('shouldShowFiveGamesPerReviewListAndKeepTheRestOneTapAway', async () => {
    const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ ...row(`g${i}`, 500 - i), opponent: `Rival ${i}` }));
    await render({ ...PROFILE, review: { worst: mk(20), best: mk(20) } });
    for (const id of ['profileWorst', 'profileBest']) {
      expect(el.querySelectorAll(`#${id} > .prof-game`)).toHaveLength(5);
      expect(el.querySelectorAll(`#${id} details.more-rows .prof-game`)).toHaveLength(15);
      expect(el.querySelector(`#${id} details.more-rows summary`)!.textContent).toBe('Ver 15 partidas más');
    }
    await render({ ...PROFILE, review: { worst: mk(4), best: [] } });
    expect(el.querySelector('#profileWorst .more-rows')).toBeNull();
  });

  it('shouldIdentifyReviewGamesByOpponentDateAndWhatWentWrongAndOpenThem', async () => {
    await render(PROFILE);
    const a = el.querySelector<HTMLAnchorElement>('#profileWorst .prof-game')!;
    expect(a.querySelector('b')!.textContent).toBe('Stockfish Bot');
    expect(a.querySelector('.pill')!.className).toBe('pill pill-loss');
    expect(a.textContent).toContain('Se torció en tu jugada 6. 6 errores graves en 30 jugadas · pérdida media de evaluación: 4,0 peones por jugada');
    expect(a.textContent).toContain(new Date(1790000000 * 1000).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · blancas');
    a.click();
    expect(TestBed.inject(MatchesService).openId()).toBe('bot|111|aaaaaaaa');
  });

  it('shouldNameNamelessOpponentsBots', async () => {
    await render({ ...PROFILE, review: { worst: [row('m1', 40, { opponent: null, decisivePly: null })], best: [] } });
    expect(el.querySelector('#profileWorst .prof-game b')!.textContent).toBe('Bot');
  });

  it('shouldCompareBeforeAndAfterTheCutAndWarnWhenTheSampleIsSmall', async () => {
    await render({ ...PROFILE, since: { matchId: 'cut', playedAt: 5 }, before: sec({ games: 60, ratePer100: 10 }), after: sec({ games: 23, ratePer100: 6.25 }) }, 'cut');
    const cells = [...el.querySelectorAll('#profileCut .prof-cmp > *')].map((c) => c.textContent);
    expect(cells.slice(4, 12)).toEqual(['Partidas', '60', '23', '', 'Errores graves por 100 jugadas', '10.0', '6.3', '−3.8']);
    expect(el.querySelector('#profileCut .pill-win')!.textContent).toBe('−3.8');
    expect(text('profileCut')).toContain('Solo 23 partidas después del corte');
    expect(text('profileSinceNote')).toBe('');
  });

  it('shouldNotWarnOnceThereAreFiftyGamesAfterTheCut', async () => {
    await render({ ...PROFILE, since: { matchId: 'cut', playedAt: 5 }, before: sec({ games: 60 }), after: sec({ games: 50, ratePer100: 12 }) }, 'cut');
    expect(text('profileCut')).not.toContain('Solo ');
    expect(el.querySelector('#profileCut .pill-loss')!.textContent).toBe('+2.3');
  });

  it('shouldExplainAnUnknownCutInsteadOfSilentlyShowingEverything', async () => {
    await render(PROFILE, 'nope');
    expect(text('profileSinceNote')).toBe('No encontré esa partida con fecha: se muestra todo sin dividir.');
    expect(el.querySelector<HTMLInputElement>('#profileSinceInput')!.value).toBe('nope');
  });

  it('shouldSayUpFrontThatMostGamesAreAgainstBotsAndWhatIsLeftOut', async () => {
    await render(PROFILE);
    expect(text('profileContext')).toContain('98 % contra bots');
    expect(el.classList).toContain('prof'); // the card spacing rules hang from this class
    expect(el.textContent).not.toContain('Tu perfil de ajedrez'); // the section title already says it
    const note = text('profileNote');
    for (const s of ['3 partidas sin analizar', '1 no se pudo evaluar', '2 con un formato que este panel no entiende', 'sin margen de error']) expect(note).toContain(s);
  });

  it('shouldShowNothingMisleadingWhenNothingIsAnalysedYet', async () => {
    await render({ ...PROFILE, since: null, before: sec(), after: sec() }, 'cut');
    await render(EMPTY);
    expect(text('profileKpis')).toBe('Todavía no hay partidas analizadas; el motor las analiza solo tras cada sincronización y el perfil aparecerá aquí');
    expect(text('profileNote')).toContain('1648 partidas sin analizar');
    expect(text('profileContext')).toBe('Calculado con Stockfish sobre tus partidas guardadas.');
    for (const id of ['profileVerdict', 'profilePhases', 'profileColors', 'profileTrend', 'profileCut', 'profileDecisive', 'profileConversion', 'profileWorst', 'profileBest']) expect(el.querySelector('#' + id)).toBeNull();
  });

  it('shouldShowAnErrorLineWhenTheProfileCannotBeLoadedOrRead', async () => {
    await render(null);
    expect(text('profileKpis')).toContain('No pudimos cargar el análisis del motor.');
    expect(text('profileNote')).toBe('');
    await render({ analysed: 5 }); // a body this panel cannot read is not a profile
    expect(text('profileKpis')).toContain('No pudimos cargar el análisis del motor.');
  });

  // A wrong-typed field degrades its own section to "No disponible" (a KPI to "—"); the siblings render, nothing reads NaN.
  const bad = 'x' as unknown as number;
  const all = (o: object) => ({ ...PROFILE, all: sec(o) });
  const withCut = (o: object) => ({ ...PROFILE, since: { matchId: 'cut', playedAt: 5 }, before: sec(o), after: sec({ games: 70 }) });
  const SECTIONS = ['profileContext', 'profileVerdict', 'profileCut', 'profilePhases', 'profileColors', 'profileTrend', 'profileDecisive', 'profileConversion', 'profileWorst', 'profileBest'];
  it.each<[string, object, string[], number[]]>([
    ['context', { ...PROFILE, bots: { share: bad } }, ['profileContext'], []],
    ['first KPI', all({ ratePer100: bad }), [], [0]],
    ['second KPI', all({ acpl: bad }), [], [1]],
    ['verdict (and the decisive card that shares the count)', all({ decisive: { ...sec().decisive, competitive: { ...sec().decisive.competitive, withDecisive: bad } } }), ['profileVerdict', 'profileDecisive'], [2]],
    ['phase and colour bars', all({ byColor: { white: { moves: 2000, serious: 184, ratePer100: bad }, black: sec().byColor.black } }), ['profilePhases', 'profileColors'], []],
    ['trend', { ...PROFILE, blocks: [PROFILE.blocks[0], { ...PROFILE.blocks[1], ratePer100: bad }] }, ['profileTrend'], []],
    ['decisive moments', all({ decisive: { ...sec().decisive, competitive: { ...sec().decisive.competitive, byPhase: { opening: bad, middlegame: 11, endgame: 1 } } } }), ['profileDecisive'], []],
    ['conversion', all({ conversion: { ...sec().conversion, disadvantage: { games: 20, win: bad, draw: 2, loss: 8 } } }), ['profileConversion'], []],
    ['worst games', { ...PROFILE, review: { worst: [row('w', bad)], best: PROFILE.review.best } }, ['profileWorst'], []],
    ['best games', { ...PROFILE, review: { worst: PROFILE.review.worst, best: 'nope' } }, ['profileBest'], []],
    ['before/after comparison', withCut({ ratePer100: bad }), ['profileCut'], []],
  ])('shouldDegradeOnlyThe %s when its field is unreadable', async (_, body, na, kpisNa) => {
    await render(body, 'cut');
    for (const id of SECTIONS) {
      if (na.includes(id)) expect(text(id)).toBe('No disponible');
      else expect(text(id)).not.toBe('No disponible');
    }
    const kpis = [...el.querySelectorAll('#profileKpis m-kpi')].map((k) => k.querySelector('b')!.textContent);
    expect(kpis).toHaveLength(4);
    kpis.forEach((v, i) => kpisNa.includes(i) ? expect(v).toBe('—') : expect(v).not.toBe('—'));
    expect(el.textContent).not.toContain('NaN');
    for (const i of el.querySelectorAll<HTMLElement>('i[style]')) expect(i.getAttribute('style')).not.toMatch(/NaN|-\d/);
  });

  it('shouldNotRenderNaNCentipawnsWhenTheAverageLossIsMissing', async () => {
    await render(all({ acpl: null }));
    expect(el.querySelectorAll('#profileKpis m-kpi small')[1].textContent).toBe('peones por jugada');
  });

  it('shouldEmitTheTrimmedCutOnApplyAndAnEmptyOneOnClear', async () => {
    await render(PROFILE);
    const applied: string[] = [];
    fixture.componentInstance.cutChange.subscribe((v) => applied.push(v));
    el.querySelector<HTMLInputElement>('#profileSinceInput')!.value = '  bot|1793359067|5j8ad1m8 ';
    el.querySelector<HTMLButtonElement>('#profileSinceApply')!.click();
    el.querySelector<HTMLButtonElement>('#profileSinceClear')!.click();
    expect(applied).toEqual(['bot|1793359067|5j8ad1m8', '']);
    expect(el.querySelector<HTMLInputElement>('#profileSinceInput')!.value).toBe('');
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

    it('shouldAskOnlyForTheWeeklyUntilTheProfileIsOpenedWhenOnChess', async () => {
      await t.harness.navigateByUrl('/chess');
      expect(asked().sort()).toEqual(['/api/stats/weekly']);
      const details = t.el().querySelector<HTMLDetailsElement>('#chessEngineProfileDetails')!;
      details.open = true;
      details.dispatchEvent(new Event('toggle'));
      TestBed.tick();
      expect(asked()).toEqual(['/api/stats/profile']);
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
      expect(t.el().querySelector('#chessEngineProfileDetails')).not.toBeNull();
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
      expect(el.querySelector('#chessPatternsCard')).toBeNull();
      expect(el.querySelector('#chessGamesLink')!.getAttribute('href')).toBe('/chess/partidas');
      expect(el.querySelector('#chessEngineProfileDetails')).not.toBeNull();
    });

    it('shouldTagThePeriodButtonsAndTheGamesLinkForUsageCounts', async () => {
      await t.open(chessApi({ '/api/stats/weekly': { weeks: [{ week: '2026-11-16', games: 10, total: { w: 5, d: 0, l: 5, u: 0, disconnections: 0 }, byColor: {}, byFamily: {}, byPhase: {}, eloEnd: 900 }], undated: { games: 0, w: 0, d: 0, l: 0, u: 0, disconnections: 0 } } }));
      const el = t.el();
      expect(el.querySelectorAll('#chessPeriods button[data-umami-event="chess-period"]')).toHaveLength(4);
      expect(el.querySelector('#chessGamesLink')!.getAttribute('data-umami-event')).toBe('chess-games-open');
    });

    it('shouldOpenTheEngineProfileWhenOnTheProfileRoute', async () => {
      Element.prototype.scrollIntoView = function () {};
      await t.open(chessApi(), '/profile');
      expect((t.el().querySelector('#chessEngineProfileDetails') as HTMLDetailsElement).open).toBe(true);
    });

    it('shouldShowTheGamesListWithABackLinkWhenOnChessPartidas', async () => {
      await t.open(chessApi(), '/chess/partidas');
      const el = t.el();
      expect(el.querySelector('#allMatchesCard')).not.toBeNull();
      expect(el.querySelector('#chessPatternsCard')).not.toBeNull();
      expect(el.querySelector('#chessPeriods')).toBeNull();
      expect(el.querySelector('#chessGamesBack')!.getAttribute('href')).toBe('/chess');
    });
  });
});
