const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.resolve(__dirname, "../..");
const output = path.join(root, "generated-artifacts/store-submission");
const listing = JSON.parse(fs.readFileSync(path.join(__dirname, "listing.json"), "utf8"));
const checklist = fs.readFileSync(path.join(__dirname, "CHECKLIST.md"), "utf8");
const limits = [
  ["App name", listing.appName, 30],
  ["Apple subtitle", listing.apple.subtitle, 30],
  ["Apple keywords", listing.apple.keywords, 100],
  ["Apple promotional text", listing.apple.promotionalText, 170],
  ["Apple description", listing.apple.description, 4000],
  ["Google short description", listing.google.shortDescription, 80],
  ["Google full description", listing.google.fullDescription, 4000],
];
for (const [name, text, max] of limits) {
  if (!text || [...text].length > max) throw new Error(`${name} exceeds its text limit`);
}
fs.mkdirSync(output, { recursive: true });
const icon = path.join(root, "artifacts/my-kirayedaar/assets/images/icon.png");
for (const [file, size] of [["apple-icon-1024.png", 1024], ["google-icon-512.png", 512]]) {
  execFileSync("convert", [icon, "-resize", `${size}x${size}!`,
    "-background", "#F7F5EF", "-alpha", "remove", "-alpha", "off",
    "-colorspace", "sRGB", "-depth", "8",
    `${size === 512 ? "PNG32" : "PNG24"}:${path.join(output, file)}`]);
}
const bold = path.join(root, "artifacts/my-kirayedaar/node_modules/@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf");
const regular = path.join(root, "artifacts/my-kirayedaar/node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf");
execFileSync("convert", ["-size", "1024x500", "xc:#F7F5EF",
  "(", icon, "-resize", "230x230", ")", "-geometry", "+46+125", "-composite",
  "-font", bold, "-fill", "#173F3B", "-pointsize", "58", "-annotate", "+302+202", "My Kirayedar",
  "-font", regular, "-pointsize", "26", "-annotate", "+306+260", "Tenant and rent management",
  "-pointsize", "22", "-fill", "#566C65", "-annotate", "+306+315", "Records. Rent. Deposits. Documents.",
  "-alpha", "off", "-colorspace", "sRGB", "-depth", "8",
  `PNG24:${path.join(output, "google-feature-1024x500.png")}`]);
fs.copyFileSync(path.join(__dirname, "listing.json"), path.join(output, "listing.json"));
fs.copyFileSync(path.join(__dirname, "CHECKLIST.md"), path.join(output, "CHECKLIST.md"));
const escape = value => String(value).replace(/[&<>"']/g, c =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const image = fs.readFileSync(path.join(output, "google-feature-1024x500.png")).toString("base64");
const blocks = [
  ["App name", listing.appName], ["Apple subtitle", listing.apple.subtitle],
  ["Apple keywords", listing.apple.keywords], ["Apple promotional text", listing.apple.promotionalText],
  ["Apple description", listing.apple.description], ["Google short description", listing.google.shortDescription],
  ["Google full description", listing.google.fullDescription],
];
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>My Kirayedar — Store submission pack</title>
<style>body{max-width:960px;margin:36px auto;padding:0 24px;font:16px/1.65 system-ui;color:#173f3b;background:#f7f5ef}img{width:100%;border-radius:16px}h1,h2{line-height:1.25}section{background:white;padding:24px;border:1px solid #dbe2dc;border-radius:12px;margin:20px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;color:#263c36}.warning{padding:16px;border-left:5px solid #cf5e49;background:#fff0e9}small{color:#566c65}</style>
<h1>My Kirayedar</h1><p>App Store &amp; Google Play submission pack</p><p class="warning"><strong>DRAFT — NOT READY TO SUBMIT.</strong> Backend access is restricted, production-data review and privacy/recovery clearance remain open, and native purchases and signed builds are unfinished.</p>
<img alt="My Kirayedar promotional feature graphic, not an app screenshot" src="data:image/png;base64,${image}">
<h2>Copy-ready listing fields</h2>${blocks.map(([title,text]) => `<section><h3>${escape(title)}</h3><pre>${escape(text)}</pre><small>${[...text].length} characters</small></section>`).join("")}
<h2>Submission checklist and disclosure worksheet</h2><section><pre>${escape(checklist)}</pre></section>
<p><small>Metadata and artwork preparation only. No store submission, native binary, purchase, data cleanup or launch approval has been performed by this pack.</small></p></html>`;
fs.writeFileSync(path.join(output, "store-submission-pack.html"), html);
console.log(JSON.stringify({ output: "generated-artifacts/store-submission",
  textLengths: limits.map(([name,text,max])=>({name,characters:[...text].length,limit:max})),
  status: "draft-not-submission-ready" }, null, 2));
