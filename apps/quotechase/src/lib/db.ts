import type { QuoteStatus } from "./domain";
import { deriveAcceptToken, randomTokenHex, sha256Hex } from "./crypto";
import { tokenSecret, type Env } from "./env";

export interface Owner {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  resend_api_key: string;
  from_name: string;
  from_email: string;
  created_at: string;
}

export interface Quote {
  id: number;
  owner_id: number;
  name: string;
  email: string;
  amount_cents: number;
  job: string;
  quoted_on: string;
  status: QuoteStatus;
  accept_token_hash: string;
  accept_token_salt: string;
  created_at: string;
}

export interface SendRow {
  id: number;
  quote_id: number;
  step: number;
  resend_id: string;
  sent_at: string;
}

export interface NewQuote {
  name: string;
  email: string;
  amountCents: number;
  job: string;
  quotedOn: string;
}

function nowISO(): string {
  return new Date().toISOString();
}

export async function countOwners(env: Env): Promise<number> {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM owners").first<{ n: number }>();
  return row?.n ?? 0;
}

export async function getOwnerById(env: Env, id: number): Promise<Owner | null> {
  return env.DB.prepare("SELECT * FROM owners WHERE id = ?").bind(id).first<Owner>();
}

export async function getOwnerByEmail(env: Env, email: string): Promise<Owner | null> {
  return env.DB.prepare("SELECT * FROM owners WHERE email = ?").bind(email).first<Owner>();
}

export async function createOwner(
  env: Env,
  input: { email: string; name: string; passwordHash: string },
): Promise<Owner> {
  const result = await env.DB.prepare(
    "INSERT INTO owners (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
  )
    .bind(input.email, input.name, input.passwordHash, nowISO())
    .run();
  const owner = await getOwnerById(env, Number(result.meta.last_row_id));
  if (!owner) throw new Error("Owner insert did not return a row");
  return owner;
}

export async function updateOwnerSettings(
  env: Env,
  ownerId: number,
  settings: { resendApiKey?: string; fromName: string; fromEmail: string },
): Promise<void> {
  if (settings.resendApiKey !== undefined) {
    await env.DB.prepare(
      "UPDATE owners SET resend_api_key = ?, from_name = ?, from_email = ? WHERE id = ?",
    )
      .bind(settings.resendApiKey, settings.fromName, settings.fromEmail, ownerId)
      .run();
  } else {
    await env.DB.prepare("UPDATE owners SET from_name = ?, from_email = ? WHERE id = ?")
      .bind(settings.fromName, settings.fromEmail, ownerId)
      .run();
  }
}

export async function createSession(env: Env, ownerId: number): Promise<string> {
  const token = randomTokenHex(32);
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare(
    "INSERT INTO sessions (id, owner_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
  )
    .bind(token, ownerId, nowISO(), expires)
    .run();
  return token;
}

export async function getSessionOwner(env: Env, token: string): Promise<Owner | null> {
  const row = await env.DB.prepare(
    `SELECT o.* FROM sessions s JOIN owners o ON o.id = s.owner_id
     WHERE s.id = ? AND s.expires_at > ?`,
  )
    .bind(token, nowISO())
    .first<Owner>();
  return row ?? null;
}

export async function deleteSession(env: Env, token: string): Promise<void> {
  await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(token).run();
}

async function mintAcceptToken(env: Env): Promise<{ salt: string; token: string; hash: string }> {
  const salt = randomTokenHex(16);
  const token = await deriveAcceptToken(tokenSecret(env), salt);
  return { salt, token, hash: await sha256Hex(token) };
}

export async function acceptTokenForQuote(env: Env, quote: Quote): Promise<string> {
  return deriveAcceptToken(tokenSecret(env), quote.accept_token_salt);
}

export async function createQuote(
  env: Env,
  ownerId: number,
  input: NewQuote,
): Promise<{ quote: Quote; acceptToken: string }> {
  const minted = await mintAcceptToken(env);
  const result = await env.DB.prepare(
    `INSERT INTO quotes (owner_id, name, email, amount_cents, job, quoted_on, status, accept_token_hash, accept_token_salt, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?)`,
  )
    .bind(
      ownerId,
      input.name,
      input.email,
      input.amountCents,
      input.job,
      input.quotedOn,
      minted.hash,
      minted.salt,
      nowISO(),
    )
    .run();
  const quote = await getQuoteById(env, Number(result.meta.last_row_id));
  if (!quote) throw new Error("Quote insert did not return a row");
  return { quote, acceptToken: minted.token };
}

export async function setAcceptToken(
  env: Env,
  quoteId: number,
  tokenHash: string,
  salt: string,
): Promise<void> {
  await env.DB.prepare(
    "UPDATE quotes SET accept_token_hash = ?, accept_token_salt = ? WHERE id = ?",
  )
    .bind(tokenHash, salt, quoteId)
    .run();
}

export async function regenerateAcceptToken(
  env: Env,
  quoteId: number,
): Promise<{ acceptToken: string }> {
  const minted = await mintAcceptToken(env);
  await setAcceptToken(env, quoteId, minted.hash, minted.salt);
  return { acceptToken: minted.token };
}

export async function getQuoteById(env: Env, id: number): Promise<Quote | null> {
  return env.DB.prepare("SELECT * FROM quotes WHERE id = ?").bind(id).first<Quote>();
}

export async function getQuoteByAcceptHash(env: Env, tokenHash: string): Promise<Quote | null> {
  return env.DB.prepare("SELECT * FROM quotes WHERE accept_token_hash = ?")
    .bind(tokenHash)
    .first<Quote>();
}

export async function listOwnerQuotes(env: Env, ownerId: number): Promise<Quote[]> {
  const { results } = await env.DB.prepare(
    "SELECT * FROM quotes WHERE owner_id = ? ORDER BY amount_cents DESC, quoted_on ASC, id ASC",
  )
    .bind(ownerId)
    .all<Quote>();
  return results;
}

export async function listOpenQuotes(env: Env, ownerId: number): Promise<Quote[]> {
  const { results } = await env.DB.prepare(
    `SELECT * FROM quotes WHERE owner_id = ? AND status = 'open'
     ORDER BY amount_cents DESC, quoted_on ASC, id ASC`,
  )
    .bind(ownerId)
    .all<Quote>();
  return results;
}

export async function totalOpenCents(env: Env, ownerId: number): Promise<number> {
  const row = await env.DB.prepare(
    "SELECT COALESCE(SUM(amount_cents), 0) AS total FROM quotes WHERE owner_id = ? AND status = 'open'",
  )
    .bind(ownerId)
    .first<{ total: number }>();
  return row?.total ?? 0;
}

export async function getSentSteps(env: Env, quoteId: number): Promise<number[]> {
  const { results } = await env.DB.prepare("SELECT step FROM sends WHERE quote_id = ? ORDER BY step")
    .bind(quoteId)
    .all<{ step: number }>();
  return results.map((r) => r.step);
}

export async function listSends(env: Env, quoteId: number): Promise<SendRow[]> {
  const { results } = await env.DB.prepare(
    "SELECT * FROM sends WHERE quote_id = ? ORDER BY step ASC",
  )
    .bind(quoteId)
    .all<SendRow>();
  return results;
}

export async function listAllOwners(env: Env): Promise<Owner[]> {
  const { results } = await env.DB.prepare("SELECT * FROM owners ORDER BY id ASC").all<Owner>();
  return results;
}

export async function listOpenQuotesForOwner(env: Env, ownerId: number): Promise<Quote[]> {
  return listOpenQuotes(env, ownerId);
}

export async function recordSend(
  env: Env,
  quoteId: number,
  step: number,
  resendId: string,
): Promise<void> {
  await env.DB.prepare(
    "INSERT INTO sends (quote_id, step, resend_id, sent_at) VALUES (?, ?, ?, ?)",
  )
    .bind(quoteId, step, resendId, nowISO())
    .run();
}

async function transitionQuote(env: Env, quoteId: number, next: QuoteStatus): Promise<boolean> {
  const result = await env.DB.prepare(
    "UPDATE quotes SET status = ? WHERE id = ? AND status = 'open'",
  )
    .bind(next, quoteId)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function markWon(env: Env, quoteId: number): Promise<boolean> {
  return transitionQuote(env, quoteId, "won");
}

export async function markLost(env: Env, quoteId: number): Promise<boolean> {
  return transitionQuote(env, quoteId, "lost");
}

export async function expireQuote(env: Env, quoteId: number): Promise<boolean> {
  return transitionQuote(env, quoteId, "expired");
}
