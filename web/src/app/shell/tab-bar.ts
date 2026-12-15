import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { currentSection } from './section';

/**
 * Mobile bottom tab bar: 4 read-only consultation tabs + 1 dedicated Acciones tab (Registrar Games, Sincronizar, Configuración, Salir).
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-tab-bar',
  imports: [RouterLink],
  template: `
    <nav class="tabbar" aria-label="Secciones">
      <a class="tab" routerLink="/overview" [class.active]="current() === 'overview'" [attr.aria-current]="current() === 'overview' ? 'page' : null">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>Hoy</a>
      <a class="tab" routerLink="/chess" [class.active]="current() === 'chess'" [attr.aria-current]="current() === 'chess' ? 'page' : null">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 9h18M3 15h18M9 3v18M15 3v18" /></svg>Ajedrez</a>
      <a class="tab" routerLink="/languages" [class.active]="current() === 'languages'" [attr.aria-current]="current() === 'languages' ? 'page' : null">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18" /></svg>Idiomas</a>
      <a class="tab" routerLink="/games" [class.active]="current() === 'games'" [attr.aria-current]="current() === 'games' ? 'page' : null">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5" /><rect x="13" y="3" width="8" height="8" rx="1.5" /><rect x="3" y="13" width="8" height="8" rx="1.5" /><rect x="13" y="13" width="8" height="8" rx="1.5" /></svg>Games</a>
      <a class="tab" routerLink="/actions" [class.active]="current() === 'actions' || current() === 'settings'" [attr.aria-current]="current() === 'actions' ? 'page' : null">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>Acciones</a>
    </nav>
  `,
})
export class TabBar {
  private readonly section = currentSection();
  protected readonly current = computed(() => (this.section() === 'profile' ? 'chess' : this.section()));
}
