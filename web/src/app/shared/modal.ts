import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, Injector, input, OnDestroy, output } from '@angular/core';

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]';

/**
 * The one modal shell: backdrop, dialog semantics, Escape / backdrop click to dismiss, Tab trapped inside, focus goes to
 * `initialFocus` on open and back to whoever had it on close. Parents render it inside an `@if`, so it only exists while open.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-modal',
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events -- Escape is handled on the document -->
    <div class="modal" role="dialog" aria-modal="true" [attr.id]="modalId()" [attr.aria-labelledby]="labelledby()"
         (click)="$event.target === $event.currentTarget && dismissed.emit()">
      <div [class]="'card gamecard ' + cardClass()"><ng-content /></div>
    </div>
  `,
})
export class Modal implements OnDestroy {
  readonly modalId = input<string>();
  readonly labelledby = input.required<string>();
  readonly initialFocus = input.required<string>();
  readonly cardClass = input('');
  readonly dismissed = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly opener = document.activeElement as HTMLElement | null;
  private readonly prevOverflow = document.body.style.overflow;
  private readonly inerted: HTMLElement[] = [];

  constructor() {
    document.body.style.overflow = 'hidden';
    afterNextRender(() => {
      for (const sel of ['header', '.shell', 'app-tab-bar']) {
        const el = document.querySelector<HTMLElement>(sel);
        if (el && !el.contains(this.host) && !el.hasAttribute('inert')) {
          el.setAttribute('inert', '');
          this.inerted.push(el);
        }
      }
      this.host.querySelector<HTMLElement>(this.initialFocus())?.focus();
    }, { injector: inject(Injector) });
  }

  ngOnDestroy(): void {
    document.body.style.overflow = this.prevOverflow;
    for (const el of this.inerted) el.removeAttribute('inert');
    this.opener?.focus?.();
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') this.dismissed.emit();
    else if (e.key === 'Tab') {
      const f = [...this.host.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.tabIndex >= 0);
      e.preventDefault(); // nothing focusable: Tab still must not leave the dialog
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      f[e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1)].focus();
    }
  }
}
