/** Regras gerais de solicitação, triagem, conta e código de retirada. */
import type { AccountStatus, DonationStatus, RequestItem, RequestStatus, UserRole } from "./models";

export const RULES = {
  maxItemsPerRequest: 5,
  maxQuantityPerItem: 5,
  maxOpenRequestsPerStudent: 3,
  maxDonationQuantity: 50,
  pickupCodeLength: 4,
  lowStockThreshold: 15,
};

/** Tentativas erradas até o código de retirada bloquear (confirm_delivery). */
export const PICKUP_CODE_MAX_ATTEMPTS = 5;

export const REQUEST_STEPS = [
  "Solicitação enviada",
  "Solicitação analisada",
  "Itens separados",
  "Kit preparado",
  "Pronto para retirada",
  "Retirada realizada",
] as const;

/** Transições permitidas para a equipe de distribuição. */
export const allowedRequestTransitions: Record<RequestStatus, RequestStatus[]> = {
  in_review: ["approved", "cancelled"],
  approved: ["separating", "cancelled"],
  separating: ["ready", "cancelled"],
  ready: ["delivered"],
  delivered: [],
  cancelled: [],
};

export function canTransition(from: RequestStatus, to: RequestStatus) {
  return allowedRequestTransitions[from].includes(to);
}

export function isOpenRequest(status: RequestStatus) {
  return status !== "delivered" && status !== "cancelled";
}

/**
 * Doações que ainda aguardam triagem. Enquanto não existir a etapa formal de
 * recebimento, `scheduled` também conta: é o que `review_donation` aceita hoje.
 */
export const donationStatusesAwaitingTriage: DonationStatus[] = ["received", "scheduled"];

export function isAwaitingTriage(status: DonationStatus) {
  return donationStatusesAwaitingTriage.includes(status);
}

/** O que fica indisponível para cada papel enquanto o cadastro está em análise. */
const pendingOperations: Record<UserRole, string> = {
  student: "As solicitações de itens",
  donor: "O agendamento de doações",
  collector: "As operações de triagem e entrega",
  admin: "As validações e a gestão de pontos e atendimentos",
};

/**
 * Explica a uma conta não ativa por que as operações estão indisponíveis.
 * Retorna `null` para conta ativa. É experiência de uso: o servidor continua
 * recusando operações de contas pendentes ou bloqueadas.
 */
export function inactiveAccountNotice(role: UserRole, status: AccountStatus): { title: string; body: string } | null {
  if (status === "active") return null;
  if (status === "blocked") {
    return {
      title: "Conta bloqueada",
      body: "As operações estão suspensas para esta conta. Fale com o suporte em Ajuda para entender o motivo.",
    };
  }
  return {
    title: "Cadastro em análise",
    body: `${pendingOperations[role]} serão liberadas após a aprovação da instituição.`,
  };
}

export function validateRequestItems(items: RequestItem[]): string | null {
  if (items.length === 0) return "Selecione pelo menos um item.";
  if (items.length > RULES.maxItemsPerRequest) {
    return `Cada solicitação aceita até ${RULES.maxItemsPerRequest} itens.`;
  }
  const invalid = items.find(
    (item) =>
      !Number.isInteger(item.quantityRequested) ||
      item.quantityRequested < 1 ||
      item.quantityRequested > RULES.maxQuantityPerItem,
  );
  if (invalid) return `A quantidade por item deve ficar entre 1 e ${RULES.maxQuantityPerItem}.`;
  const uniqueItems = new Set(items.map((item) => `${item.category}\u0000${item.size}`));
  if (uniqueItems.size !== items.length) {
    return "Não adicione a mesma categoria e tamanho mais de uma vez.";
  }
  return null;
}

export function isValidPickupCode(value: string) {
  return new RegExp(`^\\d{${RULES.pickupCodeLength}}$`).test(value);
}

/**
 * Última etapa da linha do tempo garantidamente concluída em cada situação
 * (índice em REQUEST_STEPS). Cancelado não avança nenhuma etapa.
 */
const lastStepReachedByStatus: Record<RequestStatus, number> = {
  in_review: 0,
  approved: 1,
  separating: 2,
  ready: 4,
  delivered: 5,
  cancelled: -1,
};

/**
 * Etapas da linha do tempo com a marcação de concluída. Uma etapa anterior a
 * outra já concluída (ou ao ponto em que o pedido está) também está concluída,
 * mesmo que o evento dela não tenha data registrada.
 */
export function requestTimelineSteps(
  timeline: readonly { label: string; at?: string }[],
  status: RequestStatus,
): { label: string; at?: string; done: boolean }[] {
  const lastWithDate = timeline.reduce((last, step, index) => (step.at ? index : last), -1);
  const reached = Math.max(lastWithDate, lastStepReachedByStatus[status]);
  return timeline.map((step, index) => ({ label: step.label, at: step.at, done: index <= reached }));
}
