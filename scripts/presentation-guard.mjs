import { readFileSync } from "node:fs";

const publicFiles = [
  "app/brand.ts",
  "app/page.tsx",
  "app/presentation/shell.tsx",
  "app/evidence/page.tsx",
  "app/agent/page.tsx",
  "README.md",
  "docs/SUBMISSION.md",
];

const prohibited = [
  "guaranteed savings",
  "proven traction",
  "production ready",
  "fully autonomous",
  "independently audited",
];

for (const file of publicFiles) {
  const source = readFileSync(file, "utf8");
  const copy = source.normalize("NFKC").toLowerCase().replace(/[\s\p{Pd}]+/gu, " ");
  for (const phrase of prohibited) {
    if (new RegExp(`\\b${phrase}\\b`, "u").test(copy)) {
      console.error(`${file}: prohibited public presentation phrase "${phrase}"`);
      process.exitCode = 1;
    }
  }
}
if (!process.exitCode) console.log(`Presentation guard checked ${publicFiles.length} public copy files`);
