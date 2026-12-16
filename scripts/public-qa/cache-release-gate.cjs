"use strict";

const { execFileSync } = require("node:child_process");

const APP = "my-webservice/asobi-pocket/";
const SCOPE = new URL("https://asobi.invalid/asobi-pocket/");
const WORKER = APP + "sw.js";
const FIXTURES = "qa/published-dependencies.json";
const FULL_SHA = /^(?!0{40}$)[a-f0-9]{40}$/;
const NAMESPACE = "asobi-pocket-";

function one(text, pattern, name) {
  const matches = Array.from(text.matchAll(pattern));
  if (matches.length !== 1) throw new Error("Expected one static " + name + " in " + WORKER);
  return matches[0][1];
}

function coreKey(href) {
  if (!/^\.\/[A-Za-z0-9._/-]*(?:[?#][^\s"'\\]*)?$/.test(href)) {
    throw new Error("Unsupported precache URL: " + href);
  }
  const url = new URL(href, SCOPE);
  if (url.origin !== SCOPE.origin || !url.pathname.startsWith(SCOPE.pathname)) {
    throw new Error("Precache URL escapes the Asobi Pocket path: " + href);
  }
  // The worker uses origin + pathname as the core key; the root serves index.html.
  return APP + (url.pathname.slice(SCOPE.pathname.length) || "index.html");
}

function parseWorker(source) {
  const name = one(source, /^\s*const CACHE_NAME\s*=\s*["']([\w-]+)["'];\s*$/gm, "CACHE_NAME");
  const version = /^asobi-pocket-[a-z0-9]+(?:-[a-z0-9]+)*-v([1-9]\d*)$/.exec(name);
  if (!version) throw new Error("Use an " + NAMESPACE + "…-vN release cache name: " + name);
  const configuration = one(source, /^\s*self\.PwaRuntime\.configure\(\{([^}]+)\}\);\s*$/gm, "configure call");
  const selected = one(configuration, /^\s*assets\s*:\s*\[([^\]]*)\]\s*,?\s*$/gm, "assets array");
  const keys = new Set();
  function readList(list, expand, label) {
    for (const value of list.trim().replace(/,$/, "").split(",").map(part => part.trim())) {
      const literal = /^(["'])([^"']+)\1$/.exec(value);
      const spread = /^\.\.\.([A-Z][A-Z0-9_]*)$/.exec(value);
      if (literal) keys.add(coreKey(literal[2]));
      else if (expand && spread) {
        const declaration = new RegExp("^\\s*const " + spread[1] + "\\s*=\\s*\\[([^\\]]*)\\];\\s*$", "gm");
        readList(one(source, declaration, spread[1]), false, spread[1]);
      } else {
        throw new Error("Unsupported " + label + " entry in " + WORKER + ": " + value);
      }
    }
  }
  readList(selected, true, "assets");
  if (!keys.has(APP + "index.html")) throw new Error("Core cache is missing index.html");
  return { name, version: BigInt(version[1]), keys };
}

function assess(base, head) {
  const changes = Array.from(new Set([...base.assets.keys(), ...head.assets.keys()]))
    .filter(key => base.assets.get(key) !== head.assets.get(key)).sort();
  if (base.name === head.name && changes.length) {
    throw new Error("Core PWA files changed, but the cache name did not advance (" + head.name
      + "). Bump CACHE_NAME in " + WORKER + ":\n  " + changes.join("\n  "));
  }
  if (base.name !== head.name && head.version <= base.version) {
    throw new Error("The PWA cache sequence must increase (" + base.name + " → " + head.name
      + "). A source revert also needs a new sequence.");
  }
  return changes;
}

function git(...arguments_) {
  return execFileSync("git", arguments_, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function assertCommit(sha) {
  if (typeof sha !== "string" || !FULL_SHA.test(sha) || git("cat-file", "-t", sha).trim() !== "commit") {
    throw new Error("An available, exact, nonzero commit SHA is required");
  }
}

// git's shallow grafts may hide parents in git log. Read the raw commit header instead.
function verifyMerge(rawCommit, base) {
  const header = rawCommit.split("\n\n", 1)[0];
  const parents = [...header.matchAll(/^parent ([a-f0-9]{40})$/gm)].map(match => match[1]);
  if (parents.length !== 2 || parents[0] !== base) {
    throw new Error("The PR checkout is not the exact GitHub merge result of its event base SHA");
  }
}

function snapshot(sha) {
  const worker = parseWorker(git("show", sha + ":" + WORKER));
  const tree = new Map(git("ls-tree", "-r", "-z", "--full-tree", sha, "--", APP)
    .split("\0").filter(Boolean).map(entry => {
      const tab = entry.indexOf("\t");
      return [entry.slice(tab + 1), entry.slice(0, tab).split(" ")];
    }));
  // Assets intentionally omitted from Public Git are represented by their pinned bytes,
  // not by README, a changing URL, or the JSON formatting of this CI manifest.
  const dependencies = JSON.parse(git("show", sha + ":" + FIXTURES));
  const pinned = new Map(dependencies.files.map(item => [item.path, item.sha256]));
  const assets = new Map();
  for (const key of worker.keys) {
    const tracked = tree.get(key);
    if (tracked) {
      const [mode, type, blob] = tracked;
      if (type !== "blob" || !/^100(?:644|755)$/.test(mode)) {
        throw new Error("Expected a regular precache source file: " + key);
      }
      assets.set(key, "git:" + blob);
    } else if (/^[a-f0-9]{64}$/.test(pinned.get(key) || "")) {
      assets.set(key, "sha256:" + pinned.get(key));
    } else {
      throw new Error("Precache file missing from both Public Git and its pinned inputs: " + key);
    }
  }
  return { ...worker, assets };
}

function run(base, head, event) {
  if (event !== "pull_request" && event !== "push") throw new Error("Unsupported comparison event: " + event);
  assertCommit(base);
  assertCommit(head);
  if (event === "pull_request") verifyMerge(git("cat-file", "commit", head), base);
  const before = snapshot(base);
  const after = snapshot(head);
  const changes = assess(before, after);
  console.log("PWA cache gate passed (" + event + "): " + base + " → " + head);
  console.log(before.name + " → " + after.name + "; " + changes.length + " changed precache files");
  for (const file of changes) console.log("  " + file);
}

if (require.main === module) {
  try { run(...process.argv.slice(2)); }
  catch (err) { console.error("PWA cache gate: " + err.message); process.exitCode = 1; }
}

module.exports = { parseWorker, assess, verifyMerge };
