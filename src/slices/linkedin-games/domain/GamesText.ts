import type { GameKey } from "./LinkedinGames.ts";

export interface ParsedEntry { line: number; date: string; game: GameKey; score: string; avg: string | null }
// field says which part of the line is wrong ("line" when the whole line is not understood), so the sheet can use its own sentence.
export interface LineError { line: number; text: string; reason: string; field: "game" | "score" | "avg" | "date" | "line" }

// The one place to teach the parser a game. Pinpoint is not here on purpose: this format (and the CSV) carries seconds, and it is
// scored by clues (contract L11).
const ALIASES: Record<string, GameKey> = {
  p: "patches", patches: "patches", w: "wend", wend: "wend", s: "mini_sudoku", sudoku: "mini_sudoku", minisudoku: "mini_sudoku",
  z: "zip", zip: "zip", q: "queens", queens: "queens", t: "tango", tango: "tango",
  c: "crossclimb", cross: "crossclimb", crossclimb: "crossclimb", sb: "sumbreak", sumbreak: "sumbreak",
};
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[\s_-]+/g, "");
const gameOf = (s: string): GameKey | undefined => ALIASES[norm(s)];

const SECONDS = /^\d{1,4}$/;
const CLOCK = /^\d{1,2}:[0-5]\d$/;
/** Seconds or M:SS in, M:SS out (the form the domain stores and validates); null when it is neither. */
const clock = (t: string): string | null =>
  CLOCK.test(t) ? t : SECONDS.test(t) && Number(t) <= 5999 ? `${Math.floor(Number(t) / 60)}:${String(Number(t) % 60).padStart(2, "0")}` : null;

const SHORT = /^([A-Za-zÀ-ÿ_][A-Za-zÀ-ÿ_ -]*?)[\s,;|:]+(\d{1,2}:[0-5]\d|\d{1,4})(?:[\s,;|]+(\d{1,2}:[0-5]\d|\d{1,4}))?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const DELIMS = ["\t", "|", ";", ","];
const MARKDOWN_RULE = /^[\s|:-]+$/;

/** Cells of one table line. Comma and semicolon honour CSV quoting ("a, b", "" for a quote); tab and pipe never contain either. */
function cells(line: string, delim: string): string[] {
  const body = delim === "|" ? line.replace(/^\||\|$/g, "") : line;
  if (delim === "\t" || delim === "|") return body.split(delim).map((x) => x.trim());
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]!;
    if (quoted && ch === '"' && body[i + 1] === '"') { cell += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === delim && !quoted) { out.push(cell.trim()); cell = ""; }
    else cell += ch;
  }
  out.push(cell.trim());
  return out;
}

const minusDays = (date: string, n: number): string => new Date(Date.parse(`${date}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);

/**
 * Free text the owner types (`Z, 6, 12`, one game per line, optional `ayer` / `2026-11-08` date lines) or a pasted table with
 * Fecha / Juego / Mi_seg / Media_seg columns (CSV, TSV or Markdown). Never throws: what it cannot read comes back as a line error.
 */
export function parseGamesText(text: string, today: string): { entries: ParsedEntry[]; errors: LineError[] } {
  const entries: ParsedEntry[] = [];
  const errors: LineError[] = [];
  let date = today;
  let table: { delim: string; fecha: number; juego: number; mi: number; media: number } | null = null;

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const t = raw.trim();
    if (!t) return;
    const fail = (reason: string, field: LineError["field"] = "line") => errors.push({ line, text: t, reason, field });
    // avgRaw is what was written (null / "" when nothing was): an omitted average is fine, one that is given must be a valid time.
    const push = (d: string, g: string, scoreRaw: string, avgRaw: string | null) => {
      const game = gameOf(g);
      if (!game) return fail(`juego desconocido «${g}»`, "game");
      const score = clock(scoreRaw);
      if (score === null) return fail(`mis segundos no válidos («${scoreRaw}»)`, "score");
      const given = avgRaw !== null && avgRaw !== "";
      const avg = given ? clock(avgRaw) : null;
      if (given && avg === null) return fail(`media no válida («${avgRaw}»)`, "avg");
      entries.push({ line, date: d, game, score, avg });
    };

    if (table) {
      if (MARKDOWN_RULE.test(t) && t.includes("-")) return;
      const c = cells(t, table.delim);
      const d = /^(\d{4}-\d{2}-\d{2})(?:[ T].*)?$/.exec(c[table.fecha] ?? "")?.[1];
      if (!d) return fail("fecha no válida (se espera AAAA-MM-DD)", "date");
      return push(d, c[table.juego] ?? "", c[table.mi] ?? "", c[table.media] ?? null);
    }

    const delim = DELIMS.find((x) => t.includes(x));
    if (delim) {
      const head = cells(t, delim).map((x) => norm(x));
      const at = (...names: string[]) => head.findIndex((h) => names.includes(h));
      if (at("fecha") >= 0 && at("juego") >= 0 && at("miseg", "mi") >= 0) {
        table = { delim, fecha: at("fecha"), juego: at("juego"), mi: at("miseg", "mi"), media: at("mediaseg", "media") };
        return;
      }
    }

    if (ISO_DATE.test(t)) { date = t; return; }
    const word = norm(t);
    if (word === "hoy") { date = today; return; }
    if (word === "ayer") { date = minusDays(today, 1); return; }

    const m = SHORT.exec(t);
    if (!m) return fail("no se entiende la línea (esperaba «juego, mis segundos, media»)");
    push(date, m[1]!, m[2]!, m[3] ?? null);
  });

  return { entries, errors };
}
