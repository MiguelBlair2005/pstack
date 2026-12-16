import { describe, expect, test } from "bun:test";
import {
  addDays,
  closingDate,
  evaluateQuote,
  formatCents,
  parseAmountToCents,
} from "./domain";

const QUOTED = "2026-12-01";

describe("evaluateQuote", () => {
  test("nothing due before day 2", () => {
    expect(
      evaluateQuote({ today: "2026-12-01", quotedOn: QUOTED, status: "open", sentSteps: [] }),
    ).toEqual({ dueSteps: [], expired: false });
    expect(
      evaluateQuote({ today: "2026-12-02", quotedOn: QUOTED, status: "open", sentSteps: [] }),
    ).toEqual({ dueSteps: [], expired: false });
  });

  test("day 2 due at quoted_on plus 2", () => {
    expect(
      evaluateQuote({ today: addDays(QUOTED, 2), quotedOn: QUOTED, status: "open", sentSteps: [] }),
    ).toEqual({ dueSteps: [2], expired: false });
  });

  test("stepwise: day 7 due only after day 2 recorded, day 14 only after day 7 recorded", () => {
    const at10 = addDays(QUOTED, 10);
    expect(
      evaluateQuote({ today: at10, quotedOn: QUOTED, status: "open", sentSteps: [] }).dueSteps,
    ).toEqual([2, 7]);
    expect(
      evaluateQuote({ today: at10, quotedOn: QUOTED, status: "open", sentSteps: [2] }).dueSteps,
    ).toEqual([7]);
    expect(
      evaluateQuote({ today: at10, quotedOn: QUOTED, status: "open", sentSteps: [2, 7] }).dueSteps,
    ).toEqual([]);
    const at14 = addDays(QUOTED, 14);
    expect(
      evaluateQuote({ today: at14, quotedOn: QUOTED, status: "open", sentSteps: [2, 7] }).dueSteps,
    ).toEqual([14]);
  });

  test("sent steps are never due again", () => {
    expect(
      evaluateQuote({ today: addDays(QUOTED, 3), quotedOn: QUOTED, status: "open", sentSteps: [2] }),
    ).toEqual({ dueSteps: [], expired: false });
  });

  test("won, lost, and expired are never due", () => {
    for (const status of ["won", "lost", "expired"] as const) {
      const result = evaluateQuote({
        today: addDays(QUOTED, 20),
        quotedOn: QUOTED,
        status,
        sentSteps: [],
      });
      expect(result.dueSteps).toEqual([]);
    }
    expect(
      evaluateQuote({ today: addDays(QUOTED, 20), quotedOn: QUOTED, status: "expired", sentSteps: [2, 7, 14] }).expired,
    ).toBe(true);
  });

  test("expiry after day 14 send, only past quoted_on plus 14", () => {
    expect(
      evaluateQuote({ today: addDays(QUOTED, 14), quotedOn: QUOTED, status: "open", sentSteps: [2, 7, 14] }),
    ).toEqual({ dueSteps: [], expired: false });
    expect(
      evaluateQuote({ today: addDays(QUOTED, 15), quotedOn: QUOTED, status: "open", sentSteps: [2, 7, 14] }),
    ).toEqual({ dueSteps: [], expired: true });
  });

  test("day 14 still due past day 14 when not yet sent, then expires next pass", () => {
    expect(
      evaluateQuote({ today: addDays(QUOTED, 15), quotedOn: QUOTED, status: "open", sentSteps: [2, 7] }),
    ).toEqual({ dueSteps: [14], expired: false });
  });

  test("future quoted_on has nothing due", () => {
    expect(
      evaluateQuote({ today: QUOTED, quotedOn: addDays(QUOTED, 1), status: "open", sentSteps: [] }),
    ).toEqual({ dueSteps: [], expired: false });
  });
});

describe("money and dates", () => {
  test("parseAmountToCents", () => {
    expect(parseAmountToCents("1200")).toBe(120000);
    expect(parseAmountToCents("1200.5")).toBe(120050);
    expect(parseAmountToCents("$1,200.50")).toBe(120050);
    expect(parseAmountToCents("abc")).toBeNull();
    expect(parseAmountToCents("-5")).toBeNull();
    expect(parseAmountToCents("12.345")).toBeNull();
  });

  test("formatCents", () => {
    expect(formatCents(120050)).toBe("$1,200.50");
    expect(formatCents(0)).toBe("$0.00");
  });

  test("closingDate is quoted_on plus 14 days", () => {
    expect(closingDate(QUOTED)).toBe("2026-12-15");
  });
});
