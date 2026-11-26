import type { ResellOrder } from "@shared/schema";

export interface ResellBuyerProfile {
  key: string;
  name: string;
  phone: string;
  gstin: string;
  sales: ResellOrder[];
  totalValue: number;
  lastSale: string;
}

export function getResellOrderTotal(order: ResellOrder) {
  if (order.grandTotal > 0) return order.grandTotal;
  const gst = order.gstType && order.gstType !== "None"
    ? Math.round(order.totalAmount * (order.gstPercentage || 0) / 100)
    : 0;
  return order.totalAmount + gst;
}

export function getResellBuyerKey(order: Pick<ResellOrder, "buyerName" | "buyerPhone">) {
  const phone = (order.buyerPhone || "").replace(/\D/g, "");
  return phone ? `phone:${phone}` : `name:${order.buyerName.trim().toLowerCase()}`;
}

export function buildResellBuyerProfiles(orders: ResellOrder[]): ResellBuyerProfile[] {
  const map = new Map<string, ResellBuyerProfile>();
  const orderedSales = [...orders].sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  for (const order of orderedSales) {
    const key = getResellBuyerKey(order);
    let buyer = map.get(key);
    if (!buyer) {
      buyer = {
        key,
        name: order.buyerName,
        phone: order.buyerPhone || "",
        gstin: order.buyerGstin || "",
        sales: [],
        totalValue: 0,
        lastSale: order.date,
      };
      map.set(key, buyer);
    }

    buyer.sales.push(order);
    buyer.totalValue += getResellOrderTotal(order);
    if ((order.date || "") > buyer.lastSale) {
      buyer.lastSale = order.date;
      buyer.name = order.buyerName;
      buyer.phone = order.buyerPhone || buyer.phone;
      buyer.gstin = order.buyerGstin || buyer.gstin;
    }
  }

  return Array.from(map.values()).sort((a, b) => b.lastSale.localeCompare(a.lastSale));
}
