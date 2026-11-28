import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const allowedDirect = new Set([
  "next", "react", "react-dom", "pg", "eslint", "@typescript-eslint/parser",
  "@types/node", "@types/react", "@types/react-dom", "@types/pg", "typescript",
]);
const forbidden = /(?:wallet|blockchain|altana|textilecredit|textile[-_/]|viem|ethers|web3|wagmi|rainbowkit|metamask|coinbase|solana|ethereum|porto|secp256k1|safe-global|opengsn|alchemy-sdk|thirdweb|(?:^|[\/@_-])(?:celo|bitcoin|permit2|x402|loopshouse|selfxyz|agentvault|ox)(?:$|[\/@_-]))/i;

export function verifyDependencies(manifest, lock, installed) {
  for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    for (const [name, version] of Object.entries(manifest[section] ?? {})) {
      if (!allowedDirect.has(name) || !/^\d+\.\d+\.\d+$/.test(version)) {
        throw new Error(`unapproved or unpinned dependency: ${name}`);
      }
      if (lock.packages?.[`node_modules/${name}`]?.version !== version) {
        throw new Error(`direct dependency differs from the lock: ${name}`);
      }
    }
  }
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (!path) continue;
    if (forbidden.test(path) || (entry.name && forbidden.test(entry.name))) {
      throw new Error(`prohibited lockfile dependency: ${path}`);
    }
    if (entry.link || !entry.resolved?.startsWith("https://registry.npmjs.org/") || !entry.integrity) {
      throw new Error(`unverified lockfile origin: ${path}`);
    }
  }
  function walk(tree) {
    for (const [name, child] of Object.entries(tree.dependencies ?? {})) {
      if (forbidden.test(name) || (child.name && forbidden.test(child.name))) {
        throw new Error(`prohibited installed dependency: ${name}`);
      }
      walk(child);
    }
  }
  walk(installed);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error("Use npm run guard");
  let installed;
  try {
    installed = JSON.parse(execFileSync(process.execPath, [npm, "ls", "--all", "--json"], {
      encoding: "utf8", maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"],
    }));
  } catch {
    throw new Error("Cannot verify the installed dependency tree");
  }
  verifyDependencies(manifest, lock, installed);
  console.log(`Dependency guard passed for ${Object.keys(lock.packages).length - 1} lockfile entries and the installed tree`);
}
