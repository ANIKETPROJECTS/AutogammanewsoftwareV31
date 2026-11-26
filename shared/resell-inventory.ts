export interface ResellStockItem {
  itemType: "Accessory" | "PPF";
  accessoryId?: string;
  quantity?: number;
  ppfBrandId?: string;
  ppfRollId?: string;
  sqft?: number;
}

export interface ResellStockChange {
  itemType: "Accessory" | "PPF";
  inventoryId: string;
  rollId?: string;
  /** Positive values deduct stock; negative values return stock. */
  quantityToDeduct: number;
}

function getItem(order: ResellStockItem | null | undefined) {
  if (!order) return undefined;
  if (order.itemType === "Accessory") {
    return {
      itemType: order.itemType,
      inventoryId: order.accessoryId || "",
      amount: Number(order.quantity) || 0,
      key: `Accessory:${order.accessoryId || ""}`,
    };
  }
  return {
    itemType: order.itemType,
    inventoryId: order.ppfBrandId || "",
    rollId: order.ppfRollId || "",
    amount: Number(order.sqft) || 0,
    key: `PPF:${order.ppfBrandId || ""}:${order.ppfRollId || ""}`,
  };
}

export function getResellStockChanges(
  previous: ResellStockItem | null | undefined,
  next: ResellStockItem | null | undefined,
): ResellStockChange[] {
  const oldItem = getItem(previous);
  const newItem = getItem(next);

  if (oldItem && newItem && oldItem.key === newItem.key) {
    const quantityToDeduct = newItem.amount - oldItem.amount;
    return quantityToDeduct
      ? [{ itemType: newItem.itemType, inventoryId: newItem.inventoryId, rollId: newItem.rollId, quantityToDeduct }]
      : [];
  }

  const changes: ResellStockChange[] = [];
  if (oldItem?.amount) {
    changes.push({
      itemType: oldItem.itemType,
      inventoryId: oldItem.inventoryId,
      rollId: oldItem.rollId,
      quantityToDeduct: -oldItem.amount,
    });
  }
  if (newItem?.amount) {
    changes.push({
      itemType: newItem.itemType,
      inventoryId: newItem.inventoryId,
      rollId: newItem.rollId,
      quantityToDeduct: newItem.amount,
    });
  }
  return changes;
}
