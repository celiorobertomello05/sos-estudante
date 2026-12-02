import { useEffect, useState } from "react";
import Screen from "../../components/Screen";
import { EmptyState, Notice, Tabs, Txt } from "../../components/ui";
import { pendingAccountsOf } from "../../domain/rules";
import { useApp } from "../../store/AppStore";
import { AccountReviewCard } from "./AccountReviewCard";
import { EnrollmentReviewCard } from "./EnrollmentReviewCard";

type ReviewTab = "enrollments" | "collectors" | "donors";

/** Validações do administrador: matrículas com CadÚnico, voluntários e doadores. */
export function ReviewsScreen() {
  const app = useApp();
  const [tab, setTab] = useState<ReviewTab>("enrollments");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { loadReviews } = app;

  useEffect(() => {
    let active = true;
    loadReviews().then((result) => {
      if (!active) return;
      setLoading(false);
      setError(result.ok ? null : result.error ?? null);
    });
    return () => {
      active = false;
    };
    // Carrega uma vez ao abrir; as decisões já recarregam a lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { enrollments, accounts } = app.reviews;
  const collectors = pendingAccountsOf(accounts, "collector");
  const donors = pendingAccountsOf(accounts, "donor");
  const shownAccounts = tab === "donors" ? donors : collectors;

  return (
    <Screen tabs title="Validações">
      <Tabs
        onChange={setTab}
        options={[
          { value: "enrollments", label: "Matrículas", count: enrollments.length },
          { value: "collectors", label: "Voluntários", count: collectors.length },
          { value: "donors", label: "Doadores", count: donors.length },
        ]}
        value={tab}
      />
      {error ? <Notice icon="alert-circle-outline" title="Não foi possível carregar" body={error} tone="rose" /> : null}
      {loading ? <Txt center>Carregando…</Txt> : null}
      {!loading && tab === "enrollments" && enrollments.length === 0 ? (
        <EmptyState body="Nenhuma matrícula aguardando validação." icon="school-outline" title="Tudo em dia" />
      ) : null}
      {!loading && tab !== "enrollments" && shownAccounts.length === 0 ? (
        <EmptyState
          body={tab === "donors" ? "Nenhum cadastro de doador aguardando validação." : "Nenhum cadastro de voluntário aguardando aprovação."}
          icon="people-outline"
          title="Tudo em dia"
        />
      ) : null}
      {tab === "enrollments"
        ? enrollments.map((review) => <EnrollmentReviewCard key={review.enrollmentId} review={review} />)
        : shownAccounts.map((review) => <AccountReviewCard key={review.profileId} review={review} />)}
    </Screen>
  );
}
