export interface PpfRollUsage {
  rollId?: string;
  rollName?: string;
  rollUsed: number;
}

export interface PpfRollStockRecord {
  _id?: unknown;
  id?: unknown;
  name?: string;
  stock?: number;
}

function asString(value: unknown): string {
  return value == null ? "" : String(value);
}

export function getPpfRollUsages(ppfItem: any): PpfRollUsage[] {
  const structuredUsages = Array.isArray(ppfItem?.rollsUsed) && ppfItem.rollsUsed.length > 0
    ? ppfItem.rollsUsed
    : ppfItem?.rollId
      ? [{
          rollId: ppfItem.rollId,
          rollName: ppfItem.rollName,
          rollUsed: ppfItem.rollUsed,
        }]
      : [];

  if (structuredUsages.length > 0) {
    return structuredUsages
      .map((usage: any) => ({
        rollId: asString(usage.rollId) || undefined,
        rollName: asString(usage.rollName).trim() || undefined,
        rollUsed: Number(usage.rollUsed),
      }))
      .filter((usage: PpfRollUsage) => Number.isFinite(usage.rollUsed) && usage.rollUsed > 0);
  }

  // Legacy job cards may only contain roll usage in the display name.
  return Array.from(
    String(ppfItem?.name || "").matchAll(/(?:Quantity:\s*)?([\d.]+)\s*sqft\s*\(from\s*(.*?)\)/gi),
  )
    .map((match) => ({
      rollName: match[2].trim() || undefined,
      rollUsed: Number(match[1]),
    }))
    .filter((usage) => Number.isFinite(usage.rollUsed) && usage.rollUsed > 0);
}

export function deductPpfRollUsages(
  rolls: PpfRollStockRecord[],
  usages: PpfRollUsage[],
): boolean {
  let modified = false;

  for (const usage of usages) {
    const rollId = usage.rollId?.trim();
    let roll: PpfRollStockRecord | undefined;

    if (rollId) {
      roll = rolls.find((candidate) =>
        asString(candidate._id) === rollId || asString(candidate.id) === rollId,
      );
    } else if (usage.rollName) {
      const matchingRolls = rolls.filter(
        (candidate) => asString(candidate.name).trim().toLowerCase() === usage.rollName!.trim().toLowerCase(),
      );
      if (matchingRolls.length === 1) roll = matchingRolls[0];
    }

    if (!roll) continue;
    const used = Number(usage.rollUsed);
    if (!Number.isFinite(used) || used <= 0) continue;

    roll.stock = Math.max(0, (Number(roll.stock) || 0) - used);
    modified = true;
  }

  return modified;
}
