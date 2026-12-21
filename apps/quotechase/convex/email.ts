import { v } from "convex/values";
import { Effect } from "effect";
import { internal } from "./_generated/api";
import { internalAction, internalQuery } from "./_generated/server";
import { isDryRun } from "./config";
import { randomTokenHex } from "./crypto";
import { closingDate, formatCents, type Step } from "./domain";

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
  return template
    .replaceAll("{name}", vars.name)
    .replaceAll("{job}", vars.job)
    .replaceAll("{amount}", vars.amount)
    .replaceAll("{date}", vars.date)
    .replaceAll("{accept link}", vars.acceptLink);
}

export function renderChaseEmail(
  step: Step,
  vars: ChaseVars,
): Effect.Effect<{ subject: string; body: string }> {
  return Effect.sync(() => {
    const template = TEMPLATES[step];
    const effective: ChaseVars = { ...vars, date: step === 14 ? vars.closingDate : vars.date };
    return { subject: fill(template.subject, effective), body: fill(template.body, effective) };
  });
}

export function chaseVars(
  quote: { name: string; job: string; amountCents: number; quotedOn: string },
  acceptLink: string,
): Effect.Effect<ChaseVars, import("./domain").InvalidDateError> {
  return Effect.map(closingDate(quote.quotedOn), (closing) => ({
    name: quote.name,
    job: quote.job,
    amount: formatCents(quote.amountCents),
    date: quote.quotedOn,
    closingDate: closing,
    acceptLink,
  }));
}

interface OwnerRecipient {
  _id: string;
  resendApiKey: string;
  fromName: string;
  fromEmail: string;
}

interface ResendPayload {
  to: string[];
  subject: string;
  text: string;
}

async function sendViaResend(owner: OwnerRecipient, payload: ResendPayload): Promise<string> {
  const from = owner.fromName ? `${owner.fromName} <${owner.fromEmail}>` : owner.fromEmail;
  if (isDryRun()) {
    const id = `dryrun_${randomTokenHex(8)}`;
    console.log(`[dry-run] resend=${id} ${JSON.stringify({ ...payload, from })}`);
    return id;
  }
  if (!owner.resendApiKey) throw new Error(`Owner ${owner._id} has no Resend API key configured`);
  if (!owner.fromEmail) throw new Error(`Owner ${owner._id} has no from email configured`);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${owner.resendApiKey}`,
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
  owner: OwnerRecipient,
  quote: { name: string; email: string; job: string; amountCents: number; quotedOn: string },
  step: Step,
  acceptLink: string,
): Promise<string> {
  const { subject, body } = await Effect.runPromise(
    Effect.flatMap(chaseVars(quote, acceptLink), (vars) => renderChaseEmail(step, vars)),
  );
  return sendViaResend(owner, { to: [quote.email], subject, text: body });
}

export const wonNoticeData = internalQuery({
  args: { quoteId: v.id("quotes"), ownerId: v.id("owners") },
  handler: async (ctx, args) => {
    const quote = await ctx.db.get(args.quoteId);
    const owner = await ctx.db.get(args.ownerId);
    if (!quote || !owner) return null;
    return {
      owner: {
        _id: owner._id,
        resendApiKey: owner.resendApiKey,
        fromName: owner.fromName,
        fromEmail: owner.fromEmail,
      },
      quote: {
        _id: quote._id,
        name: quote.name,
        job: quote.job,
        amountCents: quote.amountCents,
        quotedOn: quote.quotedOn,
      },
    };
  },
});

export const sendWonNotice = internalAction({
  args: { quoteId: v.id("quotes"), ownerId: v.id("owners") },
  handler: async (ctx, args): Promise<string> => {
    const data = await ctx.runQuery(internal.email.wonNoticeData, args);
    if (!data) return "missing";
    const { owner, quote } = data;
    const subject = `Quote accepted: ${quote.job}`;
    const body = `Hi ${owner.fromName || "there"}, ${quote.name} accepted the ${formatCents(
      quote.amountCents,
    )} quote for ${quote.job} sent on ${quote.quotedOn}. The chase sequence for this quote has stopped.`;
    if (!isDryRun() && (!owner.resendApiKey || !owner.fromEmail)) {
      console.log(
        `[won-notice-skipped] owner ${owner._id} has no Resend key or from email; quote ${quote._id} marked won`,
      );
      return "skipped_no_owner_email_config";
    }
    return sendViaResend(owner, { to: [owner.fromEmail], subject, text: body });
  },
});
