import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { currentSection } from './section';

// Desktop sidebar: clear separation between Consultation and Editing/Actions.
const GROUPS = [
  { label: 'Consulta', items: [{ path: 'overview', label: 'Hoy' }, { path: 'chess', label: 'Ajedrez' }, { path: 'languages', label: 'Idiomas' }, { path: 'games', label: 'Games' }] },
  { label: 'Edición', items: [{ path: 'actions', label: 'Acciones' }] },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nav[app-side-nav]',
  imports: [RouterLink, RouterLinkActive],
  host: { class: 'side', 'aria-label': 'Secciones' },
  template: `
    <div class="side-menu" id="sideMenu">
      @for (group of groups; track group.label) {
        <div class="side-group" [id]="'sideGroup' + $index">{{ group.label }}</div>
        <ul [attr.aria-labelledby]="'sideGroup' + $index">
          @for (item of group.items; track item.path) {
            @let on = item.path === (section() === 'profile' ? 'chess' : section());
            <li><a class="side-item" [routerLink]="'/' + item.path" [class.active]="on" [attr.aria-current]="on ? 'page' : null">{{ item.label }}</a></li>
          }
        </ul>
      }
      <div class="side-group">Cuenta</div>
      <a class="side-item" routerLink="/settings" routerLinkActive="active" ariaCurrentWhenActive="page">Configuración</a>
      <form class="logout-form" method="post" action="/logout"><button class="side-item muted" type="submit">Salir</button></form>
    </div>
  `,
})
export class SideNav {
  protected readonly groups = GROUPS;
  protected readonly section = currentSection();
}
