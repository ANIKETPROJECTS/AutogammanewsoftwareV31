export interface PpfChargeInput {
  standardPrice: number;
  customTotalPrice?: number;
  touchupMode?: boolean;
  touchupPrice?: number;
  wearAndTearFree?: boolean;
}

function nonNegativeAmount(value: number | undefined): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.max(0, amount) : 0;
}

export function calculatePpfCharge(input: PpfChargeInput): number {
  if (input.wearAndTearFree) return 0;
  if (input.touchupMode) return nonNegativeAmount(input.touchupPrice);
  if (input.customTotalPrice !== undefined) return nonNegativeAmount(input.customTotalPrice);
  return nonNegativeAmount(input.standardPrice);
}
