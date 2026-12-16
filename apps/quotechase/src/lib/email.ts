import { closingDate, formatCents, type Step } from "./domain";
import type { Owner, Quote } from "./db";
import { isDryRun, type Env } from "./env";
import { randomTokenHex } from "./crypto";

export interface ChaseVars {
  name: string;
  job: string;
  amount: string;
  date: string;
  closingDate: string;
  acceptLink: string;
}

export const TEMPLATES: Record<Step, { subject: string; body: string }> = {
  2: {
    subject: "Following up on your quote",
    body: "Hi {name}, following up on the quote for {job} sent on {date} for {amount}. Happy to answer questions or adjust anything. Reply here or tap accept. {accept link}",
  },
  7: {
    subject: "Still deciding on {job}?",
    body: "Hi {name}, checking in on the {amount} quote from {date}. The slot for this work fills in order of accepted quotes. Tap accept to hold your place, or reply and tell me what you need changed. {accept link}",
  },
  14: {
    subject: "Closing your quote file on {date}",
    body: "Hi {name}, this is my last follow up on the {amount} quote for {job}. After {date} I close the file and release the slot. Accept here to keep it open. {accept link}",
  },
};

function fill(template: string, vars: ChaseVars): string {
  const date = vars.date;
  return template
    .replaceAll("{name}", vars.name)
    .replaceAll("{job}", vars.job)
    .replaceAll("{amount}", vars.amount)
    .replaceAll("{date}", date)
    .replaceAll("{accept link}", vars.acceptLink);
}

export function renderChaseEmail(step: Step, vars: ChaseVars): { subject: string; body: string } {
  const template = TEMPLATES[step];
  const effective: ChaseVars = { ...vars, date: step === 14 ? vars.closingDate : vars.date };
  return { subject: fill(template.subject, effective), body: fill(template.body, effective) };
}

export function chaseVars(quote: Quote, acceptLink: string): ChaseVars {
  return {
    name: quote.name,
    job: quote.job,
    amount: formatCents(quote.amount_cents),
    date: quote.quoted_on,
    closingDate: closingDate(quote.quoted_on),
    acceptLink,
  };
}

interface ResendPayload {
  from: string;
  to: string[];
  subject: string;
  text: string;
}

async function sendViaResend(env: Env, owner: Owner, payload: ResendPayload): Promise<string> {
  const from = owner.from_name ? `${owner.from_name} <${owner.from_email}>` : owner.from_email;
  if (isDryRun(env)) {
    const id = `dryrun_${randomTokenHex(8)}`;
    console.log(`[dry-run] resend=${id} ${JSON.stringify({ ...payload, from })}`);
    return id;
  }
  if (!owner.resend_api_key) throw new Error(`Owner ${owner.id} has no Resend API key configured`);
  if (!owner.from_email) throw new Error(`Owner ${owner.id} has no from email configured`);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${owner.resend_api_key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: payload.to, subject: payload.subject, text: payload.text }),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Resend send failed (${response.status}): ${text.slice(0, 300)}`);
  }
  const parsed = JSON.parse(text) as { id?: string };
  return parsed.id ?? "unknown";
}

export async function sendChaseEmail(
  env: Env,
  owner: Owner,
  quote: Quote,
  step: Step,
  acceptLink: string,
): Promise<string> {
  const { subject, body } = renderChaseEmail(step, chaseVars(quote, acceptLink));
  return sendViaResend(env, owner, { from: "", to: [quote.email], subject, text: body });
}

export async function sendWonNotice(env: Env, owner: Owner, quote: Quote): Promise<string> {
  const subject = `Quote accepted: ${quote.job}`;
  const body = `Hi ${owner.from_name || "there"}, ${quote.name} accepted the ${formatCents(
    quote.amount_cents,
  )} quote for ${quote.job} sent on ${quote.quoted_on}. The chase sequence for this quote has stopped.`;
  if (!isDryRun(env) && (!owner.resend_api_key || !owner.from_email)) {
    console.log(
      `[won-notice-skipped] owner ${owner.id} has no Resend key or from email; quote ${quote.id} marked won`,
    );
    return "skipped_no_owner_email_config";
  }
  return sendViaResend(env, owner, { from: "", to: [owner.from_email], subject, text: body });
}
