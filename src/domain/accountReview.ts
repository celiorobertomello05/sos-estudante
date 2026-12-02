/**
 * Validação de contas pelo administrador: doadores e voluntários nascem
 * pendentes e só operam depois da aprovação. O servidor (`review_account`)
 * repete estas regras e é a fonte de verdade.
 */
import type { AccountStatus, PendingAccountReview, PendingReviews, UserRole } from "./models";

export type AccountReviewDecision = "approve" | "reject" | "request_changes";

export const ACCOUNT_REVIEW_NOTE_MIN_LENGTH = 5;
export const ACCOUNT_REVIEW_NOTE_MAX_LENGTH = 300;

/** Papéis cuja conta passa pela validação do administrador no cadastro. */
export const rolesRequiringApproval: UserRole[] = ["donor", "collector"];

export function requiresAccountApproval(role: UserRole) {
  return rolesRequiringApproval.includes(role);
}

/** Status inicial de uma conta criada pelo cadastro. */
export function initialAccountStatus(role: UserRole): AccountStatus {
  return requiresAccountApproval(role) ? "pending" : "active";
}

/** Doar (agendar doação, manifestar interesse em necessidade) exige doador ativo. */
export function canDonate(role: UserRole, status: AccountStatus) {
  return role === "donor" && status === "active";
}

/** Recusar e pedir correção exigem motivo de 5 a 300 caracteres; aprovar, não. */
export function accountReviewIssue(decision: AccountReviewDecision, note: string): string | null {
  if (decision === "approve") return null;
  const length = note.trim().length;
  if (length < ACCOUNT_REVIEW_NOTE_MIN_LENGTH || length > ACCOUNT_REVIEW_NOTE_MAX_LENGTH) {
    return `Informe o motivo (${ACCOUNT_REVIEW_NOTE_MIN_LENGTH} a ${ACCOUNT_REVIEW_NOTE_MAX_LENGTH} caracteres).`;
  }
  return null;
}

/** Contas pendentes de um papel (abas Voluntários e Doadores). */
export function pendingAccountsOf(accounts: PendingAccountReview[], role: "donor" | "collector") {
  return accounts.filter((account) => account.role === role);
}

/** Total de validações pendentes (contador da home do administrador). */
export function pendingReviewCount(reviews: PendingReviews) {
  return reviews.enrollments.length + reviews.accounts.length;
}

/**
 * Aviso da correção pedida pelo administrador a uma conta pendente, com o
 * motivo. `null` quando não há correção pendente.
 */
export function accountCorrectionNotice(status: AccountStatus, reviewNote?: string): { title: string; body: string } | null {
  if (status !== "pending" || !reviewNote?.trim()) return null;
  return {
    title: "Correção solicitada",
    body: `${reviewNote.trim()} Reenvie em Meus documentos.`,
  };
}
