// Exhaustive model check of the QuoteChase quote lifecycle.
//
// This is explicit-state model checking, not sampling: every reachable state
// is enumerated, so a green run proves the invariants hold in all of them,
// within the bounds below. Send and expiry decisions come from the real
// evaluateQuote in convex/domain.ts, so the model tracks the shipped code.
//
// Invariants:
//   P1 a won quote never gets a new send
//   P2 a chase step is never recorded twice
//   P3 an expired quote never sends
//
// Run: bun run verify:lifecycle

import { Effect } from "effect";
import { evaluateQuote, type QuoteStatus } from "../convex/domain";

const QUOTED_ON = "2026-12-01";
const MAX_DAY = 16; // day 14 send plus the next pass that expires

interface State {
  status: QuoteStatus;
  sent: number[];
  day: number;
}

const key = (s: State) => `${s.status}|${s.sent.join(",")}|${s.day}`;
const today = (day: number) => `2026-12-${String(1 + day).padStart(2, "0")}`;

class Violation extends Error {}

function send(state: State, step: number): State {
  if (state.status !== "open") throw new Violation(`P1/P3: send step ${step} while status ${state.status}`);
  if (state.sent.includes(step)) throw new Violation(`P2: step ${step} recorded twice`);
  return { ...state, sent: [...state.sent, step] };
}

// One cron pass, mirroring convex/cron.ts: recheck status before each send.
function cronPass(state: State): State {
  if (state.status !== "open") return state; // listOpenQuotes never returns it
  const evaluation = Effect.runSync(
    evaluateQuote({ today: today(state.day), quotedOn: QUOTED_ON, status: "open", sentSteps: state.sent }),
  );
  if (evaluation.expired) {
    // Expiry is only legal once step 14 is recorded and the day is past 14.
    if (!state.sent.includes(14) || state.day <= 14) {
      throw new Violation(`P3: expiry without step 14 or before day 14 (day ${state.day})`);
    }
    return { ...state, status: "expired" };
  }
  let next = state;
  for (const step of evaluation.dueSteps) {
    if (next.status !== "open") break; // the status recheck
    next = send(next, step);
  }
  return next;
}

function successors(state: State): State[] {
  const out: State[] = [];
  if (state.day < MAX_DAY) out.push({ ...state, day: state.day + 1 });
  out.push(cronPass(state));
  if (state.status === "open") {
    out.push({ ...state, status: "won" });
    out.push({ ...state, status: "lost" });
  }
  return out;
}

function explore(): { states: number; reachedWon: boolean; reachedExpired: boolean; maxSent: number } {
  const seen = new Map<string, State>();
  const queue: State[] = [{ status: "open", sent: [], day: 0 }];
  seen.set(key(queue[0]), queue[0]);
  let reachedWon = false;
  let reachedExpired = false;
  let maxSent = 0;
  while (queue.length > 0) {
    const state = queue.pop() as State;
    if (state.status === "won") reachedWon = true;
    if (state.status === "expired") reachedExpired = true;
    maxSent = Math.max(maxSent, state.sent.length);
    for (const next of successors(state)) {
      const k = key(next);
      if (!seen.has(k)) {
        seen.set(k, next);
        queue.push(next);
      }
    }
  }
  return { states: seen.size, reachedWon, reachedExpired, maxSent };
}

// Teeth check: break one rule on purpose and require the model to catch it.
function mustFail(label: string, fn: () => void) {
  try {
    fn();
  } catch (error) {
    console.log(`teeth ${label}: caught (${(error as Error).message.slice(0, 60)})`);
    return;
  }
  throw new Error(`teeth ${label}: the model did NOT catch an injected bug`);
}

mustFail("send after won", () => send({ status: "won", sent: [], day: 3 }, 2));
mustFail("duplicate step", () => send({ status: "open", sent: [2], day: 3 }, 2));
mustFail("expired sends", () => send({ status: "expired", sent: [2, 7, 14], day: 15 }, 7));

const result = explore();
if (!result.reachedWon) throw new Error("model never reached a won state");
if (!result.reachedExpired) throw new Error("model never reached an expired state");
console.log(JSON.stringify(result));
console.log("LIFECYCLE MODEL GREEN: P1, P2, P3 hold in every reachable state");
