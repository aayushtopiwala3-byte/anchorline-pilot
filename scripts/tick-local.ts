// Run one tick locally against the configured database and paper accounts: npm run tick
import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
import("../lib/tick").then(async ({ runTick }) => {
  const r = await runTick(process.argv[2] || "manual");
  console.log(JSON.stringify(r, null, 2));
  process.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
