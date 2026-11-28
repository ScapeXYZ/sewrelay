import assert from "node:assert/strict";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "../server/credentials.ts";
import { financialExecutionEnabled } from "../server/foundation.ts";
import { verifyDependencies } from "../scripts/dependency-guard.mjs";

test("synthetic owner password salts vary and scrypt verifies only the exact password", async () => {
  const fixture = "synthetic-password-fixture";
  const first = await hashPassword(fixture);
  const second = await hashPassword(fixture);
  assert.notDeepEqual(first.salt, second.salt);
  assert.notDeepEqual(first.hash, second.hash);
  assert.equal(await verifyPassword(fixture, first.salt, first.hash), true);
  assert.equal(await verifyPassword("synthetic-wrong-password", first.salt, first.hash), false);
});

test("the phase configuration keeps financial execution disabled", () => {
  assert.equal(financialExecutionEnabled, false);
});

test("dependency guard denies prohibited direct, lockfile and installed transitive dependencies", () => {
  assert.throws(() => verifyDependencies({ dependencies: { viem: "1.0.0" } }, {}, {}));
  for (const name of ["ethers", "viem", "@altananetwork/sdk", "web3", "@celo/contractkit"]) {
    assert.throws(() => verifyDependencies({}, { packages: { [`node_modules/pg/node_modules/${name}`]: {} } }, {}));
    assert.throws(() => verifyDependencies({}, { packages: {} }, {
      dependencies: { pg: { dependencies: { [name]: {} } } },
    }));
  }
  assert.throws(() => verifyDependencies({}, { packages: { "node_modules/bad": {
    version: "1.0.0", resolved: "https://example.invalid/package.tgz", integrity: "fixture",
  } } }, {}));
});
