import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StatsService } from '../../core/stats.service';
import { ChessPeriods } from './chess-periods';
import { Tally, Weekly } from './weekly.model';

const T = (w = 0, d = 0, l = 0): Tally => ({ w, d, l, u: 0, disconnections: 0 });
const monday = (back: number) => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - back * 7); return d.toISOString().slice(0, 10); };
const week = (back: number, w: number, l: number, eloEnd: number | null) => ({
  week: monday(back), games: w + l, total: T(w, 0, l), byColor: { white: T(w, 0, l) }, byFamily: { Italiana: T(w, 0, l) }, byPhase: {}, eloEnd,
});

async function mount(body: Weekly | 'fail', recent: { result: string }[] = []) {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const f = TestBed.createComponent(ChessPeriods);
  f.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const req = http.expectOne((r) => r.url.includes('/api/stats/weekly'));
  if (body === 'fail') req.flush('x', { status: 500, statusText: 'err' }); else req.flush(body);
  f.detectChanges();
  await new Promise((r) => setTimeout(r));
  f.detectChanges();
  for (const r of http.match((q) => q.url.includes('/api/matches'))) r.flush({ rows: recent });
  await f.whenStable();
  f.detectChanges();
  return f.nativeElement as HTMLElement;
}

describe('ChessPeriods', () => {
  it('shouldShowASkeletonAndALoadingStatusWhileTheWeeksLoad', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const f = TestBed.createComponent(ChessPeriods);
    f.detectChanges();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('[role=status].sr-only')!.textContent).toContain('Cargando tu ELO');
    expect(el.querySelector('.sk')).not.toBeNull();
    expect(el.querySelector('#chessPeriodElo')).toBeNull();
  });

  it('shouldRenderTheEmptyStateWhenThereAreNoWeeks', async () => {
    const el = await mount({ weeks: [], undated: { games: 0, ...T() } });
    expect(el.textContent).toContain('Aún no hay partidas con fecha');
    expect(el.textContent).not.toContain('NaN');
  });

  it('shouldShowTheCurrentEloItsChangeAndRangeWhenWeeksHaveElo', async () => {
    const el = await mount({ weeks: [week(2, 5, 5, 900), week(0, 8, 2, 925)], undated: { games: 0, ...T() } });
    expect(el.querySelector('#chessPeriodElo')!.textContent).toContain('925');
    expect(el.querySelector('#chessPeriodDelta')!.textContent).toContain('+25');
    expect(el.querySelector('#chessEloRange')!.textContent).toContain('Mín 900 · Máx 925');
    expect(el.querySelector('#chessStrengths')).toBeNull();
    expect(el.querySelector('#chessStrongTop')).toBeNull();
    expect(el.querySelector('#chessWeakTop')).toBeNull();
  });

  it('shouldShowTheLastGamesWhenThePeriodHasFewerThanTwoEloReadings', async () => {
    const el = await mount({ weeks: [week(0, 8, 2, 925)], undated: { games: 0, ...T() } }, [{ result: 'win' }, { result: 'loss' }, { result: 'draw' }]);
    expect(el.querySelector('#chessLast5')!.textContent).toContain('Últimas 3 partidas');
    const stamps = [...el.querySelectorAll('#chessLast5 .pill')];
    expect(stamps).toHaveLength(3);
    expect(stamps.map((s) => s.textContent)).toEqual(['E', 'P', 'G']);
    expect(stamps.map((s) => s.getAttribute('title'))).toEqual(['Tablas', 'Derrota', 'Victoria']);
  });

  it('shouldNotAskForTheLastGamesWhenTheEloHasATrend', async () => {
    const el = await mount({ weeks: [week(2, 5, 5, 900), week(0, 8, 2, 925)], undated: { games: 0, ...T() } });
    expect(el.querySelector('#chessLast5')).toBeNull();
  });

  it('shouldNotRepeatTheEloWhenThereIsASingleReading', async () => {
    const el = await mount({ weeks: [week(0, 8, 2, 925)], undated: { games: 0, ...T() } });
    expect(el.textContent!.match(/925/g)).toHaveLength(1);
    expect(el.querySelector('#chessEloRange')).toBeNull();
  });

  it('shouldShowTheSyncAgeInTheCardWithoutMutatingTheGlobalHeader', async () => {
    const el = await mount({ weeks: [week(0, 8, 2, 925)], undated: { games: 0, ...T() }, syncedAt: '2026-11-19T10:00:00Z' });
    expect(el.querySelector('#chessAge')!.textContent).toMatch(/^sincronizado hace \d+ días$/);
    expect(TestBed.inject(StatsService).chessUpdated()).toBe('');
  });

  it('shouldLeaveTheHeaderAloneWhenWeeklyHasNoSyncTime', async () => {
    await mount({ weeks: [week(0, 8, 2, 925)], undated: { games: 0, ...T() }, syncedAt: null });
    expect(TestBed.inject(StatsService).chessUpdated()).toBe('');
  });

  it('shouldSayNoPeriodDataWhenThePeriodHasNoGamesButOlderWeeksExist', async () => {
    const el = await mount({ weeks: [week(60, 5, 5, 900)], undated: { games: 0, ...T() } });
    expect(el.textContent).toContain('Sin partidas en este periodo');
  });

  it('shouldOfferARetryWhenTheRequestFails', async () => {
    const el = await mount('fail');
    expect(el.textContent).toContain('No pudimos cargar');
    expect(el.querySelector('button')).toBeTruthy();
  });

  it('shouldSummariseWinRateAndGamesInThePeriod', async () => {
    const el = await mount({ weeks: [week(0, 8, 2, 925)], undated: { games: 0, ...T() } });
    const t = el.querySelector('#chessSummary')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(t).toBe('80 % de victorias · 10 partidas en 1 semana.');
  });
});
