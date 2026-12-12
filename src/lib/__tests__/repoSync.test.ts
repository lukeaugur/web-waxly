import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(process.cwd());

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
}

function repoPathExists(relPath: string): boolean {
  const cleaned = relPath.replace(/^\/+/, "");
  return fs.existsSync(path.join(REPO_ROOT, cleaned || "."));
}

describe("Repository docs, workflow, and config sync", () => {
  it("verifies all directories referenced in .github/dependabot.yml exist", () => {
    const raw = readRepoFile(".github/dependabot.yml");
    const singleDirMatches = [...raw.matchAll(/^\s*directory:\s*"([^"]+)"/gm)].map((m) => m[1]);
    const listDirMatches = [...raw.matchAll(/^\s*-\s*"(\/[^"]*)"/gm)].map((m) => m[1]);

    for (const dir of [...singleDirMatches, ...listDirMatches]) {
      expect(repoPathExists(dir), `Missing dependabot directory: ${dir}`).toBe(true);
    }
  });

  it("verifies all local paths referenced in .github/workflows/*.yml exist", () => {
    const workflowsDir = path.join(REPO_ROOT, ".github/workflows");
    const files = fs.readdirSync(workflowsDir).filter((f) => f.endsWith(".yml") || f.endsWith(".yaml"));

    for (const file of files) {
      const content = fs.readFileSync(path.join(workflowsDir, file), "utf8");

      for (const match of content.matchAll(/^\s*(?:context|dockerfile):\s*([^\s#]+)\s*$/gm)) {
        const target = match[1];
        if (target.includes("${{")) continue;
        expect(repoPathExists(target), `Missing path '${target}' in .github/workflows/${file}`).toBe(true);
      }

      for (const match of content.matchAll(/--dir\s+([^\s;|&]+)/g)) {
        const target = match[1];
        if (target.includes("${{") || target.startsWith("$")) continue;
        expect(repoPathExists(target), `Missing --dir '${target}' in .github/workflows/${file}`).toBe(true);
      }
    }
  });

  it("verifies all Wiki links in docs/wiki/*.md resolve to existing wiki pages", () => {
    const wikiDir = path.join(REPO_ROOT, "docs/wiki");
    const wikiFiles = fs.readdirSync(wikiDir).filter((f) => f.endsWith(".md"));

    for (const file of wikiFiles) {
      const content = fs.readFileSync(path.join(wikiDir, file), "utf8");
      for (const match of content.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) {
        const page = (match[2] ?? match[1]).trim();
        const targetFile = path.join(wikiDir, `${page}.md`);
        expect(fs.existsSync(targetFile), `Broken wiki link [[${page}]] in docs/wiki/${file}`).toBe(true);
      }
    }
  });

  it("verifies relative docs/ links in README.md exist", () => {
    const readme = readRepoFile("README.md");
    for (const match of readme.matchAll(/\]\((docs\/[^)#\s]+)\)/g)) {
      const target = match[1];
      expect(repoPathExists(target), `Broken docs link '${target}' in README.md`).toBe(true);
    }
  });

  it("verifies AGENTS.md Repo Map lists every src/app/api/* route group", () => {
    const agentsMd = readRepoFile("AGENTS.md");
    const apiDir = path.join(REPO_ROOT, "src/app/api");
    const routeGroups = fs
      .readdirSync(apiDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("__"))
      .map((entry) => entry.name);

    for (const group of routeGroups) {
      expect(agentsMd, `AGENTS.md Repo Map is missing src/app/api/${group}/`).toContain(
        `\`${group}/`
      );
    }
  });
});
