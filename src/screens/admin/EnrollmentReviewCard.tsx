import { useState } from "react";
import { Alert, View } from "react-native";
import { Button, Card, Field, InfoRows, Notice, Row, Txt } from "../../components/ui";
import type { PendingEnrollmentReview } from "../../domain/models";
import { REVIEW_NOTE_MAX_LENGTH } from "../../domain/rules";
import { useApp } from "../../store/AppStore";
import { spacing } from "../../theme";
import { formatDateTime } from "../../utils/format";
import { DocumentList } from "./DocumentList";

/** Matrícula com CadÚnico: validar ou recusar com motivo (o aluno reenvia). */
export function EnrollmentReviewCard({ review }: { review: PendingEnrollmentReview }) {
  const app = useApp();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<"verify" | "reject" | null>(null);

  const decide = async (decision: "verify" | "reject") => {
    setBusy(decision);
    const result = await app.reviewEnrollment(review.enrollmentId, decision, note);
    setBusy(null);
    if (!result.ok) return Alert.alert("Não foi possível revisar", result.error);
    Alert.alert(
      decision === "verify" ? "Matrícula validada" : "Matrícula recusada",
      decision === "verify" ? `${review.studentName} já pode solicitar itens.` : "O estudante foi avisado com o motivo informado.",
    );
  };

  const confirmVerify = () =>
    Alert.alert("Validar matrícula?", "Confira a declaração e a folha resumo do CadÚnico antes de validar.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Validar", onPress: () => decide("verify") },
    ]);

  return (
    <Card>
      <Txt variant="h2">{review.studentName}</Txt>
      <InfoRows
        rows={[
          ["Escola", review.schoolName],
          ["Matrícula", review.enrollmentNumber],
          ["Série", review.grade],
          ["Validade", review.validUntil],
          ["Enviada em", formatDateTime(review.submittedAt)],
        ]}
      />
      {!review.documentPath || !review.cadUnicoPath ? (
        <Notice
          body="Só é possível validar com a declaração de matrícula e a folha resumo do CadÚnico."
          icon="alert-circle-outline"
          title="Documento obrigatório ausente"
          tone="rose"
        />
      ) : null}
      <Txt variant="label">Documentos</Txt>
      <DocumentList files={review.files} />
      <Field
        hint="Obrigatório para recusar. O estudante recebe este texto e reenvia os documentos."
        label="Motivo da recusa"
        maxLength={REVIEW_NOTE_MAX_LENGTH}
        multiline
        onChangeText={setNote}
        placeholder="Ex.: declaração ilegível, envie uma foto mais nítida."
        value={note}
      />
      <Row gap={spacing.sm}>
        <View style={{ flex: 1 }}>
          <Button disabled={busy !== null} label="Recusar" loading={busy === "reject"} onPress={() => decide("reject")} variant="secondary" />
        </View>
        <View style={{ flex: 1 }}>
          <Button disabled={busy !== null} label="Validar" loading={busy === "verify"} onPress={confirmVerify} />
        </View>
      </Row>
    </Card>
  );
}
