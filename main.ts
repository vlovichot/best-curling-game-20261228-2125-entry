// Button & Brush entry point (Node 22+, standard library only).
// The game is the static site under game/ — open game/index.html in a browser
// and it plays offline with no network requests: a top-down curling match
// against an AI skip, with aim, weight, curl, sweeping and hammer scoring.
// This program hands the entry in: it copies game/ and screenshots/ beside
// this file into the output directory and writes dossier.json there with the
// vendored make.fun library, so the judge reads the same summary the scorer
// will build.
//
// Local check:  MAKEFUN_OUTPUT_DIR=/tmp/curling-out node main.ts
//           or: node main.ts /tmp/curling-out

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const ENTRY_LABEL = 'button-and-brush';
const DOSSIER_FILE = 'dossier.json';
const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? process.argv[2] ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Caps mirror the scorer's gate: dossier text budget, at most 4 screenshots
// of 256 KiB each, and the game tree limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, DOSSIER_FILE), buildDossier(out, caps));
  console.log(`[${ENTRY_LABEL}] sheet swept clean — game/, screenshots/ and ${DOSSIER_FILE} written to`, out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('button-and-brush: dossier refused:', err.message);
  process.exitCode = 1;
}
