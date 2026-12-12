"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

function resolveMessage(value, messages) {
  const match = typeof value === "string" && value.match(/^__MSG_([A-Za-z0-9_@]+)__$/);
  return match ? messages[match[1]]?.message : value;
}

test("manifest metadata and version match package and store limits", () => {
  assert.equal(manifest.version, pkg.version);
  assert.equal(manifest.default_locale, "en");
  const localesDir = path.join(root, "_locales");
  const locales = fs.readdirSync(localesDir).sort();
  assert.deepEqual(locales, ["en", "zh_CN"]);
  for (const locale of locales) {
    const messages = JSON.parse(fs.readFileSync(path.join(localesDir, locale, "messages.json"), "utf8"));
    const name = resolveMessage(manifest.name, messages);
    const description = resolveMessage(manifest.description, messages);
    assert.equal(name, "TeXpeel", `Unexpected localized name for ${locale}`);
    assert.equal(typeof description, "string", `Missing localized description for ${locale}`);
    assert.ok(description.length > 0 && description.length <= 132, `Invalid description length for ${locale}`);
  }
});

test("browser version constraints and Firefox data collection metadata are valid", () => {
  const hasWorld = (manifest.content_scripts || []).some(script => script.world !== undefined);
  if (hasWorld) {
    assert.ok(Number.parseFloat(manifest.minimum_chrome_version) >= 111);
  }
  const gecko = manifest.browser_specific_settings?.gecko;
  assert.ok(gecko?.id && !gecko.id.endsWith("@local"));
  assert.ok(Number.parseFloat(gecko.strict_min_version) >= 140);
  assert.ok(gecko.data_collection_permissions?.required?.includes("none"));
});

test("all referenced icons, scripts, stylesheets and web_accessible_resources exist", () => {
  for (const file of Object.values(manifest.icons || {})) {
    assert.ok(fs.existsSync(path.join(root, file)), `Missing icon asset: ${file}`);
  }
  for (const script of manifest.content_scripts || []) {
    for (const file of [...(script.js || []), ...(script.css || [])]) {
      assert.ok(fs.existsSync(path.join(root, file)), `Missing content script asset: ${file}`);
    }
  }
  for (const entry of manifest.web_accessible_resources || []) {
    for (const file of entry.resources || []) {
      assert.ok(fs.existsSync(path.join(root, file)), `Missing web accessible resource: ${file}`);
    }
  }
});

test("dist/texpeel files match root source files byte-for-byte", () => {
  const distDir = path.join(root, "dist", "texpeel");
  if (!fs.existsSync(distDir)) return;
  const files = [
    "manifest.json",
    "content.js",
    "content.css",
    "renderer.js",
    "README.md",
    path.join("_locales", "en", "messages.json"),
    path.join("_locales", "zh_CN", "messages.json"),
    path.join("icons", "icon-16.png"),
    path.join("icons", "icon-32.png"),
    path.join("icons", "icon-48.png"),
    path.join("icons", "icon-128.png"),
    path.join("vendor", "katex.min.js"),
    path.join("vendor", "LICENSE-KaTeX.txt")
  ];
  for (const rel of files) {
    const srcBuf = fs.readFileSync(path.join(root, rel));
    const distPath = path.join(distDir, rel);
    assert.ok(fs.existsSync(distPath), `Missing dist file: ${rel}`);
    const distBuf = fs.readFileSync(distPath);
    assert.ok(srcBuf.equals(distBuf), `File drift in dist/texpeel/${rel}`);
  }
});
