import { Effect } from "effect";

export type QuoteStatus = "open" | "won" | "lost" | "expired";
export type Step = 2 | 7 | 14;

export const STEPS: Step[] = [2, 7, 14];

export interface QuoteEvalInput {
  today: string;
  quotedOn: string;
  status: QuoteStatus;
  sentSteps: readonly number[];
}

export interface QuoteEval {
  dueSteps: Step[];
  expired: boolean;
}

export class InvalidDateError {
  readonly _tag = "InvalidDateError";
  constructor(readonly message: string) {}
}

const DAY_MS = 86_400_000;

export function isISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseISODate(value);
  return date !== null && toISODate(date) === value;
}

export function parseISODate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function addDays(iso: string, days: number): Effect.Effect<string, InvalidDateError> {
  return Effect.gen(function* () {
    const date = parseISODate(iso);
    if (!date) return yield* Effect.fail(new InvalidDateError(`Invalid ISO date: ${iso}`));
    return toISODate(new Date(date.getTime() + days * DAY_MS));
  });
}

export function diffDays(
  fromIso: string,
  toIso: string,
): Effect.Effect<number, InvalidDateError> {
  return Effect.gen(function* () {
    const from = parseISODate(fromIso);
    const to = parseISODate(toIso);
    if (!from || !to) {
      return yield* Effect.fail(new InvalidDateError(`Invalid ISO date range: ${fromIso} -> ${toIso}`));
    }
    return Math.round((to.getTime() - from.getTime()) / DAY_MS);
  });
}

export function closingDate(quotedOn: string): Effect.Effect<string, InvalidDateError> {
  return addDays(quotedOn, 14);
}

export function evaluateQuote(input: QuoteEvalInput): Effect.Effect<QuoteEval, InvalidDateError> {
  return Effect.gen(function* () {
    if (input.status !== "open") {
      return { dueSteps: [] as Step[], expired: input.status === "expired" };
    }
    const days = yield* diffDays(input.quotedOn, input.today);
    if (days < 0) return { dueSteps: [] as Step[], expired: false };

    const sent = new Set(input.sentSteps);
    if (sent.has(14) && days > 14) {
      return { dueSteps: [] as Step[], expired: true };
    }
    const dueSteps = STEPS.filter((step) => days >= step && !sent.has(step));
    return { dueSteps, expired: false };
  });
}

export function parseAmountToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/^\$/, "").replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [dollars, fraction = ""] = cleaned.split(".");
  const cents = Number(dollars) * 100 + Number((fraction + "00").slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatCents(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function isValidEmail(raw: string): boolean {
  const value = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}
