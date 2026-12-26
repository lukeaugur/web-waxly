import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === "__tests__") continue;
    const fullPath = path.join(dir, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      results.push(fullPath);
    }
  }
  return results;
}

describe("UI safety guardrails", () => {
  const componentsDir = path.resolve(process.cwd(), "src/components");
  const componentFiles = collectSourceFiles(componentsDir);

  it("never calls throwing parseDollarsToCents() directly inside src/components", () => {
    const offenders: string[] = [];
    for (const file of componentFiles) {
      const content = readFileSync(file, "utf8");
      if (/\bparseDollarsToCents\s*\(/.test(content)) {
        offenders.push(path.relative(process.cwd(), file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("never uses stale 'quantitySold' payload key instead of sellCardSchema's 'quantity'", () => {
    const offenders: string[] = [];
    for (const file of componentFiles) {
      const content = readFileSync(file, "utf8");
      if (/\bquantitySold\b/.test(content)) {
        offenders.push(path.relative(process.cwd(), file));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("never reintroduces stale 'Use Sold Value' / 'Match Sold Value' button labels", () => {
    const offenders: string[] = [];
    for (const file of componentFiles) {
      const content = readFileSync(file, "utf8");
      if (/\b(?:Use|Match) Sold Value\b/.test(content)) {
        offenders.push(path.relative(process.cwd(), file));
      }
    }
    expect(offenders).toEqual([]);
  });
});
