import type { UserRole } from "./models";

/** Ponto de coleta com o mínimo para decidir se aparece em listas, mapas e escolhas. */
interface PointWithStatus {
  active: boolean;
}

/** Selo de ponto inativo: o mesmo no cartão e no formulário da equipe. */
export const inactivePointBadge = { label: "Inativo", tone: "rose" } as const;

/** Só os pontos ativos (escolha de ponto em pedidos e doações, mapa). */
export function activePoints<T extends PointWithStatus>(points: readonly T[]): T[] {
  return points.filter((point) => point.active);
}

/**
 * Pontos que cada papel vê nas listas: o admin gerencia todos e o coletor
 * também os enxerga (inclusive os inativos, com selo "Inativo"); estudante e
 * doador veem só os ativos.
 */
export function visiblePointsFor<T extends PointWithStatus>(role: UserRole | null | undefined, points: readonly T[]): T[] {
  return role === "collector" || role === "admin" ? [...points] : activePoints(points);
}
