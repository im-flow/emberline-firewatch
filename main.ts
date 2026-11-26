// Emberline Firewatch — hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from this repository to /output and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// Outside the grader MAKEFUN_OUTPUT_DIR stands in for /output.
import { buildDossier } from "./vendor/makefun-game.ts";
import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

async function main(): Promise<void> {
  const repoDir = fileURLToPath(new URL(".", import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  const gameDir = join(repoDir, "game");
  const shotsDir = join(repoDir, "screenshots");

  mkdirSync(outDir, { recursive: true });
  cpSync(gameDir, join(outDir, "game"), { recursive: true });
  cpSync(shotsDir, join(outDir, "screenshots"), { recursive: true });

  // buildDossier takes the repository root (it reads game/ and screenshots/
  // from it) and the caps; the dossier text is capped at 163,840 UTF-8 bytes
  // (160 KiB) per the rules.
  const dossier = await buildDossier(repoDir, {
    text_max_bytes: 163840
  });
  // buildDossier returns the dossier bytes; write them out as they are.
  writeFileSync(join(outDir, "dossier.json"), dossier);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
