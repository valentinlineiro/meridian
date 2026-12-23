import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { Games } from './games';

// Port of tests/frontendGames.test.ts (the vm sandbox becomes component tests). Each legacy `it` keeps its name.
const blk = (o: Record<string, any> = {}) => ({
  eff: { median: 1.13, nEff: 28 }, beat: { rate: 0.65, k: 18, nBeat: 28 }, time: { median: 51.5, p25: 42.5, p75: 64, nTime: 30 }, ...o,
});
const win = (o: Record<string, any> = {}) => ({
  ...blk(), prev: blk({ eff: { median: 1.3, nEff: 27 } }),
  delta: { effRel: { value: -0.13, nCur: 28, nPrev: 27 }, beatPp: { value: -6, nCur: 28, nPrev: 27 }, medianSec: { value: 0.5, nCur: 30, nPrev: 29 } }, ...o,
});
const BANDS = { '28': [-0.26, 0.34], '28v56': [-0.23, 0.3], rho112: [-0.19, 0.18] };
const interp = (o: Record<string, any> = {}) => ({ label: 'estable', reason: null, candidate: 'estable', previousCandidate: 'estable', pending: null, bands: BANDS, calibratedThrough: '2026-11-03', ...o });
const win28 = (arrow: string | null = 'flat', value = -0.13) => {
  const w = win();
  return { ...w, delta: { ...w.delta, effRel: { ...w.delta.effRel, value, arrow, band: BANDS['28'] } } };
};
const traj = [{ start: '2026-10-30', n: 1, eff: 1.2, beat: 1 }, { start: '2026-10-31', n: 0, eff: null, beat: null }, { start: '2026-11-01', n: 2, eff: 1.1, beat: 0.5 }];
const game = (o: Record<string, any> = {}) => ({
  n: 57, nWithAvg: 57, beatAvgRate: 0.65,
  efficiency: { last28: 1.13, prev28: 1.3, change: -0.13, nLast28: 20, nPrev28: 20 },
  best: { seconds: 32, date: '2026-09-30' }, beatStreak: { current: 1, max: 8 }, regression: false,
  trend112: { rho: 0.28, slopePctPer28d: 3.3, n: 110, days: 112 }, recent28vBase56: { delta: -0.31, nCur: 27, nBase: 54 }, interpretation: interp(),
  series: [{ date: '2026-10-01', eff: 1.2, roll: 1.2 }, { date: '2026-10-02', eff: 1.1, roll: 1.15 }],
  firstDate: '2026-05-17',
  windows: { '7': win(), '28': win28(), '90': win({ prev: null, delta: null }), all: win({ prev: null, delta: null }) },
  trajectory: { '7': traj, '28': traj, '90': traj, all: traj },
  adjusted: { label: 'sin_cambio', elasticity: 0.5, n: 57, windows: { '7': { pct: 5, n: 6 }, '28': { pct: 12.4, n: 28 }, '90': { pct: -1, n: 57 }, all: { pct: null, n: 3 } }, trend: { pctPer28d: -4, noise: [-9, 2], weeks: 12 } },
  losses: { cells: [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, n: dow === 6 ? 3 : 10, losses: dow === 0 ? 7 : 1, rate: dow === 0 ? 0.7 : 0.1, lo: 0.4, hi: 0.9 })), losses: 12, near: 3 }, ...o,
});
const summaryOf = (games: Record<string, unknown>, o: Record<string, unknown> = {}) =>
  ({ ok: true, summary: { days: 170, from: '2026-05-17', to: '2026-11-03', playStreak: { current: 48, max: 122 }, games, ...o } });
const FAIL = Symbol('500');
type Body = unknown;

describe('Games', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<Games>;
  let el: HTMLElement;

  const tick = async () => { TestBed.tick(); await new Promise((r) => setTimeout(r)); TestBed.tick(); };
  const pending = (): TestRequest[] => http.match(() => true).filter((r) => !r.cancelled);
  const reply = (r: TestRequest, body: Body) => body === FAIL ? r.flush({ ok: false }, { status: 500, statusText: 'x' }) : r.flush(body as object);
  /** Answers the page's two GETs (summary, today's day). */
  const answer = async (summary: Body, day: Body = { ok: true, day: { games: {} } }, reqs = pending()) => {
    for (const r of reqs) reply(r, r.request.url.endsWith('/summary') ? summary : day);
    await tick();
  };
  const open = async (games: Record<string, unknown> | Body, day?: Body, summaryExtra: Record<string, unknown> = {}) => {
    fixture = TestBed.createComponent(Games);
    el = fixture.nativeElement;
    await tick();
    await answer(games === FAIL || (games as any)?.ok !== undefined ? games : summaryOf(games as Record<string, unknown>, summaryExtra), day);
    return el;
  };
  const click = async (sel: string) => { el.querySelector<HTMLElement>(sel)!.click(); await tick(); };
  const setRange = (r: string) => click('#gr-' + r);

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });

  describe('the list links to each report', () => {
    it('shouldLinkEachGameRowToItsReport', async () => {
      await open({ queens: game(), zip: game() });
      const links = [...el.querySelectorAll('#gamesNow a.gc')];
      expect(links.map((a) => a.getAttribute('href')).sort()).toEqual(['/games/queens', '/games/zip']);
      expect(links.every((a) => a.textContent!.includes('Queens') || a.textContent!.includes('Zip'))).toBe(true); // the whole row is the link, its name is its text
    });
  });

  describe('report mode (/games/:game)', () => {
    const openReport = async (games: Record<string, unknown> | Body, key = 'queens') => {
      fixture = TestBed.createComponent(Games);
      el = fixture.nativeElement;
      fixture.componentRef.setInput('game', key);
      await tick();
      await answer(games === FAIL ? games : summaryOf(games as Record<string, unknown>));
      return el;
    };

    it('shouldKeepTheReportPureConsultationWithoutRegisterButton', async () => {
      await openReport({ queens: game(), zip: game() });
      expect(el.querySelector('#gameRegisterOpen')).toBeNull();
      expect(el.querySelector('#gamesRegister')).toBeNull();
    });

    it('shouldShowTheReportOfTheGameInsteadOfTheListWhenTheRouteHasAGame', async () => {
      await openReport({ queens: game(), zip: game() });
      expect(el.querySelector('h1')!.textContent).toBe('Queens');
      expect(el.querySelector('app-game-report')).not.toBeNull();
      expect(el.querySelector('#gamesList')).toBeNull(); // not the list of games
      expect(el.querySelector('a[href="/games"]')!.textContent).toContain('Todos los juegos');
      expect(el.querySelector('a.gr-back')).not.toBeNull(); // the class that gives it a 44px touch target on phones
    });

    it('shouldRenderTheReportWhenADraftOfTodaysSheetIsWaiting', async () => {
      const d = new Date(), pad = (n: number) => String(n).padStart(2, '0');
      sessionStorage.setItem('meridian.gamesRegisterDraft', JSON.stringify({ date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, values: { zip: { score: '0:48', avg: '' } }, removed: [] }));
      try {
        await openReport({ queens: game(), zip: game() });
        expect(el.querySelector('app-game-report')).not.toBeNull(); // the sheet lives in the list: the report must not try to open it
      } finally { sessionStorage.clear(); }
    });

    it('shouldSayThereAreNoGamesYetWhenTheKeyIsValidButTheSummaryHasNoSuchGame', async () => {
      await openReport({ zip: game() }, 'queens');
      expect(el.querySelector('h1')!.textContent).toBe('Queens');
      expect(el.textContent).toContain('Aún sin partidas registradas de Queens');
      expect(el.querySelector('app-game-report')).toBeNull();
    });

    it('shouldSayTheGamesDidNotLoadWithARetryWhenTheSummaryFailsInReportMode', async () => {
      await openReport(FAIL);
      expect(el.querySelector('h1')!.textContent).toBe('Queens');
      expect(el.querySelector('app-error-block')!.textContent).toContain('No pudimos cargar tus juegos.');
      expect(el.querySelector('app-game-report')).toBeNull();
    });

    it('shouldNotRequestTheSummaryAgainWhenTheGameChangesOrThePeriodChanges', async () => {
      await openReport({ queens: game(), zip: game() });
      fixture.componentRef.setInput('game', 'zip');
      await tick();
      el.querySelector<HTMLButtonElement>('#gr-7')!.click();
      await tick();
      expect(pending()).toHaveLength(0);
      http.verify();
      expect(el.querySelector('h1')!.textContent).toBe('Zip');
    });
  });

  describe('games tab', () => {
    it('shouldLoadTheSummaryOnBootWhenThePageIsOpenedDirectlyOnGames', async () => {
      fixture = TestBed.createComponent(Games);
      el = fixture.nativeElement;
      await tick();
      const reqs = pending();
      expect(reqs.filter((r) => r.request.url === '/api/me/linkedin-games/summary')).toHaveLength(1);
      await answer(summaryOf({ zip: game() }), undefined, reqs);
      http.verify();
      expect(el.querySelectorAll('#gamesNow .gc')).toHaveLength(1);
    });

    it('shouldFetchSummaryAndTodayWhenTheGamesTabOpens', async () => {
      fixture = TestBed.createComponent(Games);
      await tick();
      const urls = pending().map((r) => r.request.urlWithParams);
      expect(urls).toHaveLength(2);
      expect(urls.some((u) => /^\/api\/me\/linkedin-games\/summary\?today=\d{4}-\d{2}-\d{2}$/.test(u))).toBe(true);
      expect(urls.some((u) => /^\/api\/me\/linkedin-games\?date=\d{4}-\d{2}-\d{2}$/.test(u))).toBe(true);
    });

    it('shouldUseLocalDayNotUtc', async () => {
      const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env; // Node re-reads TZ on assignment
      const tz = env['TZ'];
      env['TZ'] = 'America/Los_Angeles';
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-11-04T03:00:00Z')); // UTC is already the 4th; Los Angeles is still on the 3rd
      try {
        fixture = TestBed.createComponent(Games);
        await tick();
        const urls = pending().map((r) => r.request.urlWithParams);
        expect(urls).toContain('/api/me/linkedin-games/summary?today=2026-11-03');
        expect(urls).toContain('/api/me/linkedin-games?date=2026-11-03');
      } finally {
        vi.useRealTimers();
        if (tz === undefined) delete env['TZ']; else env['TZ'] = tz;
      }
    });

    it('shouldBePureConsultationWithoutHeroRegisterOrExport', async () => {
      await open({ zip: game({ beatAvgRate: 0.84 }), tango: game() });
      expect(el.querySelector('#gamesHero')).toBeNull();
      expect(el.querySelector('#gamesRegisterOpen')).toBeNull();
      expect(el.querySelector('#gamesExport')).toBeNull();
      expect(el.querySelector('#gamesTab')!.classList.contains('tab-panel')).toBe(false);
      expect(el.querySelector('#gamesTab')!.hasAttribute('hidden')).toBe(false);
    });

    it('shouldKeepTheCardsInTheRegistersOrderNotTheTrendOrder', async () => {
      await open({ wend: game(), zip: game(), queens: game() });
      const names = [...el.querySelectorAll('#gamesNow .gc-name b')].map((b) => b.textContent);
      expect(names).toEqual(['Zip', 'Queens', 'Wend']);
    });

    it('shouldShowThePinpointCardLastWithItsRecentResultsAndNoVerdict', async () => {
      await open({ zip: game() }, undefined, { pinpoint: [{ date: '2026-11-03', guesses: 3, lost: false }, { date: '2026-11-02', guesses: 5, lost: true }, { date: '2026-11-01', guesses: 1, lost: false }] });
      const card = [...el.querySelectorAll('#gamesNow .gc')].at(-1)!;
      expect(card.querySelector('.gc-name b')!.textContent).toBe('Pinpoint');
      expect(card.querySelector('.gc-stat')!.textContent).toBe('3 pistas');
      expect(card.querySelector('.gc-cap')!.textContent).toBe('3 nov');
      expect(card.querySelector('.gc-why')!.textContent).toBe('Antes: sin resolver (2 nov) · 1 pista (1 nov)');
      expect(card.querySelector('app-verdict')).toBeNull();
      expect(card.tagName).toBe('DIV'); // there is no Pinpoint report to open
    });

    it('shouldRenderNoCardsWhenTheSummaryIsEmpty', async () => {
      await open({});
      expect(el.querySelectorAll('#gamesNow .gc')).toHaveLength(0);
    });

    it('shouldSayTheSummaryCouldNotBeLoadedWhenTheRequestFails', async () => {
      await open(FAIL);
      expect(el.querySelector('app-error-block')!.textContent).toContain('No pudimos cargar tus juegos.');
      expect(el.querySelector('app-error-block button')!.textContent).toBe('Reintentar');
      expect(el.querySelectorAll('#gamesNow .gc')).toHaveLength(0);
    });

    it('shouldSayTheSummaryCouldNotBeLoadedWhenTheBodyHasNoGames', async () => {
      await open({ ok: true, summary: { days: 3 } });
      expect(el.querySelector('app-error-block')!.textContent).toContain('No pudimos cargar tus juegos.');
    });
  });

  describe('period and controls', () => {
    it('shouldPutThePeriodInTheUrlWhenItIsPickedAndDropItForTheDefault', async () => {
      await open({ zip: game() });
      const url = () => TestBed.inject(Router).url;
      await setRange('7');
      await new Promise((r) => setTimeout(r));
      expect(url()).toBe('/?r=7');
      await setRange('28');
      await new Promise((r) => setTimeout(r));
      expect(url()).toBe('/');
    });

    it('shouldShowThePeriodFromTheUrlAndFallBackToTheDefaultWhenItIsUnknown', async () => {
      fixture = TestBed.createComponent(Games);
      el = fixture.nativeElement;
      fixture.componentRef.setInput('r', '90');
      await tick();
      await answer(summaryOf({ zip: game() }));
      expect(el.querySelector('#gr-90')!.getAttribute('aria-pressed')).toBe('true');
      fixture.componentRef.setInput('r', 'xx');
      await tick();
      expect(el.querySelector('#gr-28')!.getAttribute('aria-pressed')).toBe('true');
    });

    it('shouldChangeThePeriodWithoutAskingTheServerAgain', async () => {
      await open({ zip: game() });
      await setRange('7');
      http.verify();
      expect(el.querySelector('#gr-7')!.getAttribute('aria-pressed')).toBe('true');
      expect(el.querySelector('#gr-28')!.getAttribute('aria-pressed')).toBe('false');
    });

    it('shouldExposeAccessibleControlsForThePeriod', async () => {
      await open({ zip: game() });
      expect(el.querySelector('[role="group"][aria-label="Periodo de análisis"]')).not.toBeNull();
      for (const k of ['7', '28', '90', 'all']) expect(el.querySelector(`#gr-${k}[aria-pressed]`)).not.toBeNull();
      expect(el.textContent).not.toMatch(/Todos \(agregado\)/);
    });

    it('shouldNeverMentionRegressionOnTheList', async () => {
      await open({ zip: game({ regression: true }) });
      expect(el.textContent).not.toMatch(/regresi/i);
    });
  });

  describe('first look', () => {
    const withSeries = (effs: number[]) => effs.map((eff, i) => ({ date: `2026-10-${String(10 + i).padStart(2, '0')}`, eff, roll: 1.2 }));
    const rowOf = (name: string) => [...el.querySelectorAll('#gamesNow .gc')].find((r) => r.textContent!.includes(name))!;

    it('shouldShowTheBigNumberOfEachGameAsOneCompactRow', async () => {
      await open({ zip: game(), tango: game() });
      const zip = rowOf('Zip');
      expect(zip.querySelector('.gc-name b')!.textContent!.trim()).toBe('Zip');
      expect(zip.querySelector('app-verdict')).not.toBeNull();
      expect(zip.querySelector('.gc-stat')!.textContent!.trim()).toBe('+13 %');
      expect(zip.querySelector('.gc-cap')!.textContent!.trim()).toBe('más rápido que la media');
      expect(zip.querySelector('.gc-delta')).toBeNull();
      expect(zip.querySelector('.gc-beat')).toBeNull();
    });

    it('shouldTagThePeriodChooserAndAvoidUmamiReloadAttributeOnSpaGameLinks', async () => {
      await open({ zip: game() });
      expect(el.querySelector('#gr-28')!.getAttribute('data-umami-event')).toBe('games-period');
      expect(rowOf('Zip').getAttribute('data-umami-event')).toBeNull();
    });

    it('shouldKeepOneComparisonOnTheCard', async () => {
      await open({ zip: game() });
      expect(rowOf('Zip').querySelector('.gc-cap')!.textContent).toContain('que la media');
      expect(rowOf('Zip').textContent).not.toContain('frente a antes');
    });

    it('shouldStillShowPercentageAndTrendWhenInterpretationIsUncalibrated', async () => {
      await open({
        zip: game(),
        tango: game({
          interpretation: interp({ label: 'datos_insuficientes', reason: 'sin_calibracion' }),
          windows: { ...game().windows, '28': { ...win28('up', 0.12), eff: { median: 1.2, nEff: 4 } } },
        }),
      });
      expect(rowOf('Tango').querySelector('.gc-stat')!.textContent!.trim()).toBe('+20 %');
      expect(rowOf('Tango').querySelector('.gc-cap')!.textContent!.trim()).toBe('más rápido que la media');
      expect(rowOf('Tango').querySelector('app-verdict')!.textContent).toContain('Mejorando');
      expect(rowOf('Zip').querySelector('.gc-stat')!.textContent!.trim()).toBe('+13 %');
    });

    it('shouldSayMoreSlowAndShowADashWhenTheMedianSpeedIsBelowOrMissing', async () => {
      const slow = game({ windows: { ...game().windows, '28': win28('flat', -0.1) } });
      slow.windows['28'].eff = { median: 0.94, nEff: 28 };
      const none = game();
      (none.windows['28'] as any).eff = { median: null, nEff: 0 };
      await open({ zip: slow, tango: none });
      expect(rowOf('Zip').querySelector('.gc-stat')!.textContent!.trim()).toBe('−6 %');
      expect(rowOf('Zip').querySelector('.gc-cap')!.textContent!.trim()).toBe('más lento que la media');
      expect(rowOf('Tango').querySelector('.gc-stat')!.textContent!.trim()).toBe('—');
    });

    it('shouldDrawTheLast14ResultsAsBarsWhoseHeightIsTheDistanceToTheAverage', async () => {
      const series = withSeries(Array.from({ length: 20 }, (_, i) => (i % 4 === 0 ? 0.8 : 1.5)));
      await open({ zip: game({ series }) });
      const bars = rowOf('Zip').querySelectorAll('.gbars .gb');
      expect(bars).toHaveLength(14);
      expect(rowOf('Zip').querySelectorAll('.gb-dn i')).toHaveLength(3); // indexes 8, 12, 16 of the last 14 (6..19)
      expect(rowOf('Zip').querySelectorAll('.gb-up i')).toHaveLength(11);
      const h = (sel: string) => (rowOf('Zip').querySelector(sel) as HTMLElement).style.height;
      expect(h('.gb-up i')).toBe('100%'); // 1.5 is +50 %: the full half
      expect(h('.gb-dn i')).toBe('40%'); // 0.8 is -20 %
      expect(rowOf('Zip').querySelector('.gbars')!.getAttribute('aria-label')).toBe('Últimas 14 partidas con media: 11 mejores que la media y 3 peores.');
    });

    it('shouldCapTheBarsAndKeepAVisibleStubForAnAlmostEqualResult', async () => {
      await open({ zip: game({ series: withSeries([3, 1.01]) }) });
      expect((rowOf('Zip').querySelector('.gb-up i') as HTMLElement).style.height).toBe('100%');
      expect(parseFloat((rowOf('Zip').querySelectorAll('.gb-up i')[1] as HTMLElement).style.height)).toBeGreaterThanOrEqual(8);
    });

    it('shouldNotDrawTheOldDotsOrTheLineOnTheRows', async () => {
      await open({ zip: game() });
      expect(el.querySelector('#gamesNow .dot, #gamesNow .spark, #gamesNow .grow-tag')).toBeNull();
    });

    it('shouldNotOfferTheTrajectoryOrTheDifficultyOnTheHub', async () => {
      await open({ zip: game() });
      for (const id of ['gamesChart', 'gamesDiff', 'gamesTrajGame', 'cg-games-more', 'gamesDataTable']) expect(el.querySelector('#' + id)).toBeNull();
    });

    it('shouldDropOnlyTheRowOfAMalformedGame', async () => {
      await open({ zip: game({ windows: {} }), tango: game() });
      expect(el.querySelectorAll('#gamesNow .gc')).toHaveLength(1);
    });
  });
});
