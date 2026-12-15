import { TestBed } from '@angular/core/testing';
import { THEME_STORAGE_KEY, ThemeService } from './theme.service';

describe('ThemeService', () => {
  beforeEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    delete document.documentElement.dataset['theme'];
  });

  afterEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    delete document.documentElement.dataset['theme'];
  });

  it('shouldDefaultToAutoWithNoDataThemeAttribute', () => {
    const svc = TestBed.inject(ThemeService);
    expect(svc.mode()).toBe('auto');
    expect(document.documentElement.dataset['theme']).toBeUndefined();
  });

  it('shouldApplyAndPersistExplicitDarkAndLightModes', () => {
    const svc = TestBed.inject(ThemeService);
    svc.set('dark');
    expect(svc.mode()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    svc.set('light');
    expect(svc.mode()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    svc.set('auto');
    expect(svc.mode()).toBe('auto');
    expect(document.documentElement.dataset['theme']).toBeUndefined();
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('shouldRestoreSavedThemeOnInit', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    const svc = TestBed.inject(ThemeService);
    expect(svc.mode()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});
