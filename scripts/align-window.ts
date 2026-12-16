/** 16 Dec 2026: align the books to the brief's test window (14–18 Dec). PILOT 16 → 18 Dec, PRACTICE 15 → 16 Dec.
 *  Updates the books table and creates a config version with pilot_end_date 2026-12-18 (Karthik can still extend it by
 *  email). Never touches either Alpaca account. Run once: npx tsx scripts/align-window.ts */
import { config } from "dotenv"; config({ path: ".env.local" });
(async () => {
  const { db, schema } = await import("../lib/db/client");
  const { currentConfig, createConfigVersion, audit } = await import("../lib/store");
  const { ConfigSchema: configSchema } = await import("../lib/config/schema");
  const { eq } = await import("drizzle-orm");
  await db().update(schema.books).set({ startDate: "2026-12-16", endDate: "2026-12-18" }).where(eq(schema.books.id, "P"));
  await db().update(schema.books).set({ endDate: "2026-12-16" }).where(eq(schema.books.id, "X"));
  const cur = await currentConfig();
  if (cur.params.pilot_end_date !== "2026-12-18") {
    const next = configSchema.parse({ ...cur.params, pilot_end_date: "2026-12-18" });
    const v = await createConfigVersion(next, {
      summary: "aligned to the brief's test window (14–18 Dec)", actor: "operator",
      changes: [{ param: "pilot_end_date", before: cur.params.pilot_end_date, after: "2026-12-18", reason: "aligned to the brief's test window (14–18 Dec)" }],
    });
    console.log("config version", v);
  } else console.log("pilot_end_date already 2026-12-18");
  await audit("operator", "books_aligned_to_test_window", { P: "2026-12-16 → 2026-12-18", X: "2026-12-15 → 2026-12-16" });
  const books = await db().select().from(schema.books);
  console.log(books.map((b) => `${b.id} ${b.startDate} → ${b.endDate} ${b.status}`).join("\n"));
  console.log("live pilot_end_date:", (await currentConfig()).params.pilot_end_date, "version", (await currentConfig()).version);
  process.exit(0);
})();
