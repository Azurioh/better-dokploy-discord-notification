import { globSync, readFileSync } from "node:fs";

const SERVER_OUTPUT = ".output/server";
const INVENTORY = /^- `([^\x60]+)` (.+)$/gm;
const PACKAGE_SOURCE =
  /^\s*\/\/ node_modules\/\.pnpm\/[^/]+?@([^/_]+)[^/]*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//gm;
const notices = readFileSync("THIRD_PARTY_NOTICES.md", "utf8");
const inventory = new Map(
  [...notices.matchAll(INVENTORY)].map(([, name, versions]) => [
    name,
    versions.split(", "),
  ]),
);
const bundled = new Map();
for (const file of globSync("**/*.mjs", {
  cwd: SERVER_OUTPUT,
  exclude: ["node_modules/**"],
})) {
  const bundle = readFileSync(`${SERVER_OUTPUT}/${file}`, "utf8");
  for (const [, version, name] of bundle.matchAll(PACKAGE_SOURCE)) {
    bundled.set(`${name}@${version}`, { name, version });
  }
}
if (!bundled.size) {
  console.error("No package source markers found in the server build.");
  process.exitCode = 1;
}

// Nitro also copies native packages outside the JavaScript bundles.
for (const file of globSync("node_modules/**/package.json", {
  cwd: SERVER_OUTPUT,
})) {
  const { name, version } = JSON.parse(
    readFileSync(`${SERVER_OUTPUT}/${file}`, "utf8"),
  );
  if (name && version) {
    bundled.set(`${name}@${version}`, { name, version });
  }
}

for (const { name, version } of bundled.values()) {
  if (!inventory.get(name)?.includes(version)) {
    console.error(`Missing production notice for ${name} ${version}.`);
    process.exitCode = 1;
  }
}
