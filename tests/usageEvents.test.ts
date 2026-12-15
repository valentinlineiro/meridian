import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Keep-cut Umami events on active interactive flows: a dropped attribute would read as "unused".
const TAGGED: Record<string, string[]> = {
  "features/overview/overview.html": ['data-umami-event="overview-games-register"'],
  "features/chess/chess.html": ['data-umami-event="chess-games-open"'],
  "features/chess/components/matches-table.ts": ["'chess-game-open'"],
  "features/games/games.html": ['data-umami-event="games-open"', 'data-umami-event="games-export"'],
  "features/languages/languages.html": ['data-umami-event="languages-course-open"'],
  "shared/games-register/games-register.ts": ['data-umami-event="games-save"'],
};

describe("usage events", () => {
  it.each(Object.entries(TAGGED))("shouldCarryItsEventsWhenReading %s", (file, needles) => {
    const source = readFileSync(`web/src/app/${file}`, "utf8");
    for (const needle of needles) expect(source).toContain(needle);
  });
});
