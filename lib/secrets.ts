import "server-only";
import fs from "fs";
import path from "path";

/**
 * Secrets that must survive a deployment.
 *
 * The repository's .env is committed, so nothing private can live in it, and
 * every publish overwrites it anyway. Plesk's own environment variables work
 * but can only be typed into the panel by hand.
 *
 * So anything secret lives in a plain KEY=value file next to the live
 * database, in the data folder that deployments never touch. Read once per
 * process; real environment variables always win, so Plesk can still override
 * anything here.
 */

const DATA_DIR =
  process.env.PADDOCKS_DATA_DIR || path.resolve(process.cwd(), "..", "paddocks-data");

export const SECRETS_FILE = path.join(DATA_DIR, "secrets.env");

let loaded = false;

export function loadSecrets() {
  if (loaded) return;
  loaded = true;
  try {
    const text = fs.readFileSync(SECRETS_FILE, "utf8");
    for (const raw of text.split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq < 1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = value;
    }
  } catch {
    // No file yet. Everything simply stays unconfigured.
  }
}
