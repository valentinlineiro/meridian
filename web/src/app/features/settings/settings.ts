import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiClient } from '../../core/api-client';
import { ThemeMode, ThemeService } from '../../core/theme.service';
import { ErrorBlock } from '../../shared/error-block';
import { Choice, Segmented } from '../../shared/segmented';

const THEME_OPTIONS: readonly Choice[] = [
  { k: 'auto', l: 'Automático' },
  { k: 'light', l: 'Claro' },
  { k: 'dark', l: 'Oscuro' },
];

const URL = '/api/me/settings';
const LOAD_ERROR = 'No se pudo cargar la configuración.';
const SAVE_ERROR = 'No se pudo guardar el objetivo. Inténtalo de nuevo.';
const SAVE_NET_ERROR = 'Sin conexión. Comprueba la red e inténtalo de nuevo.';
interface Reply { ok?: boolean; error?: string; dailyGoalXp?: unknown }

/** Port of src/settingsPage.ts (daily XP goal). Empty = no goal. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-settings',
  imports: [ErrorBlock, Segmented],
  template: `
    <h1 class="page-title">Configuración</h1>
    @if (loadFailed()) {
      <app-error-block class="block mb-md" [message]="loadError" [loading]="loading()" [again]="retried()" (retry)="retryLoad()" />
    }
    <section class="card" [attr.aria-busy]="loading() || null">
      <h2 class="mb-xs">Objetivo diario</h2>
      <div class="muted">XP que quieres conseguir cada día en Idiomas (se muestra en Idiomas y Hoy). Lo defines tú: no se toma del dato que reporta Duolingo. Vacío = sin objetivo.</div>
      <div class="goal-field">
        <label for="goalInput" class="muted">XP por día</label>
        <input id="goalInput" type="number" min="1" max="10000" step="1" inputmode="numeric" placeholder="sin objetivo"
          [disabled]="initialLoading()" [attr.aria-invalid]="statusError() || null" aria-describedby="goalStatus"
          [value]="goal()" (input)="onInput($event)">
        <button id="goalSave" data-umami-event="goal-save" type="button" class="btn btn-p" [disabled]="saving() || loadFailed() || initialLoading() || !dirty()" (click)="save()">Guardar</button>
        <span id="goalStatus" [class]="statusError() ? 'field-error m-0' : 'muted'" role="status">{{ status() }}</span>
      </div>
    </section>
    <section class="card mt-md" id="themeCard">
      <h2 class="mb-xs">Apariencia</h2>
      <div class="muted">«Automático» sigue el tema del sistema; también puedes fijar modo claro u oscuro en este dispositivo.</div>
      <app-segmented groupId="themeSeg" label="Tema" idPrefix="theme-" [options]="themeOptions" [value]="theme.mode()" (picked)="setTheme($event)" />
    </section>
  `,
})
export class Settings {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly theme = inject(ThemeService);
  protected readonly themeOptions = THEME_OPTIONS;
  protected setTheme(mode: string): void { this.theme.set(mode as ThemeMode); }
  protected readonly loadError = LOAD_ERROR;
  protected readonly goal = signal('');
  private readonly savedGoal = signal('');
  protected readonly dirty = computed(() => this.goal().trim() !== this.savedGoal() || this.badInput());
  private readonly badInput = signal(false);
  protected readonly status = signal('');
  protected readonly saving = signal(false);
  protected readonly loading = signal(false);
  protected readonly initialLoading = signal(true);
  protected readonly statusError = signal(false);
  protected readonly retried = signal(false);
  // The stored goal is unknown after a failed load: Save is off so an empty field cannot silently delete it.
  protected readonly loadFailed = signal(false);
  private bad = false;
  protected touched = false; // the user typed (or saved): a late load answer must not overwrite it

  constructor() {
    this.load();
  }

  protected retryLoad(): void {
    this.retried.set(true);
    this.load();
  }

  private load(): void {
    this.loading.set(true);
    if (this.initialLoading()) this.status.set('Cargando…');
    this.api.get<Reply | null>(URL).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (b) => {
        this.loading.set(false);
        this.initialLoading.set(false);
        this.loadFailed.set(false);
        this.statusError.set(false);
        this.status.set('');
        const loaded = typeof b?.dailyGoalXp === 'number' ? String(b.dailyGoalXp) : '';
        this.savedGoal.set(loaded);
        if (!this.touched) this.goal.set(loaded);
      },
      error: () => {
        this.loading.set(false);
        this.initialLoading.set(false);
        this.loadFailed.set(true);
        this.statusError.set(true);
        this.status.set(LOAD_ERROR);
      },
    });
  }

  protected save(): void {
    if (this.saving() || this.initialLoading()) return;
    const raw = this.goal().trim();
    const value = raw === '' ? null : Number(raw);
    if (this.bad || (value !== null && !(Number.isInteger(value) && value >= 1 && value <= 10000))) {
      this.statusError.set(true);
      this.status.set('Introduce un entero entre 1 y 10000, o déjalo vacío.');
      return;
    }
    this.touched = true;
    this.statusError.set(false);
    this.status.set('Guardando…');
    this.saving.set(true);
    this.api.put<Reply | null>(URL, { dailyGoalXp: value }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (b) => {
        this.saving.set(false);
        if (!b?.ok) { this.statusError.set(true); this.status.set(SAVE_ERROR); return; }
        this.statusError.set(false);
        const stored = b.dailyGoalXp == null ? '' : String(b.dailyGoalXp);
        this.savedGoal.set(stored);
        this.goal.set(stored);
        this.status.set(b.dailyGoalXp == null ? 'Objetivo eliminado.' : 'Guardado.');
      },
      error: (e: unknown) => {
        this.saving.set(false);
        this.statusError.set(true);
        this.status.set(e instanceof HttpErrorResponse && e.status === 0 ? SAVE_NET_ERROR : SAVE_ERROR);
      },
    });
  }

  protected onInput(e: Event): void {
    const el = e.target as HTMLInputElement;
    this.touched = true;
    this.statusError.set(false);
    this.bad = el.validity.badInput; // a type=number field reports unparsable text (e.g. "1e") as '' — that is not "sin objetivo"
    this.badInput.set(this.bad);
    this.goal.set(el.value);
  }
}
