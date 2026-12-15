import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Course, flag, Section, xpText } from '../../core/courses';
import { list, safe } from '../../core/guard';
import { cefrLabel, Detail, looseFromTo, NA } from './languages.view';

// Port of showCourseDetail (src/dashboard.client.js:306–356) and the "Nivel 2" markup of src/frontend.ts:452–469.

function cefrRows(sections: Section[]) {
  const byLevel = new Map<string, { completed: number; total: number; count: number }>();
  for (const s of sections) {
    const lvl = s.cefrLevel || 'INTRO';
    const e = byLevel.get(lvl) ?? { completed: 0, total: 0, count: 0 };
    e.completed += s.completedUnits || 0; e.total += s.totalUnits || 0; e.count++;
    byLevel.set(lvl, e);
  }
  return [...byLevel].map(([lvl, e]) => ({ key: lvl, label: `Nivel ${lvl} (${e.count} ${e.count === 1 ? 'sección' : 'secciones'})`, units: `${e.completed} / ${e.total} unidades`, width: e.total ? e.completed / e.total * 100 : 0 }));
}

function sectionRows(sections: Section[]) {
  return sections.map((s, i) => ({
    key: (s.sectionId ?? '') + i,
    title: `SECCIÓN ${s.sectionIndex}: ${cefrLabel(s)}`,
    units: `${s.completedUnits ?? 0} / ${s.totalUnits ?? 0} unidades`,
    width: s.totalUnits ? (s.completedUnits || 0) / s.totalUnits * 100 : 0,
    meta: s.lastSeenAt ? 'Última observación: ' + s.lastSeenAt.slice(0, 10) : 'Sin observación registrada',
  }));
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-course-detail',
  template: `
    <div id="langDetailView">
      <div class="mb-sm">
        <button type="button" class="linkbtn muted gr-back" id="btnBackToLanguages" (click)="back.emit()">← Todos los cursos</button>
      </div>
      <div class="card lg-card" id="langCourseDetailCard">
        <div class="lg-detail-head">
          <div>
            <h2 id="langDetailTitle" class="lg-detail-title">@if (head()?.globe) {<svg class="lg-globe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 3v18M3 12h18M5.5 7.5h13M5.5 16.5h13" /></svg>&ngsp;}{{ head()?.title }}</h2>
            <div class="mt-xs muted" id="langDetailSub">{{ head()?.sub }}</div>
            @if (stale()) { <div class="mt-xs"><span class="pill pill-warn" id="langDetailStalePill">{{ stale() }}</span></div> }
          </div>
          <span id="langDetailXpPill" class="pill t-lg fw-7">{{ head()?.xp }}</span>
        </div>
      </div>
      <div class="card lg-card" id="langCefrCard">
        <h2 class="m-0 mb-xs">Unidades curriculares por nivel CEFR</h2>
        <div class="mb-md lg-note">Mide unidades del árbol clasificadas por la fuente bajo cada nivel; no constituye evaluación ni certificación de competencia lingüística.</div>
        <div id="langCefrBody">
          @let c = cefr();
          @if (typeof c === 'string') { <div class="muted">{{ c }}</div> }
          @else {
            @for (r of c; track r.key) {
              <div class="row"><div class="lg-grow">
                <div class="lg-split"><b>{{ r.label }}</b><span><b>{{ r.units }}</b></span></div>
                <div class="mt-xs"><div class="bar"><i class="hist-fill" [style.width.%]="r.width"></i></div></div>
              </div></div>
            } @empty { <div class="muted">Sin información de CEFR</div> }
          }
        </div>
      </div>
      <div class="card">
        <h2>Estructura curricular (secciones)</h2>
        <div id="langSectionsList">
          @let ss = sections();
          @if (typeof ss === 'string') { <div class="muted">{{ ss }}</div> }
          @else {
            @for (s of ss; track s.key) {
              <div class="row row-sec-10"><div class="lg-grow">
                <div class="lg-split"><b>{{ s.title }}</b><span><b>{{ s.units }}</b></span></div>
                <div class="mt-xs"><div class="bar"><i class="hist-fill" [style.width.%]="s.width"></i></div></div>
                <details class="mt-xs"><summary class="lg-note">Detalle de sección</summary>
                  <div class="mt-xs muted">{{ s.meta }}</div>
                </details>
              </div></div>
            } @empty { <div class="muted">Sin secciones registradas</div> }
          }
        </div>
      </div>
    </div>
  `,
})
export class CourseDetailView {
  /** The selected course's detail (undefined while loading, null when the request failed). */
  readonly detail = input.required<Detail>();
  /** The catalogue entry: names the course while its detail loads or when it failed. */
  readonly course = input<Course | undefined>();
  /** "Datos de hace N días" when the last sync is old; the detail is the evidence view, so it says it too. */
  readonly stale = input<string | null>(null);
  readonly back = output<void>();

  protected readonly head = computed(() => {
    const c = this.detail()?.course ?? this.course();
    return c ? safe(() => {
      const f = c.learningLanguage ? flag(c.learningLanguage) : '';
      const globe = f === '🌐';
      return {
        globe,
        title: (f && !globe ? f + ' ' : '') + (c.title || c.courseId),
        sub: looseFromTo(c),
        xp: xpText(c.xp) + ' XP',
      };
    }, null) : null;
  });
  private readonly list = computed(() => { const d = this.detail(); return d === undefined ? '—' : d === null ? NA : list<Section>(d.sections ?? []) ?? NA; });
  protected readonly cefr = computed(() => { const l = this.list(); return typeof l === 'string' ? l : safe(() => cefrRows(l), NA); });
  protected readonly sections = computed(() => { const l = this.list(); return typeof l === 'string' ? l : safe(() => sectionRows(l), NA); });
}
