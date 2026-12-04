const assignedCode = "celo_a320d50f98ec";
const transactionHash = /^0x[0-9a-f]{64}$/u;
const positiveAtomic = /^[1-9][0-9]{0,77}$/u;

function exact(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function atomic(value: unknown): value is string {
  return typeof value === "string" && positiveAtomic.test(value);
}

// Offline shape and consistency check for a separately verified publication record.
export function readTierOneEvidence(file: unknown) {
  if (!exact(file, ["version", "textileConversion"]) || file.version !== 1) return null;
  const entry = file.textileConversion;
  if (!exact(entry, ["kind", "chainId", "transactionHash", "verification"]) ||
    entry.kind !== "textile_conversion" || entry.chainId !== 42220 ||
    typeof entry.transactionHash !== "string" || !transactionHash.test(entry.transactionHash) ||
    entry.transactionHash === "0x" + "0".repeat(64)) return null;

  const verified = entry.verification;
  if (!exact(verified, ["receiptTransactionHash", "receiptStatus", "blockNumber",
    "usdTDebitAtomic", "cngnCreditAtomic", "attributionCodes"]) ||
    verified.receiptTransactionHash !== entry.transactionHash || verified.receiptStatus !== "success" ||
    typeof verified.blockNumber !== "string" || !/^[1-9][0-9]{0,19}$/u.test(verified.blockNumber) ||
    !atomic(verified.usdTDebitAtomic) || BigInt(verified.usdTDebitAtomic) > 1000000n ||
    !atomic(verified.cngnCreditAtomic) || !Array.isArray(verified.attributionCodes) ||
    verified.attributionCodes.length !== 1 || verified.attributionCodes[0] !== assignedCode) return null;

  return {
    kind: entry.kind,
    transactionHash: entry.transactionHash,
    chainId: entry.chainId,
    blockNumber: verified.blockNumber,
    usdTDebitAtomic: verified.usdTDebitAtomic,
    cngnCreditAtomic: verified.cngnCreditAtomic,
    attributionCode: assignedCode,
  } as const;
}
