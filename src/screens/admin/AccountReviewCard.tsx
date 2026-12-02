import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, Card, Field, InfoRows, Notice, Row, Txt } from "../../components/ui";
import type { PendingAccountReview } from "../../domain/models";
import { ACCOUNT_REVIEW_NOTE_MAX_LENGTH, accountReviewIssue, type AccountReviewDecision } from "../../domain/rules";
import { useApp } from "../../store/AppStore";
import { spacing } from "../../theme";
import { formatDateTime, maskPhone } from "../../utils/format";
import { DocumentList } from "./DocumentList";

const donorKindLabel = { individual: "Pessoa física", company: "Empresa" } as const;

/** Textos da confirmação de cada decisão, por papel. */
function confirmation(review: PendingAccountReview, decision: AccountReviewDecision) {
  const isDonor = review.role === "donor";
  if (decision === "approve") {
    return {
      title: isDonor ? "Aprovar doador?" : "Aprovar voluntário?",
      body: isDonor
        ? `${review.fullName} poderá agendar doações e atender necessidades.`
        : `${review.fullName} terá acesso à triagem, ao estoque e às entregas.`,
      action: "Aprovar",
    };
  }
  if (decision === "reject") {
    return { title: "Recusar cadastro?", body: "A conta ficará bloqueada.", action: "Recusar" };
  }
  return {
    title: "Pedir correção?",
    body: "A conta continua em análise e a pessoa vê o motivo para reenviar em Meus documentos.",
    action: "Pedir correção",
  };
}

/** Doador ou voluntário pendente: aprovar, pedir correção ou recusar. */
export function AccountReviewCard({ review }: { review: PendingAccountReview }) {
  const app = useApp();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<AccountReviewDecision | null>(null);

  const submit = async (decision: AccountReviewDecision) => {
    setBusy(decision);
    const result = await app.reviewAccount(review.profileId, decision, note);
    setBusy(null);
    if (!result.ok) return Alert.alert("Não foi possível revisar", result.error);
    if (decision === "request_changes") {
      setNote("");
      Alert.alert("Correção solicitada", "A pessoa foi avisada com o motivo informado.");
    }
  };

  const decide = (decision: AccountReviewDecision) => {
    const issue = accountReviewIssue(decision, note);
    if (issue) return Alert.alert("Motivo obrigatório", issue);
    const text = confirmation(review, decision);
    Alert.alert(text.title, text.body, [
      { text: "Cancelar", style: "cancel" },
      { text: text.action, style: decision === "reject" ? "destructive" : "default", onPress: () => submit(decision) },
    ]);
  };

  const rows: [string, string][] = [
    ["Perfil", review.role === "donor" ? "Doador" : "Voluntário"],
    ...(review.donorKind ? [["Tipo", donorKindLabel[review.donorKind]] as [string, string]] : []),
    ["E-mail", review.email],
    ["Telefone", maskPhone(review.phone)],
    ["Cadastro em", formatDateTime(review.createdAt)],
  ];

  return (
    <Card>
      <Txt variant="h2">{review.fullName}</Txt>
      <InfoRows rows={rows} />
      {review.reviewNote ? (
        <Notice body={review.reviewNote} icon="create-outline" title="Correção já solicitada" tone="amber" />
      ) : null}
      <Txt variant="label">Documentos</Txt>
      <DocumentList files={review.files} />
      <Field
        hint="Obrigatório para pedir correção ou recusar. A pessoa recebe este texto."
        label="Motivo"
        maxLength={ACCOUNT_REVIEW_NOTE_MAX_LENGTH}
        multiline
        onChangeText={setNote}
        placeholder="Ex.: documento com foto ilegível, envie uma foto mais nítida."
        value={note}
      />
      <Button
        disabled={busy !== null}
        label="Pedir correção"
        loading={busy === "request_changes"}
        onPress={() => decide("request_changes")}
        variant="secondary"
      />
      <Row gap={spacing.sm}>
        <View style={{ flex: 1 }}>
          <Button disabled={busy !== null} label="Recusar" loading={busy === "reject"} onPress={() => decide("reject")} variant="secondary" />
        </View>
        <View style={{ flex: 1 }}>
          <Button disabled={busy !== null} label="Aprovar" loading={busy === "approve"} onPress={() => decide("approve")} />
        </View>
      </Row>
    </Card>
  );
}
