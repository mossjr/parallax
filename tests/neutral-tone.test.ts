import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// The tone is neutral (docs/DECISIONS.md). Every string a person can read is checked for words that judge a model or mock a person.
// This is a blunt grep on purpose: if it trips, read the sentence and decide, do not just delete the word from the list.

const BANNED = [/debunk/i, /\bhoax/i, /\bconspirac/i, /\bpseudo/i, /\bidiot/i, /\bstupid/i, /\bgullible/i, /\bdelusion/i, /\bflat[- ]?earthers?\b/i, /\bglobe[- ]?(ers|tards)\b/i, /\bproves? (that )?the (earth|world)\b/i, /\bthe truth\b/i, /\bwake up\b/i, /\bsheep/i, /\bfake\b/i, /\bmyth\b/i];

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (n === "data" || n === "fixtures" || n === "node_modules") continue;
      walk(p, out);
    } else if (/\.(ts|html|css|json|md)$/.test(n) && !/\.test\.ts$/.test(n)) out.push(p);
  }
  return out;
}

describe("neutral tone", () => {
  const files = [...walk("src"), ...walk("public"), "index.html"].filter((f) => !f.endsWith("stars.json"));
  it("finds the files it is meant to check", () => {
    expect(files.length).toBeGreaterThan(20);
  });
  it("uses no judging or mocking words in anything shipped", () => {
    const hits: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      text.split("\n").forEach((line, i) => {
        const words = line.replace(/\b(?:https?:\/\/|www\.)[^\s"'<>)]+/g, ""); // a web address is an identifier, not wording
        for (const re of BANNED) if (re.test(words)) hits.push(`${f}:${i + 1}: ${line.trim().slice(0, 120)}`);
      });
    }
    expect(hits).toEqual([]);
  });
  it("names both models in the same words (Globe model and Flat model)", () => {
    const text = readFileSync("src/demos/star-trails/index.ts", "utf8") + readFileSync("src/demos/sunrise-sunset/index.ts", "utf8");
    expect(text).toMatch(/Globe model predicts/);
    expect(text).toMatch(/Flat model predicts/);
  });
});
