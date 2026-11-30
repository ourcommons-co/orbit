// Shared generality gate for repository files and project-map entries. Diagnostics never echo a match.
import { createHash } from "node:crypto";

// [length, sha256 of the lower-case word]: optional local or CI-injected denylist entries.
// Kept empty in the public repository so short private hashes cannot be reversed offline.
export const DENYLIST = [];
const PLACEHOLDER_HOMES = new Set(["someone", "worker", "runner", "user", "me", "x", "h"]);
const SECRETS = [
  ["a Supabase access token", /\bsbp_[0-9a-f]{40}\b/],
  ["an Anthropic API key", /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ["an OpenAI API key", /\bsk-(proj-)?[A-Za-z0-9]{32,}/],
  ["a GitHub token", /\bgh[pousr]_[A-Za-z0-9]{36,}\b/],
  ["an AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a Slack token", /\bxox[abpr]-[A-Za-z0-9-]{10,}/],
];

const sha = (s) => createHash("sha256").update(s).digest("hex");

// Bump when the scanner's rules change in a way a denylist edit does not show (placeholder homes, secret
// patterns, window logic), so every persisted validation record built under the old rules is invalidated.
export const SCANNER_VERSION = 1;
/** A digest of the scanner's denylist and version: the `scanner` field of a map's index-validation.json. */
export function scannerDigest(denylist = DENYLIST) {
  return sha(JSON.stringify({ version: SCANNER_VERSION, denylist }));
}

// Scope this scanner to one validation operation. Only pure candidate hashes are
// memoized, never files, parsed entries or validation results. A bounded memo also
// bounds retained input; long words are hashed normally without being retained.
export function createTextScanner(denylist = DENYLIST) {
  const memo = new Map();
  const hash = value => {
    if (memo.has(value)) return memo.get(value);
    const result = sha(value);
    if (value.length <= 64) {
      if (memo.size >= 16384) memo.clear();
      memo.set(value, result);
    }
    return result;
  };
  const whole = new Set(denylist.map(([, h]) => h));
  const long = denylist.filter(([n]) => n >= 8);
  const lengths = [...new Set(long.map(([n]) => n))];
  const longHashes = new Set(long.map(([, h]) => h));
  return text => {
    const hits = [];
    text.split("\n").forEach((line, i) => {
      const lower = whole.size || lengths.length ? line.toLowerCase() : "";
      let hit = whole.size ? lower.split(/[^a-z0-9]+/).some((w) => w && whole.has(hash(w))) : false;
      if (!hit && lengths.length) {
        // a long name inside a longer word (CamelCase, a slug, a path): every window of its length
        const letters = lower.replace(/[^a-z0-9]/g, "");
        outer: for (const n of lengths) for (let j = 0; j + n <= letters.length; j++) if (longHashes.has(hash(letters.slice(j, j + n)))) { hit = true; break outer; }
      }
      if (hit) hits.push({ line: i + 1, kind: "a denylisted name" });
      for (const m of line.matchAll(/\/(?:Users|home)\/([A-Za-z0-9._-]+)/g)) {
        if (!PLACEHOLDER_HOMES.has(m[1])) hits.push({ line: i + 1, kind: "a home folder that names someone" });
      }
      for (const [kind, re] of SECRETS) if (re.test(line)) hits.push({ line: i + 1, kind });
    });
    return hits;
  };
}

/** Every hit in one text: [{ line, kind }]. denylist: [length, hash] pairs. */
export function scanText(text, denylist = DENYLIST) {
  return createTextScanner(denylist)(text);
}
