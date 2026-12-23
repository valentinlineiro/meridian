import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiClient } from '../../core/api-client';
import { GamesQuickEntry } from './games-quick-entry';
import { LOG_NAMES, gameName } from '../../core/words';
import { localToday } from '../../core/format';
import { Cell, dateError, dirtyGames, errorText, FieldCode, isPlayDate, isScore, isTime, maskGuesses, maskTime, plan, toSheet, RowError, Stored, Values } from './games-register.model';

const URL = '/api/me/linkedin-games/day';
const DAY_URL = '/api/me/linkedin-games';
const DRAFT_KEY = 'meridian.gamesRegisterDraft';
interface Saved { game: string; score: string; avg: string | null; status: 'new' | 'changed' | 'same' }
interface Answer { ok: boolean; games: Saved[]; removed: string[] }
interface Rejected { errors?: { game: string; field: FieldCode; reason: string }[] }
const MSG = {
  noAnswer: 'No sabemos si se guardó. Tus tiempos siguen aquí; pulsa Guardar otra vez, no se duplica.',
  offline: 'Sin conexión. Tus tiempos siguen aquí; guarda cuando vuelva la red.',
  failed: 'No pudimos guardar. Tus tiempos siguen aquí; inténtalo de nuevo.',
  same: 'Sin cambios: ya estaba guardado.',
};
const list = (items: string[]) => new Intl.ListFormat('es', { style: 'long', type: 'conjunction' }).format(items);
const scoreWords = (game: string, score: string) => game !== 'pinpoint' ? score : score === 'X' ? 'perdido' : `${score} pista${score === '1' ? '' : 's'}`;
const dayLabel = (iso: string) => isPlayDate(iso) ? new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '';

/**
 * Today's results, one row per game: your time and LinkedIn's average (optional). The same dialog is a bottom sheet on a phone and a panel
 * on a desktop (CSS only). It saves through one structured call (`PUT …/day`): what the sheet touched is set or removed, the rest of the day is kept.
 * The time field is its own reading (see maskTime); what you type survives closing by accident, a lost session and a reload (a draft in this tab).
 * Every game here is scored by TIME and less is better, except Pinpoint (clues used, or X), which is only logged: it has no verdicts.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-games-register',
  imports: [GamesQuickEntry],
  template: `
    <dialog #dlg id="gamesRegister" class="lgreg" [class.lgreg-past]="isPast()" aria-labelledby="lgRegTitle" (cancel)="$event.preventDefault(); requestClose()">
      <form novalidate (submit)="submit($event)">
        <div class="lgreg-head"><h2 id="lgRegTitle" class="m-0">{{ title() }}</h2><button type="button" class="btn btn-g" (click)="requestClose()">Cerrar</button></div>
        <div class="lgreg-date">
          <label for="lgRegDate">Día</label>
          <input id="lgRegDate" type="date" aria-describedby="lgRegDateHint" [value]="date()" [max]="now()" (input)="pickDate($event)" (change)="pickDate($event)">
          @if (isPast()) { <span class="pill pill-warn">Día anterior</span> }
          <p id="lgRegDateHint" class="lgreg-date-hint m-0">Elige otro día para registrar o corregir uno anterior</p>
        </div>
        @if (loadingDay()) {
          <p id="lgRegLoading" class="muted t-sm" role="status">Cargando resultados de ese día…</p>
        }
        @if (isEmptyPastDay()) {
          <p id="lgRegEmptyDay" class="lgreg-note lgreg-empty">Ese día está vacío. Lo que guardes se añade a él.</p>
        }
        <p id="lgRegHelp" class="muted t-sm">Tu tiempo como m:ss, por ejemplo 1:06. Deja vacío el que no hayas jugado; vacía uno guardado para quitarlo. La media de LinkedIn es opcional. En Pinpoint no va un tiempo: las pistas usadas (1 a 5) o X si no lo resolviste.</p>
        @if (activeDay() === null) {
          <p id="lgRegUnread" class="lgreg-note">No pudimos leer lo guardado {{ isToday() ? 'de hoy' : 'de ese día' }}. Lo que escribas se añade o cambia; no se borra nada. <button type="button" class="btn btn-g" (click)="reloadDay()">Volver a leer</button></p>
        }
        @if (restored()) { <p id="lgRegRestored" class="muted t-sm">Recuperamos lo que habías escrito.</p> }
        <div class="lgreg-row muted t-xs" aria-hidden="true"><span></span><span>Tu tiempo</span><span>Media</span></div>
        <div id="lgRegRows" role="group" aria-label="Tiempos de juegos" aria-describedby="lgRegHelp">
          @for (g of games; track g.k) {
            <div class="lgreg-row" [class.lgreg-focus]="focus() === g.k" [attr.data-game]="g.k">
              <span class="fw-7">{{ g.name }}</span>
              @for (f of fields; track f) {
                @if (f === 'avg' && g.k === 'pinpoint') {
                  <span></span>
                } @else if (f === 'avg' && !avgShown(g.k)) {
                  <button type="button" class="linkbtn lgreg-addavg" [id]="'lgReg-' + g.k + '-addavg'" [attr.aria-label]="'Añadir la media de LinkedIn de ' + g.name" (click)="showAvg(g.k)">+ Media</button>
                } @else {
                <input type="text" [attr.inputmode]="g.k === 'pinpoint' ? 'text' : 'numeric'" autocomplete="off" [placeholder]="g.k === 'pinpoint' ? '1-5 o X' : 'm:ss'" [id]="'lgReg-' + g.k + '-' + f"
                  [attr.aria-label]="g.name + (g.k === 'pinpoint' ? ': pistas' : f === 'score' ? ': tu tiempo' : ': media de LinkedIn')"
                  [attr.aria-describedby]="errors()[g.k]?.field === f ? 'lgReg-' + g.k + '-err' : null"
                  [attr.aria-invalid]="errors()[g.k]?.field === f ? 'true' : null"
                  [value]="cell(g.k)[f]" (input)="type(g.k, f, $event)" (blur)="check(g.k, f)">
                }
              }
              @if (removed().has(g.k)) {
                <div class="lgreg-gone-bar"><span class="lgreg-gone muted t-sm">Se quitará al guardar</span><button type="button" class="linkbtn" [attr.aria-label]="'Deshacer: quitar ' + g.name" (click)="undo(g.k)">Deshacer</button></div>
              }
              @if (errors()[g.k]; as e) { <div class="lgreg-err" [id]="'lgReg-' + g.k + '-err'">{{ e.text }}</div> }
            </div>
          }
        </div>
        <details id="lgRegMore" class="mt-md">
          <summary class="muted">Pegar resultados de varios días</summary>
          <app-games-quick-entry (saved)="pasted()" />
        </details>
        <div class="lgreg-actions">
        <div id="lgRegMsg" role="status" class="muted t-sm">{{ message() }}</div>
        @if (midnight()) {
          <div id="lgRegMidnight" class="lgreg-note" role="group" aria-label="Cambio de día">
            <p class="m-0">Ya es {{ dayLabel(now()) }}.</p>
            <button type="button" class="btn btn-p" (click)="send(now())">Guardar en {{ dayLabel(now()) }}</button>
            <button type="button" class="btn btn-g" (click)="send(date())">Guardar en {{ dayLabel(date()) }}</button>
          </div>
        }
        @if (discard()) {
          <div id="lgRegDiscard" class="lgreg-note" role="group" aria-label="Cambios sin guardar">
            <p class="m-0">Tienes cambios sin guardar: {{ dirtyNames() }}.</p>
            <button id="lgRegKeep" type="button" class="btn btn-p" (click)="keepEditing()">Seguir editando</button>
            <button id="lgRegDrop" type="button" class="btn btn-g" (click)="drop()">Descartar cambios</button>
          </div>
        }
        <button id="lgRegSave" data-umami-event="games-save" class="btn btn-p lgreg-save" type="submit" [disabled]="!canSave() || hasErrors()" aria-describedby="lgRegSaveHint">{{ saving() ? 'Guardando…' : hasErrors() ? 'Corrige ' + errorNames() : 'Guardar' }}</button>
        <p id="lgRegSaveHint" class="muted t-sm m-0">{{ canSave() || saving() ? '' : 'Escribe al menos un tiempo.' }}</p>
        </div>
      </form>
    </dialog>
  `,
})
export class GamesRegister {
  /** Today's stored record (a failed request is null: the rows start empty and nothing stored is touched). */
  readonly day = input<Stored | null | undefined>(null);
  private readonly today = computed(() => { const d = this.day(); return d && toSheet(d); });
  /** Results were stored: the page refreshes its summary and shows the note ("Guardado: Zip 0:48. Quitado: Queens."). */
  readonly saved = output<string>();
  /** Which games were set or changed by the save (for the page to show where). */
  readonly savedGames = output<string[]>();
  /** The person asked to read the stored day again. */
  readonly reread = output<void>();

  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dlg = viewChild.required<ElementRef<HTMLDialogElement>>('dlg');
  protected readonly games = Object.keys(LOG_NAMES).map((k) => ({ k, name: gameName(k) }));
  protected readonly keys = this.games.map((g) => g.k);
  protected readonly fields = ['score', 'avg'] as const;
  protected readonly dayLabel = dayLabel;

  /** The date the sheet was opened on, and the currently selected date (today or a past day). */
  protected readonly openedToday = signal(localToday());
  protected readonly date = signal(localToday());
  protected readonly now = signal(localToday());
  protected readonly isToday = computed(() => this.date() === this.openedToday());
  protected readonly isPast = computed(() => { const d = this.date(); return isPlayDate(d) && d < this.now(); });
  protected readonly label = computed(() => dayLabel(this.date()));
  protected readonly title = computed(() => {
    const l = this.label(), f = this.focusName();
    if (this.isToday()) return f ? `${f} · hoy, ${l}` : `Hoy, ${l}`;
    return f ? `${f} · ${l}` : l;
  });
  private readonly pastDay = signal<Stored | null | undefined>(undefined);
  private readonly todayReloaded = signal<Stored | null | undefined>(undefined);
  protected readonly activeDay = computed(() => this.isToday() ? (this.todayReloaded() !== undefined ? this.todayReloaded() : this.today()) : this.pastDay());
  protected readonly isEmptyPastDay = computed(() => {
    const d = this.pastDay();
    return this.isPast() && d != null && Object.keys(d).length === 0;
  });
  private readonly values = signal<Values>({});
  protected readonly removed = signal<ReadonlySet<string>>(new Set());
  protected readonly errors = signal<Record<string, RowError>>({});
  protected readonly message = signal('');
  protected readonly restored = signal(false);
  protected readonly midnight = signal(false);
  protected readonly discard = signal(false);
  private readonly pendingDate = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly loadingDay = signal(false);
  /** The game whose row was tapped (null for "Registrar resultados"): the sheet names it and marks its row. */
  protected readonly focus = signal<string | null>(null);
  protected readonly focusName = computed(() => { const k = this.focus(); return k ? gameName(k) : ''; });
  /** Games whose average field was asked for; one with a stored or typed average is shown without asking. */
  private readonly avgAsked = signal<ReadonlySet<string>>(new Set());
  protected avgShown(k: string): boolean { return this.avgAsked().has(k) || !!this.cell(k).avg; }
  protected showAvg(k: string): void {
    this.avgAsked.update((s) => new Set(s).add(k));
    setTimeout(() => this.dlg().nativeElement.querySelector<HTMLElement>(`#lgReg-${k}-avg`)?.focus());
  }
  protected readonly errorNames = computed(() => list(this.keys.filter((k) => this.errors()[k]).map(gameName)));
  protected readonly hasErrors = computed(() => Object.keys(this.errors()).length > 0);
  private readonly isOpen = signal(false);
  private listening = false;

  constructor() {
    // The stored day arrived (or was read again) while the sheet is open on today: fill the rows still empty, never over what was typed.
    effect(() => {
      const d = this.today();
      if (d && untracked(this.isOpen) && untracked(this.isToday)) untracked(() => this.values.update((all) => Object.fromEntries(this.keys.map((k) => {
        const c = all[k] ?? { score: '', avg: '' };
        return [k, !c.score && !c.avg && d[k] && !this.removed().has(k) ? { score: d[k]!.score ?? '', avg: d[k]!.avg ?? '' } : c];
      }))));
    });
  }

  protected readonly dateErr = computed(() => dateError(this.date(), this.now()));
  protected cell(k: string): Cell { return this.values()[k] ?? { score: '', avg: '' }; }
  protected readonly canSave = computed(() => !this.saving() && (!!this.dateErr() || this.removed().size > 0 || this.keys.some((k) => this.cell(k).score || this.cell(k).avg)));
  private readonly dirty = computed(() => dirtyGames(this.values(), this.removed(), this.activeDay(), this.keys));
  protected readonly dirtyNames = computed(() => list(this.dirty().map(gameName)));

  private fillFrom(d: Stored): void {
    this.values.set(Object.fromEntries(this.keys.map((k) => [k, { score: d[k]?.score ?? '', avg: d[k]?.avg ?? '' }])));
  }

  /** Opens with what is stored for today, or with the draft kept from a closed or interrupted sheet. */
  open(game?: string): void {
    const today = localToday();
    const d = this.today() ?? {};
    this.openedToday.set(today);
    this.date.set(today);
    this.now.set(today);
    this.pastDay.set(undefined);
    this.todayReloaded.set(undefined);
    this.fillFrom(d);
    this.removed.set(new Set());
    this.avgAsked.set(new Set());
    this.errors.set({});
    this.message.set('');
    this.midnight.set(false);
    this.discard.set(false);
    this.pendingDate.set(null);
    const draft = readDraft();
    const restorePast = !!draft && isPlayDate(draft.date) && draft.date !== today;
    this.restored.set(!!draft && isPlayDate(draft.date));
    if (draft && draft.date === today) { this.values.set({ ...this.values(), ...draft.values }); this.removed.set(new Set(draft.removed)); }
    else if (restorePast) {
      this.date.set(draft.date);
      this.fillFrom({});
      this.values.set({ ...this.values(), ...draft.values });
      this.removed.set(new Set(draft.removed));
      this.loadDay(draft.date);
    }
    const el = this.dlg().nativeElement;
    this.isOpen.set(true);
    if (!this.listening) { this.listening = true; el.addEventListener('click', (e) => { if (e.target === el) this.requestClose(); }); } // a tap on the backdrop
    if (!el.open) { if (el.showModal) el.showModal(); else el.setAttribute('open', ''); }
    this.focus.set(game && this.keys.includes(game) ? game : null);
    const first = game && this.keys.includes(game) ? game : this.keys.find((k) => !this.values()[k]?.score); // typing starts at once: the keypad opens on the asked game, else on the first empty time
    if (first) el.querySelector<HTMLElement>(`#lgReg-${first}-score`)?.focus();
  }
  /** True when a draft for any valid date is waiting: the host reopens the sheet after a login redirect or a reload. */
  static hasDraft(): boolean { const d = readDraft(); return !!d && isPlayDate(d.date); }

  protected requestClose(): void {
    if (this.saving()) return;
    if (!this.dateErr() && this.dirty().length) { this.pendingDate.set(null); this.discard.set(true); setTimeout(() => this.dlg().nativeElement.querySelector<HTMLElement>('#lgRegKeep')?.focus()); return; }
    this.finish();
  }
  protected keepEditing(): void { this.discard.set(false); this.pendingDate.set(null); }
  protected drop(): void {
    const next = this.pendingDate();
    if (next !== null) {
      this.pendingDate.set(null);
      this.discard.set(false);
      clearDraft();
      this.switchDate(next);
      return;
    }
    this.finish();
  }
  private finish(): void {
    clearDraft();
    this.isOpen.set(false);
    this.discard.set(false);
    this.pendingDate.set(null);
    const el = this.dlg().nativeElement;
    if (el.close) el.close(); else el.removeAttribute('open');
  }
  protected pasted(): void { this.finish(); this.saved.emit('Guardado.'); }

  protected pickDate(e: Event): void {
    const el = e.target as HTMLInputElement;
    const d = el.value;
    if (d === this.date()) return;
    if (!this.dateErr() && this.dirty().length) {
      el.value = this.date();
      this.pendingDate.set(d);
      this.discard.set(true);
      setTimeout(() => this.dlg().nativeElement.querySelector<HTMLElement>('#lgRegKeep')?.focus());
      return;
    }
    this.switchDate(d);
  }

  private switchDate(d: string): void {
    this.date.set(d);
    this.midnight.set(false);
    this.discard.set(false);
    this.pendingDate.set(null);
    this.errors.set({});
    this.restored.set(false);
    const err = dateError(d, localToday());
    if (err) { this.message.set(err); return; }
    this.message.set('');
    this.removed.set(new Set());
    this.avgAsked.set(new Set());
    const draft = readDraft();
    const hasDraft = !!draft && draft.date === d;
    if (this.isToday()) {
      this.loadingDay.set(false);
      this.pastDay.set(undefined);
    this.todayReloaded.set(undefined);
      this.fillFrom(this.today() ?? {});
      if (hasDraft) { this.values.set({ ...this.values(), ...draft.values }); this.removed.set(new Set(draft.removed)); this.restored.set(true); }
    } else {
      this.pastDay.set(undefined);
    this.todayReloaded.set(undefined);
      this.fillFrom({});
      if (hasDraft) { this.values.set({ ...this.values(), ...draft.values }); this.removed.set(new Set(draft.removed)); this.restored.set(true); }
      this.loadDay(d);
    }
  }

  protected reloadDay(): void {
    this.loadDay(this.date());
  }

  private loadDay(date: string): void {
    this.loadingDay.set(true);
    this.api.get<{ day?: { games?: Stored }; games?: Stored }>(DAY_URL, { date }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        if (this.date() !== date || !this.isOpen()) return;
        this.loadingDay.set(false);
        const g = res?.day?.games ?? res?.games;
        const stored: Stored = g && typeof g === 'object' && !Array.isArray(g) ? toSheet(g) : {};
        if (this.isToday()) this.todayReloaded.set(stored);
        else this.pastDay.set(stored);
        // Merge non-destructively: never overwrite anything the user already typed while the fetch was in flight.
        this.values.update((all) => Object.fromEntries(this.keys.map((k) => {
          const c = all[k] ?? { score: '', avg: '' };
          return [k, !c.score && !c.avg && stored[k] && !this.removed().has(k) ? { score: stored[k]!.score ?? '', avg: stored[k]!.avg ?? '' } : c];
        })));
      },
      error: () => {
        if (this.date() !== date || !this.isOpen()) return;
        this.loadingDay.set(false);
        if (this.isToday()) this.todayReloaded.set(null);
        else this.pastDay.set(null);
      },
    });
  }

  protected type(k: string, f: keyof Cell, e: Event): void {
    const el = e.target as HTMLInputElement;
    const raw = el.value;
    const pos = el.selectionStart;
    const atEnd = pos === null || pos === raw.length;
    const v = k === 'pinpoint' ? maskGuesses(raw) : maskTime(raw);
    el.value = v;
    if (atEnd || v !== raw) el.setSelectionRange?.(v.length, v.length);
    this.values.update((all) => ({ ...all, [k]: { ...this.cell(k), [f]: v } }));
    if (f === 'score' && !v && this.activeDay()?.[k]) this.removed.update((s) => new Set(s).add(k)); // emptying a stored time marks the game for removal, while keeping the input mounted
    else if (f === 'score' && v && this.removed().has(k)) this.removed.update((s) => { const n = new Set(s); n.delete(k); return n; });
    this.touched(k);
  }
  /** A finished field that is not a time ("9:99") says so as soon as you leave it, not only when you press Guardar. */
  protected check(k: string, f: keyof Cell): void {
    const v = this.cell(k)[f];
    if (v && !(f === 'score' ? isScore(k, v) : isTime(v))) this.errors.update((all) => ({ ...all, [k]: { field: f, text: errorText(f, v, '', k) } }));
  }
  protected undo(k: string): void {
    const had = this.activeDay()?.[k];
    this.removed.update((s) => { const n = new Set(s); n.delete(k); return n; });
    this.values.update((all) => ({ ...all, [k]: { score: had?.score ?? '', avg: had?.avg ?? '' } }));
    this.touched(k);
    this.message.set(`${gameName(k)}: se mantiene`);
  }
  private touched(k: string): void {
    this.errors.update(({ [k]: _, ...rest }) => rest);
    if (!this.message().endsWith('se mantiene')) this.message.set('');
    this.restored.set(false);
    if (isPlayDate(this.date())) {
      if (this.dirty().length) writeDraft({ date: this.date(), values: this.values(), removed: [...this.removed()] });
      else clearDraft();
    }
  }

  protected submit(e: Event): void {
    e.preventDefault();
    if (!this.canSave()) return;
    const err = dateError(this.date(), localToday());
    if (err) { this.message.set(err); return; }
    const p = plan(this.values(), this.removed(), this.activeDay(), this.keys);
    if (Object.keys(p.errors).length) { this.rejected(p.errors); return; }
    if (this.isToday() && localToday() !== this.openedToday()) { this.now.set(localToday()); this.midnight.set(true); return; }
    this.send(this.date());
  }

  protected send(date: string): void {
    this.midnight.set(false);
    const p = plan(this.values(), this.removed(), this.activeDay(), this.keys);
    this.date.set(date);
    this.saving.set(true);
    this.message.set('');
    this.api.put<Answer>(URL, { date, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, set: p.set, remove: p.remove }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (r) => {
        this.saving.set(false);
        const changed = r.games.filter((g) => g.status !== 'same');
        if (!changed.length && !r.removed.length) { this.message.set(MSG.same); return; }
        this.finish();
        this.savedGames.emit(changed.map((g) => g.game));
        this.saved.emit([
          changed.length ? `Guardado: ${list(changed.map((g) => `${gameName(g.game)} ${scoreWords(g.game, g.score)}`))}.` : '',
          r.removed.length ? `Quitado: ${list(r.removed.map(gameName))}.` : '',
        ].filter(Boolean).join(' '));
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const body = err instanceof HttpErrorResponse && err.status === 422 ? (err.error as Rejected) : null;
        if (body?.errors?.length) {
          this.rejected(Object.fromEntries(body.errors.map((x) => [x.game, { field: x.field, text: errorText(x.field, this.cell(x.game)[x.field === 'avg' ? 'avg' : 'score'], x.reason, x.game) }])));
        } else if (typeof navigator !== 'undefined' && navigator.onLine === false) this.message.set(MSG.offline);
        else this.message.set(err instanceof HttpErrorResponse && err.status >= 400 ? MSG.failed : MSG.noAnswer); // no status: timeout or dropped connection
      },
    });
  }

  private rejected(errors: Record<string, RowError>): void {
    this.errors.set(errors);
    const bad = this.keys.filter((k) => errors[k]);
    this.message.set(`Revisa: ${list(bad.map(gameName))}.`);
    const first = bad[0];
    if (first) setTimeout(() => this.dlg().nativeElement.querySelector<HTMLElement>(`#lgReg-${first}-${errors[first]!.field === 'avg' ? 'avg' : 'score'}`)?.focus());
  }
}

interface Draft { date: string; values: Values; removed: string[] }
function readDraft(): Draft | null {
  try { return JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Draft | null; } catch { return null; }
}
function writeDraft(d: Draft): void { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* storage blocked: the sheet works without a draft */ } }
function clearDraft(): void { try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* as above */ } }
