import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = pkg.version;

const distRoot = path.join(root, "dist");
const stageDir = path.join(distRoot, "texpeel");
const chromeStage = path.join(distRoot, ".stage-chrome");
const firefoxStage = path.join(distRoot, ".stage-firefox");

for (const dir of [stageDir, chromeStage, firefoxStage, path.join(distRoot, "latex-copy")]) {
  fs.rmSync(dir, { recursive: true, force: true });
}
fs.mkdirSync(stageDir, { recursive: true });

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
  const src = path.join(root, rel);
  const dst = path.join(stageDir, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  const srcBuf = fs.readFileSync(src);
  const dstBuf = fs.readFileSync(dst);
  if (!srcBuf.equals(dstBuf)) {
    console.error(`Build verification failed: ${rel} differs after copy.`);
    process.exit(1);
  }
}

for (const entry of fs.readdirSync(distRoot)) {
  if (/\.(?:zip|xpi)$/i.test(entry)) {
    fs.rmSync(path.join(distRoot, entry), { force: true });
  }
}

function zipDirectory(srcDir, outPath) {
  if (process.platform === "win32") {
    const psStage = srcDir.replace(/[\\/]+$/, "").replace(/'/g, "''");
    const psOut = outPath.replace(/'/g, "''");
    execFileSync("powershell", [
      "-NoProfile",
      "-Command",
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; $src = '${psStage}'; $zip = [System.IO.Compression.ZipFile]::Open('${psOut}', 'Create'); try { Get-ChildItem -LiteralPath $src -Recurse -File | ForEach-Object { $entry = $_.FullName.Substring($src.Length + 1).Replace('\\', '/'); [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $_.FullName, $entry) | Out-Null } } finally { $zip.Dispose() }`
    ], { stdio: "inherit" });
  } else {
    execFileSync("zip", ["-r", "-q", outPath, "."], { cwd: srcDir, stdio: "inherit" });
  }
}

function stageStoreManifest(targetDir, transform) {
  fs.cpSync(stageDir, targetDir, { recursive: true });
  const manifestPath = path.join(targetDir, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  transform(manifest);
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

const zipPath = path.join(distRoot, `chrome-texpeel-v${version}.zip`);
const xpiPath = path.join(distRoot, `firefox-texpeel-v${version}.xpi`);

try {
  stageStoreManifest(chromeStage, m => { delete m.browser_specific_settings; });
  stageStoreManifest(firefoxStage, m => { delete m.minimum_chrome_version; });
  zipDirectory(chromeStage, zipPath);
  zipDirectory(firefoxStage, xpiPath);
} finally {
  fs.rmSync(chromeStage, { recursive: true, force: true });
  fs.rmSync(firefoxStage, { recursive: true, force: true });
}

console.log(`Built ${path.relative(root, zipPath)} and ${path.relative(root, xpiPath)}`);
