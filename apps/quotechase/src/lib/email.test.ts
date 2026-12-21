import { describe, expect, test } from "bun:test";
import { Effect } from "effect";
import { renderChaseEmail } from "../../convex/email";

const vars = {
  name: "Alice Anderson",
  job: "Water heater install",
  amount: "$1,200.00",
  date: "2026-12-01",
  closingDate: "2026-12-15",
  acceptLink: "https://quotechase.test/accept/abc",
};

const render = (step: 2 | 7 | 14) => Effect.runSync(renderChaseEmail(step, vars));

describe("renderChaseEmail", () => {
  test("day 2 and 7 use the quote date", () => {
    expect(render(2).body).toContain("sent on 2026-12-01");
    expect(render(7).body).toContain("quote from 2026-12-01");
    expect(render(7).subject).toBe("Still deciding on Water heater install?");
  });

  test("day 14 uses the closing date, not the quote date", () => {
    const day14 = render(14);
    expect(day14.subject).toBe("Closing your quote file on 2026-12-15");
    expect(day14.body).toContain("After 2026-12-15 I close the file");
    expect(day14.body).not.toContain("2026-12-01");
  });

  test("every step fills the accept link and leaves no placeholder", () => {
    for (const step of [2, 7, 14] as const) {
      const { subject, body } = render(step);
      expect(body).toContain("https://quotechase.test/accept/abc");
      expect(`${subject}\n${body}`).not.toContain("{");
    }
  });
});
