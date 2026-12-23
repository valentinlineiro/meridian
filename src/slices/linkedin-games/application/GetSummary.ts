import { NotFoundError } from "../../../application/errors.ts";
import { assertPlayDate } from "../domain/LinkedinGames.ts";
import { summarize, type Summary } from "../domain/GameStats.ts";
import type { DayRecordStore } from "../ports/DayRecordStore.ts";
import type { OwnerLookup } from "../ports/OwnerLookup.ts";

// Pinpoint has no time statistics: the page only lists its last results, newest first.
export interface PinpointResult { date: string; guesses: number; lost: boolean }
const PINPOINT_SHOWN = 5;

export class GetSummary {
  constructor(private readonly owners: OwnerLookup, private readonly days: DayRecordStore) {}

  async execute(q: { ownerEmail: string; today: string }): Promise<Summary & { pinpoint: PinpointResult[] }> {
    const today = assertPlayDate(q.today);
    const ownerId = await this.owners.resolveOwnerId(q.ownerEmail);
    if (!ownerId) throw new NotFoundError("no owner account");
    const days = await this.days.all(ownerId); // ascending by date
    const pinpoint = days.flatMap((d) => {
      const p = d.games.pinpoint as { guesses?: unknown; lost?: unknown } | null | undefined;
      return typeof p?.guesses === "number" ? [{ date: d.date, guesses: p.guesses, lost: p.lost === true }] : [];
    }).slice(-PINPOINT_SHOWN).reverse();
    return { ...summarize(days, today), pinpoint };
  }
}
