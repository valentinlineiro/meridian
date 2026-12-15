import { TestBed, ComponentFixture } from '@angular/core/testing';
import { GameReport } from './game-report';
import type { Range, Summary } from './games.model';

// Synthetic Queens-like summary: only what the report reads.
const BANDS = { '28': [-0.2776, 0.3829], '28v56': [-0.2423, 0.3495], rho112: [-0.1512, 0.1652] };
const win = (median: number, p25: number, p75: number, k: number, nBeat: number) => ({
  time: { median, p25, p75, nTime: nBeat }, eff: { median: 2.0375, nEff: nBeat }, beat: { rate: k / nBeat, k, nBeat },
});
const queens = (o: Record<string, unknown> = {}) => ({
  n: 177, firstDate: '2026-05-17',
  windows: { '7': win(43, 40.5, 51.5, 6, 7), '28': win(43, 36.75, 52, 24, 28), '90': win(43, 35, 52, 75, 89), all: win(46, 36, 56, 146, 177) },
  best: { seconds: 19, date: '2026-09-28' }, beatStreak: { current: 1, max: 13 },
  interpretation: { label: 'estable', reason: null, pending: null, calibratedThrough: '2026-11-03', bands: BANDS },
  adjusted: { label: 'sin_cambio', elasticity: .35, n: 177, windows: { '7': { pct: 11.6, n: 7 }, '28': { pct: 6.09, n: 28 }, '90': { pct: 8.1, n: 89 }, all: { pct: 0, n: 177 } }, trend: { pctPer28d: .3, noise: [-4.7, 4.06], weeks: 16 } },
  recent28vBase56: { delta: -0.0676, nCur: 28, nBase: 55 }, trend112: { rho: .058, slopePctPer28d: 2.32, n: 111, days: 112 },
  trajectory: { '7': [], '28': [], '90': [], all: [] },
  losses: { losses: 29, near: 15, cells: [] },
  series: [], ...o,
});
const summary = (games: Record<string, unknown>) => ({ days: 177, from: '2026-05-17', to: '2026-11-10', playStreak: { current: 1, max: 13 }, games }) as unknown as Summary;

describe('GameReport', () => {
  let fixture: ComponentFixture<GameReport>;
  let el: HTMLElement;
  const open = async (s: Summary, game = 'queens', range: Range = '28') => {
    fixture = TestBed.createComponent(GameReport);
    fixture.componentRef.setInput('summary', s);
    fixture.componentRef.setInput('game', game);
    fixture.componentRef.setInput('range', range);
    await fixture.whenStable();
    el = fixture.nativeElement;
    return el;
  };
  const text = (id: string) => el.querySelector('#' + id)!.textContent!.replace(/\s+/g, ' ').trim();

  it('shouldNameTheWindowOfEachFigureAndKeepEvolutionInView', async () => {
    await open(summary({ queens: queens() }));
    expect(el.querySelector('#gameReportFigures')!.textContent).toContain('de siempre');
    expect(el.querySelector('#gameReportFigures')!.textContent).toContain('en total');
    expect(el.querySelector('#gameChartEvolution')).not.toBeNull();
  });

  describe('first look: the figures and evolution chart', () => {
    const weekly = Array.from({ length: 12 }, (_, i) => ({ weekStart: `2026-08-${String(3 + i).padStart(2, '0')}`, n: 7, nWithAvg: 7, medianSec: 70 - i, medianAvgSec: 65, medianEff: 1.1 }));
    const series = [{ date: '2026-11-08', eff: 1.5, roll: 1 }, { date: '2026-11-09', eff: 1.0, roll: 1 }, { date: '2026-11-10', eff: 0.7, roll: 1 }];

    it('shouldHeadWithTheBigNumberTheKeyFiguresAndResultBars', async () => {
      await open(summary({ queens: queens({ series }) }));
      expect(text('gameFigBig')).toBe('+104 %');
      expect(text('gameFigCap')).toBe('más rápido que la media');
      expect(text('gameFigTime')).toBe('0:43');
      expect(text('gameFigBest')).toBe('0:19');
      expect(text('gameFigGames')).toBe('177');
      expect(el.querySelector('#gameReportFigures .gbars')).not.toBeNull();
    });

    it('shouldDrawYourTimeAgainstTheAverageOverTwelveWeeks', async () => {
      await open(summary({ queens: queens({ weekly }) }));
      const svg = el.querySelector('#gameChartEvolution svg')!;
      expect(svg.getAttribute('aria-label')).toBe('Tiempo mediano semanal, tuyo y de la media de LinkedIn, en las últimas 12 semanas: de 1:10 a 0:59.');
      expect(svg.querySelectorAll('polyline')).toHaveLength(2);
      expect(text('gameChartEvolution')).toContain('menos es mejor');
    });

    it('shouldSayTheWeeklySeriesIsUnavailableInsteadOfDrawingAnEmptyChart', async () => {
      await open(summary({ queens: queens() }));
      expect(el.querySelector('#gameChartEvolution svg')).toBeNull();
      expect(text('gameChartEvolution')).toContain('No disponible');
    });

    it('shouldShowNoStreakOnTheReportEvenWhenTheManualLogIsStale', async () => {
      const stale = { ...summary({ queens: queens({ beatStreak: { current: 0, max: 13 } }) }), playStreak: { current: 0, max: 13 }, to: '2026-11-03' } as unknown as Summary;
      await open(stale);
      expect(el.querySelector('#gameFigStreak')).toBeNull();
      expect(el.querySelector('#gameReportStreak')).toBeNull();
      expect(el.textContent).not.toMatch(/seguidos|racha/i);
    });
  });

  it('shouldApplyThePeriodOnlyToTheFiguresThatDependOnIt', async () => {
    await open(summary({ queens: queens() }), 'queens', '28');
    expect(text('gameFigTime')).toBe('0:43');
    expect(text('gameFigBest')).toBe('0:19');
    expect(text('gameFigGames')).toBe('177');
    fixture.componentRef.setInput('range', 'all');
    await fixture.whenStable();
    expect(text('gameFigTime')).toBe('0:46');
    expect(text('gameFigBest')).toBe('0:19');
    expect(text('gameFigGames')).toBe('177');
  });
});
