/** Regras dos atendimentos (suporte), iguais às da RPC answer_support_ticket. */
import type { LabelTone } from "./labels";
import type { SupportTicket, SupportTicketStatus } from "./models";

export const SUPPORT_ANSWER_MIN_LENGTH = 5;
export const SUPPORT_ANSWER_MAX_LENGTH = 1000;

export const ticketStatusMeta: Record<SupportTicketStatus, { label: string; tone: LabelTone }> = {
  open: { label: "Aberto", tone: "amber" },
  answered: { label: "Respondido", tone: "brand" },
  closed: { label: "Encerrado", tone: "neutral" },
};

/** Motivo para recusar a resposta da equipe, ou null se ela pode ser enviada. */
export function supportAnswerIssue(answer: string): string | null {
  const length = answer.trim().length;
  if (length < SUPPORT_ANSWER_MIN_LENGTH || length > SUPPORT_ANSWER_MAX_LENGTH) {
    return `A resposta precisa ter entre ${SUPPORT_ANSWER_MIN_LENGTH} e ${SUPPORT_ANSWER_MAX_LENGTH} caracteres.`;
  }
  return null;
}

/** Atendimentos do próprio usuário (a equipe recebe os de todos). */
export function ownTickets<T extends Pick<SupportTicket, "userId">>(tickets: readonly T[], userId: string): T[] {
  return tickets.filter((ticket) => ticket.userId === userId);
}

/**
 * Fila da equipe: abertos primeiro, do mais antigo ao mais novo (quem espera
 * há mais tempo é atendido antes); depois os demais, do mais recente.
 */
export function sortTicketsForTeam<T extends Pick<SupportTicket, "status" | "createdAt">>(tickets: readonly T[]): T[] {
  const time = (ticket: T) => new Date(ticket.createdAt).getTime();
  return [...tickets].sort((a, b) => {
    const aOpen = a.status === "open";
    const bOpen = b.status === "open";
    if (aOpen !== bOpen) return aOpen ? -1 : 1;
    return aOpen ? time(a) - time(b) : time(b) - time(a);
  });
}
