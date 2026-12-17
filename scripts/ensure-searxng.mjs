import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const ORBSTACK_DOCKER = "/Applications/OrbStack.app/Contents/MacOS/xbin/docker";
const ORBSTACK_APP = "/Applications/OrbStack.app";

function resolveDockerBin() {
  const which = spawnSync("which", ["docker"], { encoding: "utf8" });
  if (which.status === 0 && which.stdout.trim()) {
    return which.stdout.trim();
  }
  if (existsSync(ORBSTACK_DOCKER)) {
    return ORBSTACK_DOCKER;
  }
  return null;
}

function isDaemonReady(dockerBin) {
  const res = spawnSync(dockerBin, ["info"], { stdio: "ignore" });
  return res.status === 0;
}

async function main() {
  const dockerBin = resolveDockerBin();
  if (!dockerBin) {
    console.warn("[waxly] Docker CLI not found; continuing without SearXNG.");
    return;
  }

  if (!isDaemonReady(dockerBin) && process.platform === "darwin" && existsSync(ORBSTACK_APP)) {
    console.log("[waxly] Starting OrbStack for local SearXNG...");
    spawnSync("open", ["-g", "-a", "OrbStack"], { stdio: "ignore" });
    const deadline = Date.now() + 20_000;
    while (Date.now() < deadline && !isDaemonReady(dockerBin)) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  if (!isDaemonReady(dockerBin)) {
    console.warn("[waxly] Docker daemon is not running; continuing without SearXNG.");
    return;
  }

  try {
    execFileSync(dockerBin, ["compose", "--profile", "search", "up", "-d", "searxng"], {
      stdio: "inherit",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[waxly] Failed to start SearXNG (${msg}); continuing without SearXNG.`);
  }
}

await main();
