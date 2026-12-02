import { useEffect } from "react";
import Grid from "../../components/Grid";
import { ListRow, Pill, SectionTitle } from "../../components/ui";
import { activePoints } from "../../domain/pointVisibility";
import { pendingReviewCount } from "../../domain/rules";
import { useNav } from "../../navigation/Navigator";
import { useApp } from "../../store/AppStore";
import { spacing } from "../../theme";

/** Bloco do admin: validações, pontos de coleta, atendimentos e painel. */
export function AdminHome() {
  const app = useApp();
  const { go } = useNav();
  const { loadReviews } = app;
  const isActive = app.profile?.status === "active";

  useEffect(() => {
    // Atualiza o contador de pendências ao abrir o início.
    if (isActive) void loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  const pendingReviews = pendingReviewCount(app.reviews);
  const openTickets = app.tickets.filter((t) => t.status === "open").length;
  const active = activePoints(app.points).length;
  const inactive = app.points.length - active;

  return (
    <>
      <SectionTitle>Administração</SectionTitle>
      <ListRow
        detail="Matrículas com CadÚnico e cadastros de voluntários e doadores"
        icon="shield-checkmark-outline"
        onPress={() => go({ name: "reviews" })}
        title="Validações"
        tone="purple"
        trailing={pendingReviews > 0 ? <Pill label={`${pendingReviews} pendente${pendingReviews === 1 ? "" : "s"}`} tone="amber" /> : undefined}
      />
      <ListRow
        detail={`${active} ativo${active === 1 ? "" : "s"} · ${inactive} inativo${inactive === 1 ? "" : "s"}`}
        icon="location-outline"
        onPress={() => go({ name: "points" })}
        title="Pontos de coleta"
        tone="brand"
      />
      <ListRow
        detail={`${openTickets} aguardando resposta`}
        icon="chatbubbles-outline"
        onPress={() => go({ name: "support-tickets" })}
        title="Atendimentos"
        tone="trust"
      />
      <Grid gap={spacing.sm} minItemWidth={150}>
        <ListRow icon="stats-chart-outline" onPress={() => go({ name: "admin" })} title="Painel" tone="trust" />
        <ListRow icon="map-outline" onPress={() => go({ name: "impact-map" })} title="Mapa" tone="purple" />
      </Grid>
    </>
  );
}
