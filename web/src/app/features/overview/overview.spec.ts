import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Overview } from './overview';

const DAY = 864e5;
const iso = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
const utcDay = (daysAgo: number) => new Date(Date.now() - daysAgo * DAY).toISOString().slice(0, 10);
const FAIL = Symbol('500');
const MISSING = Symbol('404');
type Api = Record<string, unknown>;

const game = (label: string, median: number | null = null, pending: string | null = null) => ({
  interpretation: { label, pending },
  windows: median !== null ? { all: { eff: { median } } } : {},
});

const fullApi = (): Api => ({
  '/api/languages': {
    updatedAt: iso(0),
    courses: [{ courseId: 'XB_EN', title: 'Demo Beta', learningLanguage: 'fr' }],
  },
  '/api/languages/analytics': {
    curriculumProgress: [
      {
        courseId: 'XB_EN',
        completedUnits: 10,
        totalUnits: 20,
        cefrBreakdown: [{ cefrLevel: 'B1', completedUnits: 10, totalUnits: 20 }],
      },
    ],
  },
  '/api/stats/bundle': {
    summary: { games: 1234, wins: 5, losses: 3, draws: 2, winRate: 0.5, currentElo: 900 },
    timeline: { snapshots: [{ createdAt: iso(40 * DAY), elo: 850 }, { createdAt: iso(0), elo: 900 }] },
    recent: { limit: 50, games: 50, decided: 50, winRate: 0.6 },
  },
  '/api/me/linkedin-games/summary': {
    summary: {
      to: utcDay(0),
      games: {
        zip: game('estable', 1.12),
        tango: game('deterioro', 0.94),
      },
    },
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
        provideRouter([{ path: 'overview', component: Overview }, { path: ':other', component: Elsewhere }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  const pending = (): TestRequest[] => http.match(() => true).filter((r) => !r.cancelled);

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

  it('shouldRenderPureConsultationCardsForChessLanguagesAndGames', async () => {
    const el = await open(fullApi());
    expect(el.querySelector('#overviewTab h1')!.textContent!.trim()).toBe('Hoy');
    expect(el.querySelector('#overviewGamesRegister')).toBeNull();
    expect(el.querySelector('#syncBtn')).toBeNull();

    expect(text(el, 'overviewChessBig')).toBe('900');
    expect(text(el, 'overviewChessElo')).toMatch(/^\+50 desde el /);
    expect(text(el, 'overviewChessGlobal')).toBe('1234 partidas · 50,0 % victorias');
    expect(text(el, 'overviewChessRecent')).toBe('Reciente (50): 60,0 %');
    expect(el.querySelector('#overviewChessRow m-sparkline svg')).not.toBeNull();

    const langItems = el.querySelectorAll('#overviewLangList .ov-item');
    expect(langItems).toHaveLength(1);
    expect(langItems[0].textContent).toContain('Demo Beta');
    expect(langItems[0].textContent).toContain('B1');
    expect(langItems[0].textContent).toContain('50,0 % · 10/20 u.');
    expect(el.querySelector('#overviewLangRow')!.textContent).not.toContain('XP');

    const gameRows = el.querySelectorAll('#overviewGamesList .ov-game-row');
    expect(gameRows).toHaveLength(2);
    expect(gameRows[0].textContent).toContain('Tango');
    expect(gameRows[0].textContent).toContain('−6 % vs media');
    expect(gameRows[0].textContent).toContain('▼ Bajando');
    expect(gameRows[1].textContent).toContain('Zip');
    expect(gameRows[1].textContent).toContain('+12 % vs media');
    expect(gameRows[1].textContent).toContain('▬ Estable');
  });

  it('shouldAskOnlyForWhatTheCardsNeedWhenOpened', async () => {
    await harness.navigateByUrl('/overview');
    const params = Object.fromEntries(pending().map((r) => [r.request.url, r.request.params.toString()]));
    expect(params).toEqual({
      '/api/languages': '',
      '/api/languages/analytics': '',
      '/api/stats/bundle': '',
      '/api/me/linkedin-games/summary': `today=${new Date().toLocaleDateString('sv-SE')}`,
    });
  });

  describe('Ajedrez', () => {
    it('shouldFlagTheChessDataAsOldWhenTheLastReadingIsOlderThanTwoDays', async () => {
      const api = fullApi();
      (api['/api/stats/bundle'] as { timeline: object }).timeline = {
        snapshots: [{ createdAt: iso(40 * DAY), elo: 850 }, { createdAt: iso(5 * DAY), elo: 900 }],
      };
      expect(text(await open(api), 'overviewChessFresh')).toBe('sincronizado hace 5 días');
    });

    it('shouldDateTheChessDataByTheLastSnapshotWithEloWhenAnotherSourceSyncedLater', async () => {
      const api = fullApi();
      (api['/api/stats/bundle'] as { timeline: object }).timeline = {
        snapshots: [{ createdAt: iso(40 * DAY), elo: 850 }, { createdAt: iso(10 * DAY), elo: 900 }, { createdAt: iso(1 * DAY), elo: null }],
      };
      expect(text(await open(api), 'overviewChessFresh')).toBe('sincronizado hace 10 días');
    });

    it('shouldReadEachStatsRouteWhenTheBundleRouteIsMissing', async () => {
      const el = await open({
        ...fullApi(),
        '/api/stats/bundle': MISSING,
        '/api/stats/summary': { games: 10, winRate: 0.5, currentElo: 880 },
        '/api/stats/timeline': { snapshots: [{ createdAt: iso(0), elo: 880 }] },
        '/api/stats/recent': { games: 10, winRate: 0.5 },
      });
      expect(text(el, 'overviewChessBig')).toBe('880');
      expect(el.querySelector('#overviewChessElo')).toBeNull();
      expect(el.querySelector('#overviewChessRow m-sparkline')).toBeNull();
    });
  });

  describe('empty and failed states', () => {
    it('shouldShowEmptyMessagesWhenNoCoursesOrGamesExist', async () => {
      const el = await open({
        ...fullApi(),
        '/api/languages': { updatedAt: null, courses: [] },
        '/api/languages/analytics': { curriculumProgress: [] },
        '/api/me/linkedin-games/summary': { summary: { games: {} } },
      });
      expect(text(el, 'overviewLangEmpty')).toBe('Aún sin cursos sincronizados');
      expect(text(el, 'overviewGamesEmpty')).toBe('Aún sin partidas registradas');
    });

    it('shouldSayNoDisponibleWhenLanguagesOrGamesFail', async () => {
      const el = await open({
        ...fullApi(),
        '/api/languages': FAIL,
        '/api/me/linkedin-games/summary': FAIL,
      });
      expect(text(el, 'overviewLangEmpty')).toBe('No disponible');
      expect(text(el, 'overviewGamesEmpty')).toBe('No disponible');
    });
  });

  it('shouldShowSkeletonsWhileNothingHasAnsweredYet', async () => {
    await harness.navigateByUrl('/overview');
    const el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelectorAll('.hc .sk')).toHaveLength(9);
    expect(el.querySelectorAll('.hc[role=status]')).toHaveLength(3);
    expect(el.querySelector('#overviewChessBig')).toBeNull();
    expect(el.textContent).not.toContain('No disponible');
  });

  it('shouldCancelItsRequestsWhenLeaving', async () => {
    await harness.navigateByUrl('/overview');
    const inFlight = pending();
    await harness.navigateByUrl('/elsewhere');
    expect(inFlight).toHaveLength(4);
    for (const r of inFlight) expect(r.cancelled).toBe(true);
  });

  it('shouldLinkEachCardToItsDomainView', async () => {
    const el = await open(fullApi());
    const rows = [...el.querySelectorAll<HTMLAnchorElement>('a.hc-link')];
    expect(rows.map((a) => a.getAttribute('href'))).toEqual(['/chess', '/languages', '/games']);
    rows[2].click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/games');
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
      await new Promise((r) => setTimeout(r));
      const first = pending();
      expect(first.length).toBeGreaterThan(0);
      for (let round = 0; round < 3; round++) {
        for (const r of round === 0 ? first : pending()) r.flush(fullApi()[r.request.url] as object);
        TestBed.tick();
        await new Promise((r) => setTimeout(r));
      }
      TestBed.tick();
      expect(el.querySelector('app-error-block')).toBeNull();
    });
  });
});
