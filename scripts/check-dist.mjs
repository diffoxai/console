// What a build must be before it is published, read off `dist/` itself:
// - the page carries no script of its own, so the server can allow the console's files and nothing else;
// - everything the page loads is under the address the console is served from;
// - every file the page names is there;
// - the licence text of every package the console depends on is in `licenses.txt`, which goes wherever the build goes.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BASE = "/console/";
const html = readFileSync("dist/index.html", "utf8");
const problems = [];

const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
if (scripts.length === 0) problems.push("the page loads no script at all");
for (const [, attributes, body] of scripts) {
  if (!/\bsrc=/.test(attributes) || body.trim() !== "") problems.push(`a script written into the page: <script${attributes}>`);
}
if (/\son[a-z]+=/.test(html) || /<style\b/.test(html)) problems.push("an inline handler or style in the page");

const loaded = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
for (const address of loaded) {
  if (!address.startsWith(BASE)) {
    problems.push(`${address} is not under ${BASE}`);
  } else if (!existsSync(join("dist", address.slice(BASE.length)))) {
    problems.push(`${address} is named by the page and is not in the build`);
  }
}
if (!loaded.some((address) => address === `${BASE}theme.js`)) problems.push("the theme script is not loaded");

const licences = existsSync("dist/licenses.txt") ? readFileSync("dist/licenses.txt", "utf8") : "";
const depended = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).dependencies);
for (const name of depended) {
  if (!licences.includes(`\n## ${name} - `)) problems.push(`the licence of ${name} is not in licenses.txt`);
}

if (problems.length > 0) {
  console.error(problems.map((problem) => `dist: ${problem}`).join("\n"));
  process.exit(1);
}
console.log(`dist: ${loaded.length} addresses, all under ${BASE} and all there; no script written into the page; ${depended.length} licences`);
