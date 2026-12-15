import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Segmented } from './segmented';
import { VerdictPill } from './verdict';
import { verdictFor } from '../core/words';

@Component({
  imports: [Segmented, VerdictPill],
  template: `
    <app-segmented groupId="seg" label="Periodo" caption="Periodo" idPrefix="p-" [options]="opts" [value]="v()" (picked)="v.set($event)" />
    <app-verdict [verdict]="verdict" />
  `,
})
class Host {
  opts = [{ k: 'a', l: 'Uno' }, { k: 'b', l: 'Dos' }];
  v = signal('a');
  verdict = verdictFor({ label: 'deterioro', pending: null });
}

describe('shared pieces', () => {
  let el: HTMLElement;
  let host: Host;
  const tick = async () => { TestBed.tick(); await new Promise((r) => setTimeout(r)); TestBed.tick(); };
  beforeEach(async () => {
    const f = TestBed.createComponent(Host);
    host = f.componentInstance;
    el = f.nativeElement;
    await tick();
  });

  it('shouldMarkOnlyTheChosenButtonAsPressedAndReportAPick', async () => {
    const [a, b] = [...el.querySelectorAll<HTMLButtonElement>('#seg button')];
    expect([a!.getAttribute('aria-pressed'), b!.getAttribute('aria-pressed')]).toEqual(['true', 'false']);
    expect([a!.id, b!.id]).toEqual(['p-a', 'p-b']);
    b!.click(); await tick();
    expect(host.v()).toBe('b');
    expect(el.querySelector('#seg')!.getAttribute('aria-label')).toBe('Periodo');
    expect(el.querySelector('#seg .muted')!.textContent).toBe('Periodo');
  });

  it('shouldGiveEveryVerdictStateAGlyphAndNeverRelyOnColourAlone', async () => {
    const glyph = async (label: string) => { const f = TestBed.createComponent(VerdictPill); f.componentRef.setInput('verdict', verdictFor({ label, pending: null })); await f.whenStable(); return f.nativeElement.textContent.trim(); };
    expect([await glyph('mejora_sostenida'), await glyph('deterioro'), await glyph('estable'), await glyph('otro')]).toEqual(['▲ Mejorando', '▼ Bajando', '▬ Estable', '○ Pocos datos']);
  });

  it('shouldColourTheVerdictPillFromTheVerdict', () => {
    const pill = el.querySelector('app-verdict span')!;
    expect(pill.className).toBe('pill pill-warn');
    expect(pill.textContent).toBe('▼ Bajando');
  });
});
