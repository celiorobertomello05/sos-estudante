import type { Donation, SupportRequest } from "./models";
import { isOpenRequest } from "./requestRules";

export function monthlyDonationSeries(
  donations: readonly Pick<Donation, "createdAt" | "quantity">[],
  now: Date,
) {
  return Array.from({ length: 7 }, (_, index) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (6 - index), 1));
    const label = month
      .toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" })
      .replace(".", "");
    const value = donations.reduce((total, donation) => {
      const createdAt = new Date(donation.createdAt);
      const sameMonth =
        createdAt.getUTCFullYear() === month.getUTCFullYear() &&
        createdAt.getUTCMonth() === month.getUTCMonth();
      return sameMonth ? total + donation.quantity : total;
    }, 0);

    return {
      month: label.charAt(0).toUpperCase() + label.slice(1),
      value,
    };
  });
}

/** Pedidos em aberto a partir dos quais um ponto conta como região de alta demanda. */
export const HIGH_DEMAND_OPEN_REQUESTS = 3;

/** Pontos com muitos pedidos ainda em aberto (aguardando, aprovados, em separação ou prontos). */
export function highDemandPointIds(
  requests: readonly Pick<SupportRequest, "pointId" | "status">[],
  threshold = HIGH_DEMAND_OPEN_REQUESTS,
): Set<string> {
  const open = new Map<string, number>();
  for (const request of requests) {
    if (isOpenRequest(request.status)) open.set(request.pointId, (open.get(request.pointId) ?? 0) + 1);
  }
  return new Set([...open].filter(([, count]) => count >= threshold).map(([id]) => id));
}
