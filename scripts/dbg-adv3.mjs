import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
const all = await sql.query("select advertiser, active, offers from advertiser_lists order by created_at");
console.log(`${all.length} lists, ${all.reduce((s, l) => s + l.offers.length, 0)} offers; store names on ${all.reduce((s, l) => s + l.offers.filter((o) => o.storeName && !o.linkMismatch).length, 0)}`);
const ag = all.find((l) => l.advertiser === "Adgrowth" && l.active);
for (const o of ag.offers.filter((o) => /^(azteca|azteca rmkt|inter|inter inflr)$/i.test(o.name))) console.log(`  ${o.name.padEnd(12)} -> ${o.appName}${o.linkMismatch ? `  [link mismatch: opens ${o.storeName}]` : ""}`);
const mm = all.filter((l) => l.active).flatMap((l) => l.offers.filter((o) => o.linkMismatch).map((o) => `${l.advertiser}: "${o.name}" link opens "${o.storeName}"`));
console.log("\nlink mismatches:\n  " + mm.join("\n  "));
