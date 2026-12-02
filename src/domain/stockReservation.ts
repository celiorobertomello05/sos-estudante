/** Reserva de estoque na aprovação. */
import type { ItemCategory, RequestItem, RequestStatus } from "./models";

/** Situações em que a quantidade aprovada já está reservada no estoque. */
export const requestStatusesHoldingStock: RequestStatus[] = ["approved", "separating", "ready"];

/**
 * Quanto de cada categoria já está reservado por pedidos aprovados e ainda
 * não entregues (o estoque só baixa na entrega). Espelha
 * `public.reserved_stock` (migration 20261110130000).
 */
export function reservedStockByCategory(
  requests: readonly { id: string; status: RequestStatus; items: readonly RequestItem[] }[],
  excludeRequestId?: string,
): Partial<Record<ItemCategory, number>> {
  const reserved: Partial<Record<ItemCategory, number>> = {};
  for (const request of requests) {
    if (request.id === excludeRequestId || !requestStatusesHoldingStock.includes(request.status)) continue;
    for (const item of request.items) {
      reserved[item.category] = (reserved[item.category] ?? 0) + item.quantityApproved;
    }
  }
  return reserved;
}

/**
 * Quantidades aprovadas limitadas ao saldo livre (estoque − reservas), na
 * mesma ordem do servidor (categoria, tamanho).
 */
export function allocateApprovedQuantities(
  items: readonly RequestItem[],
  stockByCategory: Partial<Record<ItemCategory, number>>,
  reserved: Partial<Record<ItemCategory, number>>,
): RequestItem[] {
  const used: Partial<Record<ItemCategory, number>> = {};
  const order = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.category.localeCompare(b.item.category) || a.item.size.localeCompare(b.item.size));
  const result = items.map((item) => ({ ...item }));
  for (const { item, index } of order) {
    const free = (stockByCategory[item.category] ?? 0) - (reserved[item.category] ?? 0) - (used[item.category] ?? 0);
    const approved = Math.max(0, Math.min(item.quantityRequested, free));
    used[item.category] = (used[item.category] ?? 0) + approved;
    result[index].quantityApproved = approved;
  }
  return result;
}

type StockLine = { category: ItemCategory; quantity: number };
type RequestHolding = { id: string; status: RequestStatus; items: readonly RequestItem[] };

/**
 * Saldo livre por categoria (estoque − reservas de pedidos aprovados, em
 * separação ou prontos), nunca negativo. É o número mostrado como "disponível".
 */
export function availableStockByCategory(
  stock: readonly StockLine[],
  requests: readonly RequestHolding[],
): Partial<Record<ItemCategory, number>> {
  const total: Partial<Record<ItemCategory, number>> = {};
  for (const item of stock) total[item.category] = (total[item.category] ?? 0) + item.quantity;
  const reserved = reservedStockByCategory(requests);
  const available: Partial<Record<ItemCategory, number>> = {};
  for (const category of Object.keys(total) as ItemCategory[]) {
    available[category] = Math.max(0, (total[category] ?? 0) - (reserved[category] ?? 0));
  }
  return available;
}

/** Soma do saldo livre de todas as categorias. */
export function totalAvailableStock(stock: readonly StockLine[], requests: readonly RequestHolding[]): number {
  return Object.values(availableStockByCategory(stock, requests)).reduce((sum, value) => sum + (value ?? 0), 0);
}
