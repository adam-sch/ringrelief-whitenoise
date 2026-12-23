/**
 * Writes src/data/file-versions.json: a short content hash for every sound and worklet in
 * public/. Run `pnpm versions` after adding, replacing or removing one of those files.
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const VERSIONS_FILE = join(ROOT, "src/data/file-versions.json");
const FOLDERS = ["sounds", "worklets"];
const HASH_LENGTH = 10;

/** @returns {Record<string, string>} hash per path, e.g. `{ "/sounds/rain.ogg": "1a2b3c4d5e" }` */
export function hashFiles() {
  const paths = FOLDERS.flatMap((folder) =>
    readdirSync(join(ROOT, "public", folder))
      .filter((name) => !name.startsWith("."))
      .map((name) => `/${folder}/${name}`),
  );
  return Object.fromEntries(
    paths.sort().map((path) => {
      const content = readFileSync(join(ROOT, "public", path));
      return [path, createHash("sha256").update(content).digest("hex").slice(0, HASH_LENGTH)];
    }),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(VERSIONS_FILE, `${JSON.stringify(hashFiles(), null, 2)}\n`);
}
