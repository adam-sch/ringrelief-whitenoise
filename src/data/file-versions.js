import versions from "./file-versions.json";

/**
 * Adds a file's version to its address, e.g. `/sounds/rain.ogg?v=1a2b3c4d5e`. The version
 * is the start of the file's SHA-256, so a replaced file gets a new address and no device
 * keeps playing an old saved copy.
 *
 * `file-versions.json` is written by `pnpm versions`; a test fails when it is out of date.
 *
 * @param {string} path of a file in `public/`
 * @returns {string} the path unchanged if the file has no version
 */
export function versionedUrl(path) {
  const version = versions[path];
  return version ? `${path}?v=${version}` : path;
}
