import type { UserRole } from "../../domain/models";
import { RULES, isAwaitingTriage, isOpenRequest, pendingReviewCount, totalAvailableStock } from "../../domain/rules";
import { activePoints } from "../../domain/pointVisibility";
import type { AppStore } from "../../store/AppStore";
import type { Shortcut } from "./Shortcuts";

/** Cabeçalho do início: subtítulo, números e atalhos de cada papel (antes, três ternários). */
export interface DashboardContent {
  subtitle: string;
  stats: [number | string, string][];
  shortcuts: Shortcut[];
}

export const dashboardContent: Record<UserRole, (app: AppStore) => DashboardContent> = {
  student: (app) => ({
    subtitle:
      app.enrollment?.status === "verified"
        ? `Matrícula ativa · ${app.enrollment.schoolName}`
        : "Envie sua declaração de matrícula para solicitar itens",
    stats: [
      [app.requests.filter((r) => isOpenRequest(r.status)).length, "Pedidos ativos"],
      [activePoints(app.points).filter((p) => p.openNow).length, "Pontos abertos"],
      [totalAvailableStock(app.stock, app.requests), "Itens disponíveis"],
    ],
    shortcuts: [
      { label: "Solicitar uniforme", icon: "clipboard-outline", tone: "trust", route: { name: "request" } },
      { label: "Pontos próximos", icon: "location-outline", tone: "brand", route: { name: "points" } },
      { label: "Meus pedidos", icon: "cube-outline", tone: "amber", route: { name: "requests" } },
    ],
  }),
  donor: (app) => ({
    subtitle: app.profile?.status === "pending" ? "Conta de doador aguardando validação" : "Obrigado por apoiar estudantes da sua região",
    stats: [
      [app.donations.reduce((sum, d) => sum + (d.status === "stocked" || d.status === "approved" ? d.quantity : 0), 0), "Itens doados"],
      [app.donations.filter((d) => d.status === "scheduled").length, "Agendadas"],
      [activePoints(app.points).length, "Pontos parceiros"],
    ],
    shortcuts: [
      { label: "Fazer doação", icon: "heart-outline", tone: "brand", route: { name: "donate" } },
      { label: "Necessidades", icon: "hand-left-outline", tone: "trust", route: { name: "needs" } },
      { label: "Impacto", icon: "analytics-outline", tone: "amber", route: { name: "impact-map" } },
    ],
  }),
  collector: (app) => ({
    subtitle: app.profile?.status === "active" ? "Equipe de voluntários" : "Conta de voluntário aguardando aprovação",
    stats: [
      [app.donations.filter((d) => isAwaitingTriage(d.status)).length, "Na triagem"],
      [app.requests.filter((r) => r.status === "ready").length, "Prontos"],
      [app.stock.filter((s) => s.quantity < RULES.lowStockThreshold).length, "Estoque baixo"],
    ],
    shortcuts: [
      { label: "Triagem", icon: "filter-outline", tone: "amber", route: { name: "triage" } },
      { label: "Estoque", icon: "cube-outline", tone: "brand", route: { name: "stock" } },
      { label: "Distribuição", icon: "car-outline", tone: "trust", route: { name: "distribution" } },
    ],
  }),
  admin: (app) => ({
    subtitle: "Administração · validações, pontos e atendimentos",
    stats: [
      [pendingReviewCount(app.reviews), "Validações"],
      [app.tickets.filter((t) => t.status === "open").length, "Atendimentos"],
      [activePoints(app.points).length, "Pontos ativos"],
    ],
    shortcuts: [
      { label: "Validações", icon: "shield-checkmark-outline", tone: "purple", route: { name: "reviews" } },
      { label: "Pontos de coleta", icon: "location-outline", tone: "brand", route: { name: "points" } },
      { label: "Atendimentos", icon: "chatbubbles-outline", tone: "trust", route: { name: "support-tickets" } },
    ],
  }),
};
