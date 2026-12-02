import { useState } from "react";
import { Alert } from "react-native";
import Screen from "../../components/Screen";
import { Button, Card, EmptyState, Field, Pill, Row, Txt } from "../../components/ui";
import type { SupportTicket } from "../../domain/models";
import { SUPPORT_ANSWER_MAX_LENGTH, sortTicketsForTeam, supportAnswerIssue, ticketStatusMeta } from "../../domain/support";
import { useApp } from "../../store/AppStore";
import { formatDateTime } from "../../utils/format";

function TicketCard({ ticket }: { ticket: SupportTicket }) {
  const app = useApp();
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const meta = ticketStatusMeta[ticket.status];

  const send = async () => {
    const issue = supportAnswerIssue(answer);
    if (issue) return Alert.alert("Resposta incompleta", issue);
    setBusy(true);
    const result = await app.answerTicket(ticket.id, answer);
    setBusy(false);
    if (!result.ok) return Alert.alert("Não foi possível responder", result.error);
    setAnswer("");
    Alert.alert("Resposta enviada", `O autor do atendimento ${ticket.protocol} foi avisado por notificação.`);
  };

  return (
    <Card>
      <Row style={{ justifyContent: "space-between" }}>
        <Txt variant="caption">{`${ticket.protocol} · ${formatDateTime(ticket.createdAt)}`}</Txt>
        <Pill label={meta.label} tone={meta.tone} />
      </Row>
      <Txt variant="h2">{ticket.subject}</Txt>
      <Txt>{ticket.message}</Txt>
      {ticket.answer ? (
        <>
          <Txt variant="label">{`Resposta${ticket.answeredAt ? ` · ${formatDateTime(ticket.answeredAt)}` : ""}`}</Txt>
          <Txt>{ticket.answer}</Txt>
        </>
      ) : null}
      {ticket.status === "open" ? (
        <>
          <Field
            hint="O autor recebe este texto e um aviso nas notificações."
            label="Resposta"
            maxLength={SUPPORT_ANSWER_MAX_LENGTH}
            multiline
            onChangeText={setAnswer}
            value={answer}
          />
          <Button label="Enviar resposta" loading={busy} onPress={send} />
        </>
      ) : null}
    </Card>
  );
}

/** Atendimentos para a equipe: abertos primeiro, com campo de resposta. */
export function SupportTicketsScreen() {
  const app = useApp();
  const tickets = sortTicketsForTeam(app.tickets);
  const openCount = tickets.filter((ticket) => ticket.status === "open").length;

  return (
    <Screen title="Atendimentos">
      <Txt variant="small">
        {openCount === 1 ? "1 atendimento aguardando resposta." : `${openCount} atendimentos aguardando resposta.`}
      </Txt>
      {tickets.length === 0 ? (
        <EmptyState body="Quando alguém pedir ajuda pelo aplicativo, o atendimento aparece aqui." icon="chatbubbles-outline" title="Nenhum atendimento" />
      ) : (
        tickets.map((ticket) => <TicketCard key={ticket.id} ticket={ticket} />)
      )}
    </Screen>
  );
}
