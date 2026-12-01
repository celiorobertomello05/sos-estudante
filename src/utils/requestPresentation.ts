import { categoryLabels } from "../domain/labels";
import type { ItemCategory, RequestItem, RequestStatus } from "../domain/models";

export function itemsSummary(items: readonly RequestItem[]) {
  return items
    .map((item) => {
      const quantity = item.quantityApproved || item.quantityRequested;
      const category = categoryLabels[item.category].replace(" escolar", "");
      const size = item.size === "Único" ? "" : item.size;
      return `${quantity}× ${category} ${size}`.trim();
    })
    .join(" + ");
}

/** Categorias de nome feminino, para a concordância de "pronta/pronto". */
const feminineCategories: readonly ItemCategory[] = ["camisa", "calca", "jaqueta"];

/**
 * Título do aviso de retirada com os itens reais do pedido: um único item vira
 * "2× Camisa pronta para retirada"; vários itens, "Pedido pronto para retirada".
 */
export function readyForPickupTitle(items: readonly RequestItem[]) {
  if (items.length !== 1) return "Pedido pronto para retirada";
  const [item] = items;
  const quantity = item.quantityApproved || item.quantityRequested;
  const category = categoryLabels[item.category].replace(" escolar", "");
  const ready = feminineCategories.includes(item.category) ? "pronta" : "pronto";
  return `${quantity}× ${category} ${ready} para retirada`;
}

/** Rótulos da próxima ação operacional; as transições válidas ficam no domínio. */
export const nextRequestAction: Partial<
  Record<RequestStatus, { to: RequestStatus; label: string }>
> = {
  in_review: { to: "approved", label: "Aprovar solicitação" },
  approved: { to: "separating", label: "Iniciar separação" },
  separating: { to: "ready", label: "Marcar como pronto" },
};
