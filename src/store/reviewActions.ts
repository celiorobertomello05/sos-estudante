import { accountReviewIssue, enrollmentReviewIssue, type AccountReviewDecision } from "../domain/rules";
import * as api from "../services/dataService";
import { signedUrl } from "../services/storageService";
import type { StoreCore } from "./core";

/** Validações do administrador: matrículas, contas (doadores e voluntários) e documentos. */
export function createReviewActions(core: StoreCore) {
  const { reviews, setReviews, run, isDemo, ensureActiveAccount } = core;

  const loadReviews = () =>
    run(async () => {
      ensureActiveAccount();
      const next = isDemo ? reviews : await api.loadPendingReviews();
      setReviews(next);
      return next;
    });

  const reviewEnrollment = (enrollmentId: string, decision: "verify" | "reject", note: string) =>
    run(async () => {
      ensureActiveAccount();
      const target = reviews.enrollments.find((item) => item.enrollmentId === enrollmentId);
      if (!target) throw new Error("BUSINESS_RULE: Esta matrícula já foi revisada.");
      const issue = enrollmentReviewIssue(decision, target, note);
      if (issue) throw new Error(`BUSINESS_RULE: ${issue}`);
      if (!isDemo) {
        await api.reviewEnrollment(enrollmentId, decision, note.trim());
        setReviews(await api.loadPendingReviews());
        return;
      }
      setReviews({ ...reviews, enrollments: reviews.enrollments.filter((item) => item.enrollmentId !== enrollmentId) });
    });

  /** Doador ou voluntário pendente: aprovar, recusar ou pedir correção (com motivo). */
  const reviewAccount = (profileId: string, decision: AccountReviewDecision, note: string) =>
    run(async () => {
      ensureActiveAccount();
      const target = reviews.accounts.find((item) => item.profileId === profileId);
      if (!target) throw new Error("BUSINESS_RULE: Este cadastro já foi revisado.");
      const issue = accountReviewIssue(decision, note);
      if (issue) throw new Error(`BUSINESS_RULE: ${issue}`);
      if (!isDemo) {
        await api.reviewAccount(profileId, decision, note.trim());
        setReviews(await api.loadPendingReviews());
        return;
      }
      const accounts =
        decision === "request_changes"
          ? reviews.accounts.map((item) => (item.profileId === profileId ? { ...item, reviewNote: note.trim() } : item))
          : reviews.accounts.filter((item) => item.profileId !== profileId);
      setReviews({ ...reviews, accounts });
    });

  /** Link temporário (1 hora) para a equipe abrir um documento em revisão. */
  const openReviewDocument = (path: string) =>
    run(async () => {
      if (isDemo) throw new Error("BUSINESS_RULE: Documentos não estão disponíveis no modo demonstração.");
      return signedUrl("documents", path);
    });

  return { loadReviews, reviewEnrollment, reviewAccount, openReviewDocument };
}
