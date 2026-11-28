import { stateOf } from "../src/lib/offer-status";
const want: Record<string, string> = {
  "Active": "live", "Live": "live", "🟢 LIVE": "live", "Ongoing": "live", "New": "live", "`Limited CAP": "live", "Limited media source capacity": "live", "Low Budget": "live", "Limited Budgets": "live", "Testing": "live", "-": "live", "": "live", "Available": "live", "OPEN": "live", "Uncap": "live", "Yes": "live", "Not specified": "live",
  "Pause": "paused", "Paused": "paused", "paused": "paused", "PAUSED": "paused", "PAused": "paused", "🟠Pause": "paused", "Not active": "paused", "Freeze": "paused", "💰Budget Over": "paused", "No Budget": "paused", "No": "paused", "Inactive": "paused", "Stopped": "paused", "On hold": "paused",
  "Setting up": "upcoming", "Pipeline": "upcoming", "Up coming in NOV 2026": "upcoming", "Up coming": "upcoming", "Will live": "upcoming", "ready to relaunch": "upcoming", "Tender results pending": "upcoming",
};
let bad = 0;
for (const [t, w] of Object.entries(want)) if (stateOf(t) !== w) { bad++; console.log(`FAIL "${t}" -> ${stateOf(t)}, want ${w}`); }
console.log(bad ? `${bad} PROBLEM(S)` : `ALL PASSED (${Object.keys(want).length} wordings)`);
