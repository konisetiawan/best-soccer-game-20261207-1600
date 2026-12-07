import { cp, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

async function describeTree(dir: string): Promise<string[]> {
  const lines: string[] = [];
  let entries: string[] = [];
  try {
    entries = await readdir(dir);
  } catch {
    return [`${dir} cannot be read`];
  }
  for (const name of entries.sort()) {
    try {
      const st = await stat(join(dir, name));
      lines.push(`  ${name} (${st.isDirectory() ? 'dir' : `${st.size} bytes`})`);
    } catch {
      lines.push(`  ${name} (unreadable)`);
    }
  }
  return lines;
}

await mkdir(out, { recursive: true });
await cp(join(here, 'game'), join(out, 'game'), { recursive: true, force: true });
await mkdir(join(out, 'screenshots'), { recursive: true });
await cp(join(here, 'screenshots'), join(out, 'screenshots'), {
  recursive: true,
  force: true,
});

try {
  const dossier = buildDossier(out, caps);
  await writeFile(join(out, 'dossier.json'), dossier);
} catch (err) {
  const reason = err instanceof Error ? err.message : String(err);
  const gameLines = await describeTree(join(out, 'game'));
  const shotLines = await describeTree(join(out, 'screenshots'));
  const lines = [
    'main.ts: no dossier.json written: buildDossier refuses this entry.',
    `  reason: ${reason}`,
    `  caps: text_max_bytes ${caps.text_max_bytes}; screenshots max ${caps.screenshots.max} x ${caps.screenshots.max_bytes} bytes; game_max_files ${caps.game_max_files}; game_max_bytes ${caps.game_max_bytes}; game_path_max_bytes ${caps.game_path_max_bytes}`,
    '  game/:',
    ...gameLines,
    '  screenshots/:',
    ...shotLines,
    err instanceof DossierError
      ? '  (DossierError: the entry breaks a dossier cap or is missing a required file above.)'
      : '  (unexpected error while building the dossier.)',
  ];
  console.error(lines.join('\n'));
  process.exit(1);
}
