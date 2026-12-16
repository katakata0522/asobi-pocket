"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseWorker, assess, verifyMerge } = require("../scripts/public-qa/cache-release-gate.cjs");

const root = "my-webservice/asobi-pocket/";
const a = "a".repeat(40);
const b = "b".repeat(40);
const worker = (cssQuery = 'version1', custom = "") => `
const CACHE_NAME = "asobi-pocket-test-v21";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./evolution.css?v=${cssQuery}",
  "./style.css",
  "./style.css?v=test",
  "./seo/ito-odai.html"
];
const QUALITY_ASSETS = ["./js/quality/tool-fixes.js"];
self.PwaRuntime.configure({
  cacheName: CACHE_NAME,
  assets: [...CORE_ASSETS, ...QUALITY_ASSETS, "./pwa-runtime.js"${custom}]
});
`;
const asset = (key, fingerprint) => [root + key, fingerprint];
const snapshot = (version, files, tag = "app") => ({
  name: "asobi-pocket-" + tag + "-v" + version,
  version: BigInt(version),
  assets: new Map(files)
});

test("the worker core is derived from actual lists, with aliases and query strings deduplicated", () => {
  const core = parseWorker(worker());
  assert.equal(core.name, "asobi-pocket-test-v21");
  assert.equal(core.version, 21n);
  assert.deepEqual([...core.keys].sort(), [
    "index.html", "evolution.css", "style.css", "seo/ito-odai.html", "js/quality/tool-fixes.js", "pwa-runtime.js"
  ].map(x => root + x).sort());
  assert.deepEqual(parseWorker(worker("renamed#fragment")).keys, core.keys);
});

test("the worker parser does not guess when assets become dynamic or external", () => {
  assert.throws(() => parseWorker(worker("v1", ", extraAssets")), /Unsupported assets entry/);
  assert.throws(() => parseWorker(worker("v1", ', "https://unverified.invalid/asset.js"')), /Unsupported precache URL/);
  assert.throws(() => parseWorker(worker("v1", ', "./../outside.js"')), /escapes/);
});

test("same-name changes to cached CSS or JS are rejected and their paths are reported", () => {
  const old = snapshot(21, [asset("evolution.css", a), asset("js/app.js", a)]);
  const next = snapshot(21, [asset("evolution.css", b), asset("js/app.js", b)]);
  assert.throws(() => assess(old, next), /did not advance[\s\S]+evolution\.css[\s\S]+js\/app\.js/);
});

test("changed, newly precached and removed HTML/CSS require a fresh worker version", () => {
  const old = snapshot(21, [asset("index.html", a), asset("styles.css", a), asset("old.html", b)]);
  const replacement = [asset("index.html", b), asset("styles.css", a), asset("new.html", b)];
  assert.throws(() => assess(old, snapshot(21, replacement)), /did not advance/);
  assert.deepEqual(assess(old, snapshot(22, replacement)), [
    root + "index.html", root + "new.html", root + "old.html"
  ]);
});

test("unmodified byte fingerprints do not require a new version", () => {
  const files = [asset("index.html", a), asset("style.css", b)];
  assert.deepEqual(assess(snapshot(21, files), snapshot(21, files)), []);
  assert.deepEqual(assess(snapshot(21, files), snapshot(22, files)), []);
});

test("version suffix reuse is not excused by renaming or unchanged content", () => {
  const files = [asset("index.html", a)];
  assert.throws(() => assess(snapshot(22, files), snapshot(22, files, "new-name")), /must increase/);
  assert.throws(() => assess(snapshot(22, files), snapshot(21, files)), /must increase/);
  assert.deepEqual(assess(snapshot(22, files), snapshot(25, files)), []);
});

test("pull request comparison uses the exact merge commit parent, not a PR head or different base", () => {
  const header = "tree " + a + "\nparent " + a + "\nparent " + b + "\nauthor Someone\n\nmessage";
  assert.doesNotThrow(() => verifyMerge(header, a));
  assert.throws(() => verifyMerge(header, b), /not the exact GitHub merge result/);
  assert.throws(() => verifyMerge("tree " + a + "\nparent " + a + "\n\nnot a merge", a), /not the exact/);
});
