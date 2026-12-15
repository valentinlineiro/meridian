import { ApplicationRef, ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { catchError, finalize, of } from 'rxjs';
import { ApiClient } from '../../core/api-client';
import { localToday } from '../../core/format';
import { SyncService } from '../../core/sync.service';
import { ThemeMode, ThemeService } from '../../core/theme.service';
import { GamesRegister } from '../../shared/games-register/games-register';
import { Choice, Segmented } from '../../shared/segmented';
import { GAME_NAMES } from '../../core/words';

interface DayResp { day?: { games?: Record<string, { score?: string | null; avg?: string | null }> } }

const THEME_OPTIONS: readonly Choice[] = [
  { k: 'auto', l: 'Automático' },
  { k: 'light', l: 'Claro' },
  { k: 'dark', l: 'Oscuro' },
];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-actions',
  imports: [GamesRegister, Segmented],
  template: `
    <section id="actionsTab">
      <div class="stub-head">
        <h1 class="page-title m-0">Acciones</h1>
        <p class="muted t-sm m-0">Registro manual, sincronización y apariencia</p>
      </div>

      <div class="grid2">
        <article class="hc card" id="actionsGamesCard">
          <div class="hc-h">
            <h2>Registrar Games</h2>
            <span class="pill" id="actionsGamesCount">{{ countLabel() }}</span>
          </div>
          <p class="hc-line">Anota o corrige tus tiempos de hoy en LinkedIn Games.</p>
          <div class="hc-act mt-xs">
            <button id="actionsGamesBtn" data-umami-event="overview-games-register" type="button" [disabled]="opening()"
              [class]="'btn ' + (doneCount() === 0 ? 'btn-p' : 'btn-g')" (click)="openRegister()">{{ opening() ? 'Abriendo…' : allDone() ? 'Editar Games de hoy' : 'Registrar Games' }}</button>
            @if (draftWaiting()) {
              <button id="actionsDraftResume" type="button" class="btn btn-g" (click)="draftWaiting.set(false); openRegister()">Continuar borrador</button>
            }
          </div>
          @if (note()) { <p id="actionsGamesNote" class="muted hc-sub m-0" role="status">{{ note() }}</p> }
          <a class="hc-go" id="actionsGamesExport" data-umami-event="games-export" href="/api/me/linkedin-games/export.csv" download>Descargar historial (CSV) ›</a>
        </article>

        <article class="hc card" id="actionsSyncCard">
          <div class="hc-h">
            <h2>Sincronizar</h2>
          </div>
          <p class="hc-line">Actualiza tus partidas de Ajedrez y el nivel de tus cursos de Idiomas.</p>
          <div class="hc-act mt-xs">
            <button id="syncBtn" type="button" class="btn btn-g" [disabled]="sync.busy()"
              title="Sincroniza Ajedrez e Idiomas. Games es registro manual." (click)="sync.start()">{{ sync.lastSyncLabel() }}</button>
          </div>
          @if (sync.note(); as sn) { <p class="muted hc-sub m-0" role="status">{{ sn }}</p> }
        </article>
      </div>

      <article class="card mt-md" id="themeCard">
        <h2 class="mb-xs">Apariencia</h2>
        <p class="muted t-sm m-0">«Automático» sigue el tema del sistema; también puedes fijar modo claro u oscuro en este dispositivo.</p>
        <app-segmented groupId="themeSeg" label="Tema" idPrefix="theme-" [options]="themeOptions" [value]="theme.mode()" (picked)="setTheme($event)" />
      </article>

      <div class="mt-md mobile-only">
        <form class="m-0" method="post" action="/logout"><button class="btn btn-g" type="submit">Salir</button></form>
      </div>

      <app-games-register [day]="day()" (saved)="saved($event)" />
    </section>
  `,
})
export class Actions {
  private readonly api = inject(ApiClient);
  private readonly app = inject(ApplicationRef);
  protected readonly sync = inject(SyncService);
  protected readonly theme = inject(ThemeService);
  protected readonly themeOptions = THEME_OPTIONS;
  private readonly reg = viewChild.required(GamesRegister);

  private readonly totalGames = Object.keys(GAME_NAMES).length;
  private readonly todayRes = rxResource<DayResp | null, unknown>({
    stream: () => this.api.get<DayResp>('/api/me/linkedin-games', { date: localToday() }).pipe(catchError(() => of(null))),
  });

  protected readonly doneCount = computed(() => {
    const g = this.todayRes.value()?.day?.games;
    if (!g) return 0;
    return Object.values(g).filter((v) => v && v.score != null && String(v.score).trim() !== '').length;
  });
  protected readonly allDone = computed(() => this.doneCount() >= this.totalGames);
  protected readonly countLabel = computed(() => {
    if (this.todayRes.isLoading() && !this.todayRes.hasValue()) return 'Cargando…';
    return `${this.doneCount()} de ${this.totalGames} hoy`;
  });

  protected readonly day = signal<Record<string, { score?: string | null; avg?: string | null }> | null>(null);
  protected readonly note = signal('');
  protected readonly opening = signal(false);
  protected readonly draftWaiting = signal(GamesRegister.hasDraft());

  protected setTheme(mode: string): void {
    this.theme.set(mode as ThemeMode);
  }

  protected openRegister(): void {
    if (this.opening()) return;
    this.opening.set(true);
    this.api.get<DayResp>('/api/me/linkedin-games', { date: localToday() })
      .pipe(finalize(() => this.opening.set(false)))
      .subscribe({
        next: (r) => this.show(r.day?.games ?? {}),
        error: () => this.show(null),
      });
  }

  private show(day: Record<string, { score?: string | null; avg?: string | null }> | null): void {
    this.day.set(day);
    this.app.tick();
    this.reg().open();
  }

  protected saved(note: string): void {
    this.note.set(note);
    this.draftWaiting.set(false);
    this.todayRes.reload();
  }
}
