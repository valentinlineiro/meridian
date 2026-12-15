import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { routes } from '../app.routes';
import { BROWSER_LOCATION } from '../core/api-client';
import { TabBar } from './tab-bar';

describe('TabBar', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: BROWSER_LOCATION, useValue: { pathname: '/', search: '', href: '', reload: () => {} } },
      ],
    });
  });

  const render = async (url: string) => {
    const fixture = TestBed.createComponent(TabBar);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const tabs = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.tabbar .tab')];
  const label = (e: HTMLElement) => e.textContent!.trim();

  it('shouldShowFiveDirectLinksAndNoMoreSheet', async () => {
    const el = await render('/overview');
    expect(tabs(el).map(label)).toEqual(['Hoy', 'Ajedrez', 'Idiomas', 'Games', 'Acciones']);
    expect(tabs(el).map((t) => t.getAttribute('href'))).toEqual(['/overview', '/chess', '/languages', '/games', '/actions']);
    expect(el.querySelector('nav')!.getAttribute('aria-label')).toBe('Secciones');
    expect(el.querySelector('#moreSheet')).toBeNull();
    expect(el.querySelector('.sheet')).toBeNull();
  });

  it.each([
    ['/overview', 'Hoy'],
    ['/chess', 'Ajedrez'],
    ['/profile', 'Ajedrez'],
    ['/languages/DUOLINGO_ES', 'Idiomas'],
    ['/games/queens', 'Games'],
    ['/actions', 'Acciones'],
  ])('shouldMarkTheCurrentSectionAsThePageWhen %s', async (url, name) => {
    const el = await render(url);
    const current = tabs(el).filter((t) => t.getAttribute('aria-current') === 'page');
    expect(current.map(label)).toEqual([name]);
    expect(tabs(el).filter((t) => t.classList.contains('active')).map(label)).toEqual([name]);
  });

  it('shouldRedirectSettingsToAccionesAndMarkItCurrent', async () => {
    const el = await render('/settings');
    expect(tabs(el).filter((t) => t.classList.contains('active')).map(label)).toEqual(['Acciones']);
    expect(tabs(el).filter((t) => t.getAttribute('aria-current') === 'page').map(label)).toEqual(['Acciones']);
  });
});
