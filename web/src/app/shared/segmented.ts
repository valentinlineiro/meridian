import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface Choice { k: string; l: string }

/** One group of mutually exclusive buttons (period, filter, tab). The chosen one is `aria-pressed`: the single way a selection is shown. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-segmented',
  template: `
    <div class="cindex seg" role="group" [attr.id]="groupId()" [attr.aria-label]="label()" (keydown)="onKey($event)">
      @if (caption()) { <span class="muted seg-cap">{{ caption() }}</span> }
      @for (o of options(); track o.k) {
        <button type="button" class="btn btn-g" [attr.id]="idPrefix() ? idPrefix() + o.k : null" [attr.aria-pressed]="value() === o.k" [attr.data-umami-event]="event() || null" [attr.data-chip]="chipGroup() ? chipGroup() + ':' + o.k : null" (click)="picked.emit(o.k)">{{ o.l }}</button>
      }
    </div>
  `,
})
export class Segmented {
  readonly options = input.required<readonly Choice[]>();
  readonly value = input.required<string>();
  readonly label = input.required<string>();
  readonly caption = input('');
  readonly groupId = input<string>();
  readonly idPrefix = input('');
  /** Adds data-chip="group:key" to each button (the hook the matches filters are driven by). */
  readonly chipGroup = input('');
  /** Usage-count event name carried by every button (data-umami-event); the chosen key is not part of it. */
  readonly event = input('');
  readonly picked = output<string>();

  protected onKey(e: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const btns = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button:not([disabled])')];
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0 || !btns.length) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : e.key === 'ArrowRight' ? (i + 1) % btns.length : (i - 1 + btns.length) % btns.length;
    btns[next]!.focus();
  }
}
