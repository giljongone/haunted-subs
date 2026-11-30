// FR-126: spirits resurrected from the graveyard reassemble from bones when the ledger next shows them.
const risen = new Map<string, number>();
const FRESH_MS = 90_000;

export function markRisen(id: string): void {
  risen.set(id, Date.now());
}

/** Ids resurrected in the last 90 seconds; each is handed out once. */
export function takeRisen(): string[] {
  return take(risen);
}

// FR-129: a freshly summoned spirit rises from a candle-lit pentagram when the ledger next shows it.
const summoned = new Map<string, number>();
export function markSummoned(id: string): void {
  summoned.set(id, Date.now());
}
export function takeSummoned(): string[] {
  return take(summoned);
}

function take(from: Map<string, number>): string[] {
  const now = Date.now();
  const ids = [...from.entries()].filter(([, t]) => now - t < FRESH_MS).map(([id]) => id);
  from.clear();
  return ids;
}
