import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, input, signal } from '@angular/core';
import { ErrorBlock } from '../../../shared/error-block';
import { Segmented } from '../../../shared/segmented';
import { formatMatchDate } from '../../../core/format';
import { es, fmt, Openings } from '../chess.model';
import { FilterGroup, MatchesService, MatchRow } from '../services/matches.service';

const SEGMENTS: Record<string, string> = { noisy_neural: 'Noisy Neural', neural: 'Neural', blended: 'Blended', stockfish: 'Stockfish', pvp: 'PvP' };
const ENDS: Record<string, string> = { checkmate: 'Mate', disconnection: 'Desconexión', stalemate: 'Ahogado', repetition: 'Repetición', resignation: 'Rendición', insufficient_material: 'Material insuficiente', timeout: 'Tiempo', fifty_moves: '50 jugadas' };
const PHASES: Record<string, string> = { opening: 'Aper.', middlegame: 'Medio', endgame: 'Final' };
const COLORS: Record<string, string> = { white: 'Blancas', black: 'Negras' };

// pillResult/pillType/pillEnd/pillSegment (src/dashboard.client.js:1306–1331)
function result(raw: string | null | undefined) {
  const r = (raw || '').toLowerCase();
  if (r.includes('win') || r === 'won') return { cls: 'pill pill-win', label: 'Victoria' };
  if (r.includes('los') || r.includes('defeat')) return { cls: 'pill pill-loss', label: 'Derrota' };
  if (r.includes('draw') || r.includes('tie')) return { cls: 'pill pill-draw', label: 'Tablas' };
  return { cls: 'pill', label: r || '—' };
}
function end(c: string | null | undefined, mate: string | null | undefined) {
  if (!c || c === 'unknown') return { label: '—', dim: true };
  if (c === 'checkmate' && mate) return { label: 'Mate · ' + String(mate).replace(/^Mate (del |con )?/, ''), dim: false };
  return { label: ENDS[c] || c, dim: false };
}
function rowView(m: MatchRow) {
  const t = String(m.opponent_type || '').toLowerCase();
  const seg = m.opponent_segment && m.opponent_segment !== 'unknown' ? SEGMENTS[m.opponent_segment] || m.opponent_segment : '';
  const at = m.played_at ? new Date(m.played_at * 1000) : m.first_seen_at ? new Date(m.first_seen_at) : null;
  return {
    id: m.ply_count != null && m.match_id ? m.match_id : null, // only a game with stored moves opens in the viewer
    date: formatMatchDate(m.played_at, m.first_seen_at),
    fullDate: at ? at.toLocaleString('es-ES') : null,
    // Duolingo sends no name for bots: the segment is then the label (shown once), and a dash only when there is neither.
    // Named PvP rows omit the redundant "PvP" sub-pill because the Tipo column already shows PvP.
    opp: m.opponent_name ? m.opponent_name + (seg && seg !== 'PvP' ? ' ' : '') : seg || '—', named: !!m.opponent_name, seg: m.opponent_name && seg !== 'PvP' ? seg : '',
    type: t === 'bot' ? 'Bot' : t === 'pvp' ? 'PvP' : t || '—', pvp: t === 'pvp',
    opening: m.opening_family_label && m.opening_family !== 'unclassified' ? m.opening_family_label : '',
    phase: m.phase_key && m.phase_key !== 'unknown' ? PHASES[m.phase_key] || m.phase_key : '',
    elo: fmt(m.opponent_elo),
    color: COLORS[m.user_color ?? ''] || m.user_color || '—',
    res: result(m.result || m.outcome),
    end: end(m.end_condition, m.mate_type_label),
    reviewed: m.reviewed ? '✓' : '',
  };
}

const CHIPS: { group: FilterGroup; label: string; options: { k: string; l: string }[] }[] = [
  { group: 'type', label: 'Rival', options: [{ k: '', l: 'Todos' }, { k: 'bot', l: 'Bots' }, { k: 'pvp', l: 'PvP' }] },
  { group: 'result', label: 'Resultado', options: [{ k: '', l: 'Todos' }, { k: 'win', l: 'Victorias' }, { k: 'loss', l: 'Derrotas' }, { k: 'draw', l: 'Tablas' }] },
  { group: 'color', label: 'Color', options: [{ k: '', l: 'Todos' }, { k: 'white', l: 'Blancas' }, { k: 'black', l: 'Negras' }] },
];

/** The "Partidas" card: chips, the expanded filters, the table and its pager. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-matches-table',
  imports: [ErrorBlock, Segmented],
  template: `
    @let f = m.filters();
    <div class="matches-head">
      <h2 id="chessMatchesSubtitle">{{ subtitle() }}</h2>
      @if (m.compact()) {
        <button class="btn btn-g btn-sm matches-expand" type="button" id="btnAllMatches" (click)="expand()">Ver historial completo</button>
      }
    </div>
    @if (m.compact()) {
      <button type="button" class="btn btn-g filters-toggle" id="btnFilters" aria-controls="matchChips" [attr.aria-expanded]="chipsOpen()" (click)="chipsOpen.set(!chipsOpen())">Filtros<span class="muted"> · {{ chipSummary() }}</span></button>
    }
    <div class="filters" id="matchChips" [class.chips-open]="chipsOpen() || !m.compact()">
      @for (c of chips; track c.group) {
        <app-segmented [label]="c.label" [caption]="c.label" [chipGroup]="c.group" [options]="c.options" [value]="f[c.group]" (picked)="m.setFilter(c.group, $event)" />
      }
      @if (m.compact() && hasFilters()) {
        <button class="linkbtn t-sm" type="button" (click)="clear()">Limpiar</button>
      }
    </div>
    @if (!m.compact()) {
      <div class="filters" id="matchFilters">
        <input id="q" aria-label="Buscar rival" placeholder="Buscar rival" [value]="f.q" (input)="m.onSearch(val($event))">
        <button class="btn btn-g" type="button" (click)="clear()">Limpiar filtros</button>
        <a class="btn btn-g" href="/api/export/matches.csv" data-umami-event="chess-export-csv" download>Exportar CSV</a>
      </div>
      <details class="more-filters mt-xs" [open]="hasSecondaryFilters()">
        <summary class="dsum">Más filtros</summary>
        <div class="filters mt-xs">
          <select id="fOpp" aria-label="Rival" (change)="m.setFilter('opp', val($event))"><option value="" [selected]="f.opp === ''">Rival: Todos</option><option value="bot" [selected]="f.opp === 'bot'">Bots: Todos</option>
            @for (s of segments; track s[0]) { <option [value]="'seg:' + s[0]" [selected]="f.opp === 'seg:' + s[0]">{{ s[1] }}</option> }</select>
          <input id="fMin" aria-label="ELO mínimo del rival" placeholder="ELO mín" inputmode="numeric" size="6" [value]="f.min" [attr.aria-invalid]="m.eloInvalid() || null" [attr.aria-describedby]="m.eloInvalid() ? 'eloErr' : null" (blur)="m.setBound('min', val($event))" (keydown.enter)="m.setBound('min', val($event))"><input id="fMax" aria-label="ELO máximo del rival" placeholder="ELO máx" inputmode="numeric" size="6" [value]="f.max" [attr.aria-invalid]="m.eloInvalid() || null" [attr.aria-describedby]="m.eloInvalid() ? 'eloErr' : null" (blur)="m.setBound('max', val($event))" (keydown.enter)="m.setBound('max', val($event))">
          <select id="fEnd" aria-label="Fin de la partida" (change)="m.setFilter('end', val($event))"><option value="" [selected]="f.end === ''">Fin: Todos</option>
            @for (e of ends; track e[0]) { <option [value]="e[0]" [selected]="f.end === e[0]">{{ e[1] }}</option> }</select>
          <select id="fPhase" aria-label="Fase" (change)="m.setFilter('phase', val($event))"><option value="" [selected]="f.phase === ''">Fase: Todas</option>
            @for (p of phases; track p[0]) { <option [value]="p[0]" [selected]="f.phase === p[0]">{{ p[1] }}</option> }</select>
          <select id="fOpening" aria-label="Apertura" (change)="m.setFilter('opening', val($event))"><option value="" [selected]="f.opening === ''">Apertura: Todas</option>
            @for (g of openingGroups(); track g.label) {
              <optgroup [label]="g.label">@for (o of g.items; track o.key) { <option [value]="o.key" [selected]="f.opening === o.key">{{ o.label }}</option> }</optgroup>
            }</select>
        </div>
      </details>
      <div id="eloErr" class="field-error" role="status">{{ m.eloInvalid() ? 'ELO mín no puede ser mayor que ELO máx.' : '' }}</div>
    }
    <table class="tbl" role="table"><thead><tr role="row"><th role="columnheader">Fecha</th><th role="columnheader">Rival</th><th role="columnheader">Tipo</th>@if (showElo()) {<th role="columnheader">ELO</th>}<th role="columnheader">Color</th><th role="columnheader">Resultado</th>@if (showEnd()) {<th role="columnheader">Fin</th>}<th role="columnheader">Rev.</th></tr></thead>
      <tbody id="mb">
        @for (r of rows(); track (r.id ?? r.date + r.opp)) {
          <tr role="row" [class.gamerow]="!!r.id" [attr.data-umami-event]="r.id ? 'chess-game-open' : null" [attr.title]="r.id ? 'Ver partida' : null" (click)="r.id && m.open(r.id)">
            <td role="cell" data-l="Fecha" [attr.title]="r.fullDate">{{ r.date }}</td>
            <td role="cell" data-l="Rival">@if (r.id) {<button type="button" class="rowbtn" [attr.aria-label]="(r.named ? 'Ver partida vs ' + r.opp : 'Ver partida') + ', ' + r.date" (click)="$event.stopPropagation(); m.open(r.id)">{{ r.opp }}</button><span class="chev" aria-hidden="true">›</span>} @else {{{ r.opp }}}@if (r.seg) {<span class="pill pill-sub">{{ r.seg }}</span>}</td>
            <td role="cell" data-l="Tipo"><span class="pill" [class.pill-info]="r.pvp">{{ r.type }}</span>@if (r.opening) {<span class="pill pill-sub">{{ r.opening }}</span>}@if (r.phase) {<span class="pill pill-sub">{{ r.phase }}</span>}</td>
            @if (showElo()) {<td role="cell" data-l="ELO">{{ r.elo }}</td>}
            <td role="cell" data-l="Color">{{ r.color }}</td>
            <td role="cell" data-l="Resultado"><span [class]="r.res.cls">{{ r.res.label }}</span></td>
            @if (showEnd()) {<td role="cell" data-l="Fin">@if (!r.end.dim) {<span class="pill">{{ r.end.label }}</span>}</td>}
            <td role="cell" data-l="Rev.">{{ r.reviewed }}</td>
          </tr>
        }
      </tbody></table>
    @if (m.failed()) { <app-error-block id="empty" role="status" message="No pudimos cargar las partidas." [loading]="m.loading()" (retry)="m.retry()" /> }
    @else if (empty(); as e) { <div id="empty" class="empty">{{ e }}@if (hasFilters()) { <button class="btn btn-g" type="button" (click)="clear()">Limpiar filtros</button> }</div> }
    @if (!m.compact()) {
      <div class="pager" id="matchPager"><button class="btn btn-g" type="button" id="prev" [disabled]="m.failed() || m.offset() === 0" (click)="m.page(-1)">‹ Anterior</button><span class="muted" id="mc" role="status" aria-live="polite">{{ counter() }}</span><button class="btn btn-g" type="button" id="next" [disabled]="m.failed() || m.offset() + m.pageSize() >= m.total()" (click)="m.page(1)">Siguiente ›</button></div>
    } @else {
      <div class="flex-row mt-md">
        <a class="btn btn-g" href="/api/export/matches.csv" data-umami-event="chess-export-csv" download>Exportar CSV</a>
      </div>
    }
  `,
})
export class MatchesTable {
  protected readonly m = inject(MatchesService);
  readonly openings = input<Openings | null>(null);

  protected readonly chips = CHIPS;
  protected readonly segments = Object.entries(SEGMENTS);
  // every ending the table shows can be listed; the filter has room for the whole word, the pill does not
  protected readonly ends = Object.entries(ENDS);
  protected readonly phases = [['opening', 'Apertura'], ['middlegame', 'Medio juego'], ['endgame', 'Final']];

  protected readonly rows = computed(() => this.m.rows().map(rowView));
  /** Most games are against bots, which carry no ELO: a column of dashes says nothing, so it shows only when a row has a value. */
  protected readonly showElo = computed(() => this.rows().some((r) => r.elo !== '—'));
  /** Omit the Fin column when no visible row carries an end condition. */
  protected readonly showEnd = computed(() => this.rows().some((r) => !r.end.dim));
  /** On a phone the three chip groups sit behind one «Filtros» button; this says which are active. */
  protected readonly chipsOpen = signal(false);
  protected readonly chipSummary = computed(() => {
    const f = this.m.filters();
    const on = CHIPS.map((c) => c.options.find((o) => o.k !== '' && o.k === f[c.group])?.l).filter(Boolean);
    return on.length ? on.join(' · ') : 'sin filtros';
  });
  protected readonly openingGroups = computed(() => {
    const op = this.openings();
    return ([['Blancas', op?.white], ['Negras', op?.black]] as const)
      .map(([label, items]) => ({ label, items: (Array.isArray(items) ? items : []).map((i) => ({ key: i.key, label: i.label || i.name || i.key })) }))
      .filter((g) => g.items.length);
  });
  protected readonly subtitle = computed(() => !this.m.compact() ? 'Todas las partidas (50 por página)'
    : this.m.rows().length ? `Partidas recientes (${Math.min(10, this.m.rows().length)} mostradas)` : 'Partidas recientes');
  // A failed request is said as such, never as an empty list.
  protected readonly hasFilters = computed(() => Object.values(this.m.filters()).some((v) => v !== '') || this.m.missedOnly());
  protected readonly hasSecondaryFilters = computed(() => {
    const f = this.m.filters();
    return !!(f.opp || f.min || f.max || f.end || f.phase || f.opening);
  });
  protected readonly empty = computed(() => this.m.loaded() && !this.m.rows().length ? (this.hasFilters() ? 'Sin partidas con esos filtros.' : 'Sin partidas todavía') : '');
  protected readonly counter = computed(() => {
    if (this.m.failed()) return '—';
    if (!this.m.loaded()) return '';
    const off = this.m.offset();
    return this.m.total() ? `${off + 1}–${off + this.m.rows().length} de ${es(this.m.total())}` : '0 partidas';
  });

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  constructor() { this.m.want(); }

  /** The button leaves the page when the full list opens, so focus goes to the first filter. */
  protected expand(): void {
    this.m.showAll();
    afterNextRender(() => this.host.querySelector<HTMLElement>('#q')?.focus(), { injector: this.injector });
  }

  protected clear(): void {
    this.m.clear();
    afterNextRender(() => this.host.querySelector<HTMLElement>('[data-chip^="type:"]')?.focus(), { injector: this.injector });
  }

  protected val(e: Event): string { return (e.target as HTMLInputElement | HTMLSelectElement).value; }
}
