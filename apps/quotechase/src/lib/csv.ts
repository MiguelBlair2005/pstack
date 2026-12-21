import { isISODate, isValidEmail, parseAmountToCents, type QuoteStatus } from "./domain";

export interface NewQuote {
  name: string;
  email: string;
  amountCents: number;
  job: string;
  quotedOn: string;
}

export interface CsvResult {
  quotes: NewQuote[];
  errors: string[];
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

const ALIASES: Record<string, string[]> = {
  name: ["name", "customer", "customer_name"],
  email: ["email", "customer_email"],
  amount: ["amount", "quote_amount"],
  job: ["job", "job_description", "description"],
  date: ["date", "quoted_on", "quote_date"],
};

// The import runs as one Convex mutation, which caps reads and writes per
// transaction. 500 rows stays well inside the limits with room for the send log.
export const MAX_IMPORT_ROWS = 500;

export function parseQuotesCsv(text: string): CsvResult {
  const errors: string[] = [];
  const quotes: NewQuote[] = [];
  const lines = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line, index, arr) => !(index === arr.length - 1 && line.trim() === ""));
  if (lines.length === 0) {
    return { quotes, errors: ["CSV is empty. A header row is required."] };
  }
  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const columnFor: Record<string, number> = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    const index = headers.findIndex((h) => names.includes(h));
    if (index === -1) errors.push(`Missing required column: ${names.join(" or ")}`);
    else columnFor[field] = index;
  }
  if (errors.length > 0) return { quotes, errors };

  for (let i = 1; i < lines.length; i++) {
    const rowNumber = i + 1;
    if (lines[i].trim() === "") continue;
    const cells = splitCsvLine(lines[i]);
    const value = (field: string) => cells[columnFor[field]] ?? "";
    const name = value("name");
    const email = value("email");
    const amountRaw = value("amount");
    const job = value("job");
    const date = value("date");
    const rowErrors: string[] = [];
    if (!name) rowErrors.push("name is required");
    if (!isValidEmail(email)) rowErrors.push(`email "${email}" is not valid`);
    const amountCents = parseAmountToCents(amountRaw);
    if (amountCents === null) rowErrors.push(`amount "${amountRaw}" is not a valid amount`);
    if (!job) rowErrors.push("job is required");
    if (!isISODate(date)) rowErrors.push(`date "${date}" must be YYYY-MM-DD`);
    if (rowErrors.length > 0) {
      errors.push(`Row ${rowNumber}: ${rowErrors.join("; ")}`);
      continue;
    }
    if (quotes.length >= MAX_IMPORT_ROWS) {
      errors.push(`Import stops at ${MAX_IMPORT_ROWS} rows. Split the file and import the rest.`);
      break;
    }
    quotes.push({ name, email, amountCents: amountCents as number, job, quotedOn: date });
  }
  return { quotes, errors };
}

export type { QuoteStatus };
