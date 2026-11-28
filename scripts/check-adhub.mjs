import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
const name = process.argv[2];
const seed = await sql.query("select data from seed_offers where data->>'appName' ilike $1", [`%${name}%`]);
for (const { data } of seed) console.log("seed:", data.appName, data.androidPackage, data.iosAppId, data.publishers.join(","));
const r = await sql.query("select data from requests where data->>'appName' ilike $1 or data->>'androidPackage' ilike $1", [`%${name}%`]);
for (const { data } of r) console.log("req:", data.publisher, data.appName, data.androidPackage, data.iosAppId);
