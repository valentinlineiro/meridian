import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { BROWSER_LOCATION } from '../../core/api-client';
import { Actions } from './actions';

describe('Actions', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: BROWSER_LOCATION, useValue: { pathname: '/actions', search: '', href: '', reload: () => {} } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  const tick = async () => { TestBed.tick(); await new Promise((r) => setTimeout(r)); TestBed.tick(); };

  const mount = async (games: Record<string, { score?: string | null; avg?: string | null }> = {}) => {
    const f = TestBed.createComponent(Actions);
    f.detectChanges();
    await tick();
    http.expectOne((r) => r.url === '/api/me/linkedin-games' && r.params.has('date')).flush({ ok: true, day: { games } });
    await tick();
    await f.whenStable();
    return f.nativeElement as HTMLElement;
  };

  it('shouldRenderGamesButtonSyncButtonAndCsvExport', async () => {
    const el = await mount({ zip: { score: '0:48' } });
    expect(el.querySelector('#actionsGamesBtn')!.textContent!.trim()).toBe('Registrar Games');
    expect(el.querySelector('#actionsGamesCount')!.textContent!.trim()).toBe('1 de 7 hoy');
    const syncBtn = el.querySelector<HTMLButtonElement>('#syncBtn')!;
    expect(syncBtn.disabled).toBe(false);
    expect(syncBtn.getAttribute('title')).toMatch(/Ajedrez[\s\S]*manual/);
    const exp = el.querySelector<HTMLAnchorElement>('#actionsGamesExport')!;
    expect(exp.getAttribute('href')).toBe('/api/me/linkedin-games/export.csv');
    expect(exp.hasAttribute('download')).toBe(true);
    http.verify();
  });

  it('shouldOpenGamesRegisterWithTodaysValuesWhenPressed', async () => {
    const el = await mount({});
    el.querySelector<HTMLButtonElement>('#actionsGamesBtn')!.click();
    const req = http.expectOne((r) => r.url === '/api/me/linkedin-games' && r.params.has('date'));
    req.flush({ ok: true, day: { games: { zip: { score: '0:48', avg: '0:55' } } } });
    await tick();
    expect(el.querySelector('#gamesRegister')!.hasAttribute('open')).toBe(true);
    expect(el.querySelector<HTMLInputElement>('#lgReg-zip-score')!.value).toBe('0:48');
    http.verify();
  });

  it('shouldStartSyncAndDisableButtonWhenSyncBtnIsPressed', async () => {
    const el = await mount({});
    const btn = el.querySelector<HTMLButtonElement>('#syncBtn')!;
    btn.click();
    TestBed.tick();
    http.expectOne('/api/me/sync');
    expect(btn.disabled).toBe(true);
    expect(btn.textContent!.trim()).toBe('Iniciando…');
  });

  it('shouldSwitchThemeBetweenAutoLightAndDark', async () => {
    const el = await mount({});
    el.querySelector<HTMLButtonElement>('#theme-dark')!.click();
    await tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    el.querySelector<HTMLButtonElement>('#theme-light')!.click();
    await tick();
    expect(document.documentElement.dataset['theme']).toBe('light');
    el.querySelector<HTMLButtonElement>('#theme-auto')!.click();
    await tick();
    expect(document.documentElement.dataset['theme']).toBeUndefined();
    http.verify();
  });
});
