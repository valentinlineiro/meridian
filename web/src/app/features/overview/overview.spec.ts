import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Overview } from './overview';

// Ports of tests/frontendOverviewScope, frontendErrorIsNotZero (overview), frontendEmptyAndErrorStates (overview),
// uxPhase1/uxPhase4 (overview cases). An unanswered or failed request is "No disponible" / "—", never 0.
const DAY = 864e5;
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
const utcDay = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
const FAIL = Symbol('500');
const MISSING = Symbol('404'); // the bundle route does not exist: the only bundle failure that still falls back to each stat's route
type Api = Record<string, unknown>;

const xpRows = (from: number, to: number, xp: number, extra: object = {}) =>
  Array.from({ length: from - to + 1 }, (_, i) => ({ date: utcDay(from - i), gainedXp: xp, numSessions: 1, ...extra }));
const game = (label: string, pending: string | null = null) => ({ interpretation: { label, pending }, series: [], windows: {}, trajectory: {} });
const fullApi = (): Api => ({
  '/api/languages': { totalXp: 421500, streak: 108, currentCourseId: 'XB_EN', updatedAt: iso(0), courses: [{ courseId: 'XB_EN', title: 'Demo Beta', xp: 94000 }] },
  '/api/languages/xp': { summaries: [...xpRows(7, 1, 271), ...xpRows(35, 8, 343)] },
  '/api/stats/bundle': {
    summary: { games: 1234, wins: 5, losses: 3, draws: 2, winRate: 0.5, currentElo: 900 },
    timeline: { snapshots: [{ createdAt: iso(40 * DAY), elo: 850 }, { createdAt: iso(0), elo: 900 }] },
    recent: { limit: 50, games: 50, decided: 50, winRate: 0.6, delta: { diff: 0.06, lower: 0.01, upper: 0.11 }, before: { games: 100 } },
  },
  '/api/matches': { rows: Array.from({ length: 60 }, (_, i) => ({ played_at: Math.floor((Date.now() - i * DAY) / 1000) })) },
  '/api/me/linkedin-games/summary': {
    summary: { days: 57, from: '2026-09-01', to: utcDay(0), playStreak: { current: 12, max: 20 }, games: { zip: game('estable'), tango: game('deterioro') } },
  },
});

@Component({ template: '' })
class Elsewhere {}

describe('Overview', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'overview', component: Overview }, { path: 'games/:game', component: Elsewhere }, { path: ':other', component: Elsewhere }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  const pending = (): TestRequest[] => http.match(() => true).filter((r) => !r.cancelled);

  // Answers every request the page makes, in rounds (a failed bundle makes it ask each stats route), then renders.
  const open = async (api: Api) => {
    await harness.navigateByUrl('/overview');
    for (let round = 0; round < 3; round++) {
      const reqs = pending();
      if (!reqs.length) break;
      for (const r of reqs) {
        if (!(r.request.url in api)) throw new Error('unexpected request ' + r.request.urlWithParams);
        const body = api[r.request.url];
        if (body === FAIL) r.flush({ ok: false }, { status: 500, statusText: 'Internal Server Error' });
        else if (body === MISSING) r.flush({ ok: false }, { status: 404, statusText: 'Not Found' });
        else r.flush(body as object);
      }
      TestBed.tick();
      await new Promise((r) => setTimeout(r));
    }
    http.verify();
    await harness.fixture.whenStable();
    return harness.routeNativeElement as HTMLElement;
  };
  const text = (el: HTMLElement, id: string) => el.querySelector('#' + id)!.textContent!.trim();

  it('shouldSayHowYouAreDoingInOneRowPerDomainWhenEverythingAnswers', async () => {
    const el = await open(fullApi());
    expect(el.querySelector('#overviewHero h1')!.textContent!.trim()).toBe('Hoy'); // the cards say it; the header does not repeat them

    expect(el.querySelector('#overviewChessRow .pill')!.textContent).toBe('▲ Mejorando');
    expect(text(el, 'overviewChessForm')).toMatch(/^Últimas 50 partidas \(desde el .+\): 60,0 % de victorias · \+6,0 puntos de % \(entre \+1,0 y \+11,0\) frente a las anteriores$/);
    expect(text(el, 'overviewChessBig')).toBe('900');
    expect(text(el, 'overviewChessElo')).toMatch(/^\+50 desde el /);
    expect(el.querySelector('#overviewChessRow m-sparkline svg')).not.toBeNull(); // the rating over time, with its scale

    expect(text(el, 'overviewLangBig')).toBe('1897');
    expect(text(el, 'overviewLangDelta')).toBe('−21 % frente a tu media');
    expect(text(el, 'overviewLangXp')).toBe('Hasta ayer · media de las 4 semanas anteriores: 2401 XP por semana');
    expect(el.querySelector('#overviewLangStreak')).toBeNull(); // the Duolingo streak lives in Idiomas
    expect(el.querySelectorAll('#overviewLangRow .wk > div')).toHaveLength(7);

    expect(el.querySelector('#overviewGamesRow .pill')!.textContent).toBe('▼ Bajando');
    expect(text(el, 'overviewGamesLine')).toBe('Tango: Bajando · además 1 sin cambios');
    expect(text(el, 'overviewGamesNote')).toBe(''); // a log is not a score: no streak line while logging
  });

  it('shouldGiveTheSpeedAndTheLastResultsOfTheGameBehindTheVerdict', async () => {
    const api = fullApi();
    const withData = (label: string, median: number) => ({ ...game(label), series: [{ date: '2026-11-01', eff: 1.3 }, { date: '2026-11-02', eff: 0.7 }], windows: { '28': { eff: { median } } } });
    (api['/api/me/linkedin-games/summary'] as { summary: { games: object } }).summary.games = { zip: withData('estable', 1.1), tango: withData('deterioro', 0.94) };
    const el = await open(api);
    expect(text(el, 'overviewGamesBig')).toBe('−6 %');
    expect(text(el, 'overviewGamesCap')).toBe('Tango · más lento que la media');
    expect(el.querySelectorAll('#overviewGamesRow app-result-bars .gb')).toHaveLength(2);
  });

  it('shouldNotInventANumberForGamesWhenNoGameSaysAnything', async () => {
    const el = await open(fullApi()); // the fixture games have no windows
    expect(el.querySelector('#overviewGamesBig')).toBeNull();
    expect(el.querySelector('#overviewGamesRow app-result-bars')).toBeNull();
  });

  it('shouldKeepTheHistoricalTotalsOutOfTheSummary', async () => {
    const t = (await open(fullApi())).textContent!;
    for (const lifetime of ['partidas disputadas', 'cursos ·', 'días registrados', '421', 'historial completo']) expect(t).not.toContain(lifetime);
  });

  it('shouldAskOnlyForWhatTheRowsNeedWhenOpened', async () => {
    await harness.navigateByUrl('/overview');
    const params = Object.fromEntries(pending().map((r) => [r.request.url, r.request.params.toString()]));
    expect(params).toEqual({
      '/api/languages': '',
      '/api/languages/xp': 'days=45',
      '/api/stats/bundle': '',
      '/api/matches': 'limit=100',
      '/api/me/linkedin-games/summary': `today=${new Date().toLocaleDateString('sv-SE')}`,
    });
  });

  describe('Idiomas: unknown days are not zero', () => {
    it('shouldSayTheDataIsOldInsteadOfShowingZerosWhenTheSyncIsOlderThanTwoDays', async () => {
      const api = fullApi();
      Object.assign(api['/api/languages'] as object, { updatedAt: iso(32 * DAY) });
      api['/api/languages/xp'] = { summaries: [...xpRows(60, 33, 100)] };
      const el = await open(api);
      expect(text(el, 'overviewLangXp')).toBe('Sin datos nuevos desde hace 32 días · no se compara con tu media');
      expect(el.querySelector('#overviewLangBig')).toBeNull();
      expect(el.querySelector('#overviewLangDelta')).toBeNull();
      expect(el.querySelector('#overviewLangRow .wk')).toBeNull();
      expect(el.querySelector('#overviewLangRow')!.textContent).not.toContain('0 XP');
      expect(el.querySelector('#overviewLangRow .pill-win')).toBeNull();
      expect(el.querySelector('#overviewLangRow .pill-warn')!.textContent).toContain('hace 32 días');
    });

    it('shouldUseTheSyncTimeNotTheLastXpChangeWhenTheRowsAreOlder', async () => {
      // a quiet stretch: the sync is fresh, the newest XP row was last written 10 days ago (rows are only rewritten when they change)
      const api = fullApi();
      api['/api/languages/xp'] = { summaries: [...xpRows(7, 1, 271, { updatedAt: iso(10 * DAY) }), ...xpRows(35, 8, 343, { updatedAt: iso(10 * DAY) })] };
      const el = await open(api);
      expect(text(el, 'overviewLangBig')).toBe('1897');
      expect(text(el, 'overviewLangFresh')).toBe('sincronizado hoy');
    });

    it('shouldSayTheyAreNotSyncedWhenThereIsNoSyncDate', async () => {
      const api = fullApi();
      api['/api/languages'] = { totalXp: null, streak: null, currentCourseId: null, updatedAt: null, courses: [] };
      api['/api/languages/xp'] = { summaries: [] };
      const el = await open(api);
      expect(text(el, 'overviewLangXp')).toBe('Sin sincronizar todavía');
    });
  });

  describe('Ajedrez', () => {
    it('shouldFlagTheChessDataAsOldWhenTheLastReadingIsOlderThanTwoDays', async () => {
      const api = fullApi();
      (api['/api/stats/bundle'] as { timeline: object }).timeline = { snapshots: [{ createdAt: iso(40 * DAY), elo: 850 }, { createdAt: iso(5 * DAY), elo: 900 }] };
      expect(text(await open(api), 'overviewChessFresh')).toBe('sincronizado hace 5 días');
    });

    it('shouldDateTheChessDataByTheLastSnapshotWithEloWhenAnotherSourceSyncedLater', async () => {
      const api = fullApi();
      (api['/api/stats/bundle'] as { timeline: object }).timeline = { snapshots: [{ createdAt: iso(40 * DAY), elo: 850 }, { createdAt: iso(10 * DAY), elo: 900 }, { createdAt: iso(1 * DAY), elo: null }] };
      expect(text(await open(api), 'overviewChessFresh')).toBe('sincronizado hace 10 días');
    });

    it('shouldReadEachStatsRouteWhenTheBundleRouteIsMissing', async () => {
      const el = await open({
        ...fullApi(), '/api/stats/bundle': MISSING,
        '/api/stats/summary': { games: 10, currentElo: 880 }, '/api/stats/timeline': { snapshots: [{ createdAt: iso(0), elo: 880 }] },
        '/api/stats/recent': { limit: 50, games: 50, decided: 50, winRate: 0.5, delta: null, before: null },
      });
      expect(text(el, 'overviewChessBig')).toBe('880');
      expect(text(el, 'overviewChessElo')).toBe('');
      expect(el.querySelector('#overviewChessRow m-sparkline')).toBeNull(); // one reading is not a trend
      expect(el.querySelector('#overviewChessRow .pill')!.textContent).toBe('○ Pocos datos');
    });
  });

  describe('a failed request is "No disponible", never a zero or an empty log', () => {
    it('shouldSayNoDisponibleInEachRowWhoseDataFailed', async () => {
      const el = await open({
        ...fullApi(), '/api/stats/bundle': FAIL, '/api/stats/summary': FAIL, '/api/stats/timeline': FAIL, '/api/stats/recent': FAIL,
        '/api/languages/xp': FAIL, '/api/me/linkedin-games/summary': FAIL,
      });
      for (const id of ['overviewChessForm', 'overviewLangXp', 'overviewGamesLine']) expect(text(el, id)).toBe('No disponible');
      expect(el.querySelector('#overviewGamesRow .pill')).toBeNull();
    });

    it('shouldSayTheLogIsEmptyOnlyWhenTheSummaryAnsweredWithNoGames', async () => {
      const el = await open({ ...fullApi(), '/api/me/linkedin-games/summary': { summary: { days: 0, games: {}, playStreak: { current: 0, max: 0 } } } });
      expect(text(el, 'overviewGamesLine')).toBe('Sin partidas registradas aún');
    });
  });

  it('shouldShowSkeletonsNotDashesOrZerosWhileNothingHasAnsweredYet', async () => {
    await harness.navigateByUrl('/overview');
    const el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelectorAll('.hc .sk')).toHaveLength(12); // told apart from "No disponible": a slow load is not missing data
    expect(el.querySelectorAll('.hc[role=status]')).toHaveLength(3);
    expect(el.querySelector('#overviewChessBig')).toBeNull();
    expect(el.textContent).not.toContain('0 XP');
    expect(el.textContent).not.toContain('No disponible');
  });

  it('shouldCancelItsRequestsWhenLeaving', async () => {
    await harness.navigateByUrl('/overview');
    const inFlight = pending();
    await harness.navigateByUrl('/elsewhere');
    expect(inFlight).toHaveLength(5);
    for (const r of inFlight) expect(r.cancelled).toBe(true);
  });

  it('shouldLinkEachRowToItsViewWhenClicked', async () => {
    const el = await open(fullApi());
    const rows = [...el.querySelectorAll<HTMLAnchorElement>('a.hc-link')];
    expect(rows.map((a) => a.getAttribute('href'))).toEqual(['/chess', '/languages', '/games/tango']); // Tango is the game behind the verdict
    rows[2].click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/games/tango');
  });

  it('shouldLinkTheGamesRowToGamesWhenNoGameSaysAnything', async () => {
    const quiet = { ...fullApi(), '/api/me/linkedin-games/summary': { summary: { days: 57, from: '2026-09-01', to: utcDay(0), playStreak: { current: 12, max: 20 }, games: { zip: game('estable'), tango: game('estable') } } } };
    expect((await open(quiet)).querySelector('#overviewGamesRow a.hc-link')!.getAttribute('href')).toBe('/games');
  });

  it('shouldLinkTheGamesRowToGamesWhenTheSummaryFailed', async () => {
    const el = await open({ ...fullApi(), '/api/me/linkedin-games/summary': FAIL });
    expect(el.querySelector('#overviewGamesRow a.hc-link')!.getAttribute('href')).toBe('/games');
  });

  describe('the daily register', () => {
    const withTo = (to: string | null) => ({ ...fullApi(), '/api/me/linkedin-games/summary': { summary: { days: 57, from: '2026-09-01', to, playStreak: null, games: { zip: game('estable') } } } });
    const button = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('#overviewGamesRegister')!;

    it('shouldOfferToRegisterTodayBesideTheGamesRowWhenNothingIsLoggedToday', async () => {
      const el = await open(withTo('2026-01-01'));
      expect(button(el).textContent!.trim()).toBe('Registrar Games');
      expect(el.querySelector('#overviewGamesRow')!.contains(button(el))).toBe(false); // outside the link
    });

    it('shouldPutTheRegisterButtonBeforeTheGamesRowSoItStaysAboveTheTabBarOnAPhone', async () => {
      const el = await open(withTo('2026-01-01'));
      expect(button(el).compareDocumentPosition(el.querySelector('#overviewGamesRow')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('shouldOfferToEditWhenTodayHasAnEntry', async () => {
      const el = await open(withTo(new Date().toLocaleDateString('sv-SE')));
      expect(button(el).textContent!.trim()).toBe('Editar Games de hoy');
    });

    it('shouldReadTodaysRecordAndOpenTheSheetOverItWhenTheButtonIsPressed', async () => {
      const el = await open(withTo('2026-01-01'));
      button(el).click();
      const r = http.expectOne((q) => q.url === '/api/me/linkedin-games' && q.params.has('date'));
      r.flush({ ok: true, day: { games: { zip: { score: '0:48', avg: null } } } });
      TestBed.tick();
      await new Promise((x) => setTimeout(x));
      TestBed.tick();
      expect(el.querySelector('dialog')!.hasAttribute('open')).toBe(true);
      expect(el.querySelector<HTMLInputElement>('#lgReg-zip-score')!.value).toBe('0:48');
    });

    it('shouldOpenTheSheetEmptyAndSayItWhenTodaysRecordCannotBeRead', async () => {
      const el = await open(withTo('2026-01-01'));
      button(el).click();
      http.expectOne((q) => q.url === '/api/me/linkedin-games').flush({ ok: false }, { status: 500, statusText: 'x' });
      TestBed.tick();
      await new Promise((x) => setTimeout(x));
      TestBed.tick();
      expect(el.querySelector('#lgRegUnread')).not.toBeNull();
    });
  });

  describe('when a section did not load', () => {
    it('shouldShowOneRetryForThePageAndNoneWhenEverythingLoaded', async () => {
      expect((await open(fullApi())).querySelector('app-error-block')).toBeNull();
    });

    it('shouldShowASingleBlockWhateverNumberOfRowsFailedAndReloadEverythingOnRetry', async () => {
      const api = { ...fullApi(), '/api/languages': FAIL, '/api/me/linkedin-games/summary': FAIL };
      const el = await open(api);
      expect(el.querySelectorAll('app-error-block')).toHaveLength(1);
      expect(el.querySelector('app-error-block')!.textContent).toContain('No cargaron Idiomas y Games.');
      el.querySelector<HTMLButtonElement>('app-error-block button')!.click();
      TestBed.tick();
      await new Promise((x) => setTimeout(x));
      const first = pending(); // http.match takes the requests off the queue: answer these below
      expect(first.length).toBeGreaterThan(0);
      for (let round = 0; round < 3; round++) {
        for (const r of round === 0 ? first : pending()) r.flush(fullApi()[r.request.url] as object);
        TestBed.tick();
        await new Promise((x) => setTimeout(x));
      }
      TestBed.tick();
      expect(el.querySelector('app-error-block')).toBeNull();
    });
  });
});
