import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
  "quote chase sends",
  { hourUTC: 14, minuteUTC: 7 },
  internal.cron.runDueChases,
  {},
);

export default crons;
