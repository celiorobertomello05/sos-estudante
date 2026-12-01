import type { Enrollment, EnrollmentSubmission, SupportTicket, UserSettings } from "../domain/models";
import { supportAnswerIssue } from "../domain/support";
import * as api from "../services/dataService";
import { saveSettings } from "../services/preferencesService";
import { uploadFile } from "../services/storageService";
import { localId, protocol } from "../utils/format";
import type { StoreCore } from "./core";

/** Conta, ajuda e configurações. */
export function createAccountActions(core: StoreCore) {
  const { mode, profile, setProfile, data, settings, setSettings, patch, run, refresh, isDemo, ensureActiveAccount } = core;

  const openTicket = (subject: string, message: string) =>
    run(async () => {
      if (!isDemo) {
        const p = await api.openSupportTicket(subject, message);
        await refresh();
        return p;
      }
      const ticket: SupportTicket = {
        id: localId("tk"),
        protocol: protocol("SUP"),
        userId: profile?.id ?? "",
        subject,
        message,
        status: "open",
        createdAt: new Date().toISOString(),
      };
      patch({ tickets: [ticket, ...data.tickets] });
      return ticket.protocol;
    });

  /** Resposta da equipe (administrador ativo). O autor é avisado por notificação. */
  const answerTicket = (ticketId: string, answer: string) =>
    run(async () => {
      ensureActiveAccount();
      const issue = supportAnswerIssue(answer);
      if (issue) throw new Error(`BUSINESS_RULE: ${issue}`);
      const target = data.tickets.find((ticket) => ticket.id === ticketId);
      if (!target) throw new Error("BUSINESS_RULE: Atendimento não encontrado. Atualize a lista e tente novamente.");
      if (target.status !== "open") throw new Error("BUSINESS_RULE: Este atendimento já foi respondido.");
      if (!isDemo) {
        await api.answerSupportTicket(ticketId, answer.trim());
        return refresh();
      }
      const answeredAt = new Date().toISOString();
      patch({
        tickets: data.tickets.map((ticket) =>
          ticket.id === ticketId ? { ...ticket, answer: answer.trim(), answeredAt, status: "answered" } : ticket,
        ),
      });
    });

  const markAllRead = () =>
    run(async () => {
      if (!isDemo) await api.markNotificationsRead();
      patch({ notifications: data.notifications.map((n) => ({ ...n, read: true })) });
    });

  const updateSettings = (changes: Partial<UserSettings>) =>
    run(async () => {
      const next = { ...settings, ...changes };
      setSettings(next);
      await saveSettings(next);
      if (mode === "online" && profile) await api.saveSettings(profile.id, next);
    });

  const updateProfile = (fields: { fullName: string; phone: string; postalCode: string; address: string }, avatarUri?: string) =>
    run(async () => {
      if (!profile) return;
      if (mode === "online") {
        const avatarPath = avatarUri ? await uploadFile("avatars", `${profile.id}/avatar.jpg`, avatarUri, "image/jpeg") : undefined;
        await api.updateProfile(profile.id, { ...fields, avatarPath });
        return refresh();
      }
      setProfile({ ...profile, ...fields, avatarUri: avatarUri ?? profile.avatarUri });
    });

  const saveEnrollment = (enrollment: Enrollment, documentUri?: string, cadUnicoUri?: string) =>
    run(async () => {
      if (!profile) return;
      if (!cadUnicoUri && !data.enrollment?.hasCadUnico) {
        throw new Error("BUSINESS_RULE: Anexe a folha resumo do CadÚnico.");
      }
      if (mode === "online") {
        const path = documentUri
          ? await uploadFile("documents", `${profile.id}/matricula-${Date.now()}.jpg`, documentUri, "image/jpeg")
          : undefined;
        const cadUnicoPath = cadUnicoUri
          ? await uploadFile("documents", `${profile.id}/cadunico-${Date.now()}.jpg`, cadUnicoUri, "image/jpeg")
          : undefined;
        await api.saveEnrollment(profile.id, enrollment, path, cadUnicoPath);
        return refresh();
      }
      const submittedAt = new Date().toISOString();
      const submission: EnrollmentSubmission = {
        ...enrollment,
        id: localId("enr"),
        status: "verified",
        documentUri,
        hasCadUnico: true,
        isActive: true,
        createdAt: submittedAt,
      };
      patch({
        enrollment: submission,
        enrollmentHistory: [
          submission,
          ...data.enrollmentHistory.map((item) => ({ ...item, isActive: false })),
        ],
      });
    });

  return { openTicket, answerTicket, markAllRead, updateSettings, updateProfile, saveEnrollment };
}
