import { describe, expect, test } from "bun:test";
import { MAX_IMPORT_ROWS, parseQuotesCsv } from "./csv";

const HEADER = "name,email,amount,job,date";

describe("parseQuotesCsv", () => {
  test("parses a good row and reports a bad row", () => {
    const result = parseQuotesCsv(
      `${HEADER}\nEve Evans,eve@example.com,750.25,Garage door repair,2026-12-18\nBad Row,not-an-email,abc,,2026-13-40`,
    );
    expect(result.quotes).toEqual([
      { name: "Eve Evans", email: "eve@example.com", amountCents: 75025, job: "Garage door repair", quotedOn: "2026-12-18" },
    ]);
    expect(result.errors.length).toBe(1);
    expect(result.errors[0]).toContain("Row 3");
    expect(result.errors[0]).toContain("not-an-email");
  });

  test("handles quoted cells with commas and escaped quotes", () => {
    const result = parseQuotesCsv(
      `${HEADER}\n"Doe, Jane",jane@example.com,"1,200.50","Fix ""the"" sink",2026-12-01`,
    );
    expect(result.quotes[0].name).toBe("Doe, Jane");
    expect(result.quotes[0].amountCents).toBe(120050);
    expect(result.quotes[0].job).toBe('Fix "the" sink');
  });

  test("a quoted cell with newlines imports as one quote", () => {
    const result = parseQuotesCsv(
      `${HEADER}\n"Jane Doe",jane@example.com,900.00,"Replace the pump.\nSecond floor closet.",2026-12-02`,
    );
    expect(result.quotes.length).toBe(1);
    expect(result.quotes[0].job).toBe("Replace the pump.\nSecond floor closet.");
    expect(result.errors).toEqual([]);
  });

  test("a missing header column imports nothing", () => {
    const result = parseQuotesCsv("name,email,amount\nA,a@example.com,1");
    expect(result.quotes).toEqual([]);
    expect(result.errors.join(" ")).toContain("Missing required column");
  });

  test("caps rows at MAX_IMPORT_ROWS inside one mutation", () => {
    const rows = Array.from(
      { length: MAX_IMPORT_ROWS + 3 },
      (_, i) => `Customer ${i},c${i}@example.com,10.00,Job ${i},2026-12-01`,
    );
    const result = parseQuotesCsv([HEADER, ...rows].join("\n"));
    expect(result.quotes.length).toBe(MAX_IMPORT_ROWS);
    expect(result.errors.join(" ")).toContain(`Import stops at ${MAX_IMPORT_ROWS} rows`);
  });
});
