import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const DEFAULT_BATCH_SIZE = 500;

const jsonPath = process.argv[2];
// For packs imported before the official flag existed; skips the slow part.
const onlyMarkOfficial = process.argv.includes("--official-only");
const batchSize = Number(process.argv[3]) || DEFAULT_BATCH_SIZE;

if (!jsonPath) {
  console.error(
    "Usage: node scripts/import-cards-to-convex.mjs <cards-json-path> [batch-size] [--official-only] [--prod]",
  );
  process.exit(1);
}

const sourcePath = resolve(jsonPath);
const packs = JSON.parse(readFileSync(sourcePath, "utf8"));

if (!Array.isArray(packs)) {
  console.error("Expected a JSON array of packs.");
  process.exit(1);
}

const target = process.argv.includes("--prod") ? ["--prod"] : [];

let inserted = 0;
let skipped = 0;
let total = 0;

if (!onlyMarkOfficial) {
  console.log(`Importing ${packs.length} packs from ${sourcePath}`);
}

for (const [packIndex, pack] of onlyMarkOfficial ? [] : packs.entries()) {
  const packName = String(pack.name ?? `Pack ${packIndex + 1}`);
  const cards = [
    ...normalizeCards(pack.white, "WHITE"),
    ...normalizeCards(pack.black, "BLACK"),
  ];

  for (let index = 0; index < cards.length; index += batchSize) {
    const batch = cards.slice(index, index + batchSize);
    const result = convexRun("seed:importCardBatch", {
      packName,
      cards: batch,
    });

    inserted += result.inserted;
    skipped += result.skipped;
    total += result.total;
  }

  convexRun("seed:refreshPackCardCounts", { packName });

  console.log(
    `${String(packIndex + 1).padStart(3, " ")}/${packs.length} ${packName}: ${cards.length} cards`,
  );
}

convexRun("seed:setOfficialPacks", {
  names: packs.filter((pack) => pack.official).map((pack) => String(pack.name)),
});

console.log(
  JSON.stringify({ packs: packs.length, total, inserted, skipped }, null, 2),
);

function normalizeCards(cards, type) {
  if (!Array.isArray(cards)) return [];

  return cards.map((card) => ({
    text: String(card.text ?? ""),
    type,
    pick: type === "BLACK" ? Number(card.pick ?? 1) : 1,
  }));
}

// The seed functions are internal, so only someone with deploy access can call
// them. The CLI has that access; a plain HTTP client doesn't.
function convexRun(name, args) {
  const output = execFileSync(
    "npx",
    ["convex", "run", ...target, name, JSON.stringify(args)],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  return JSON.parse(output || "null");
}
