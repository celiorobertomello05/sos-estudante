import { useState } from "react";
import { Alert } from "react-native";
import Screen from "../../components/Screen";
import { Button, EmptyState, Field, Notice, Pill, Txt } from "../../components/ui";
import { POINT_LIMITS, pointInputIssue } from "../../domain/pointRegistration";
import { inactivePointBadge } from "../../domain/pointVisibility";
import { useNav } from "../../navigation/Navigator";
import { useApp } from "../../store/AppStore";

/**
 * Cadastro (`point-new`) e edição (`point-edit`) de ponto de coleta pela equipe.
 * O aparelho localiza o endereço no mapa. Na edição, o ponto pode ser desativado
 * ou reativado; estudantes com pedido em aberto ali recebem aviso do servidor.
 */
export function PointFormScreen() {
  const app = useApp();
  const { back, route } = useNav();
  const editingId = route.name === "point-edit" ? route.id : null;
  const point = editingId ? app.points.find((p) => p.id === editingId) : undefined;
  const [name, setName] = useState(point?.name ?? "");
  const [address, setAddress] = useState(point?.address ?? "");
  const [district, setDistrict] = useState(point?.district ?? "");
  const [hours, setHours] = useState(point?.hours ?? "");
  const [capacity, setCapacity] = useState(point ? String(point.capacity) : "");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);

  if (editingId && !point) {
    return (
      <Screen title="Editar ponto de coleta">
        <EmptyState body="Este ponto de coleta não foi encontrado." icon="search-outline" title="Não encontrado" />
      </Screen>
    );
  }

  const save = async () => {
    const input = { name, address, district, hours, capacity };
    const issue = pointInputIssue(input);
    if (issue) return setError(issue);
    setError(null);
    setLoading(true);
    const result = editingId ? await app.updatePoint(editingId, input) : await app.createPoint(input);
    setLoading(false);
    if (!result.ok) return setError(result.error ?? "Não foi possível salvar agora. Tente novamente.");
    if (editingId) {
      Alert.alert("Ponto atualizado", "Quem tiver pedido em aberto aqui será avisado.", [{ text: "OK", onPress: back }]);
    } else {
      Alert.alert("Ponto cadastrado", "O ponto já aparece em Locais de retirada e no mapa.", [{ text: "OK", onPress: back }]);
    }
  };

  const toggleActive = () => {
    if (!point) return;
    const next = !point.active;
    const apply = async () => {
      setError(null);
      setToggling(true);
      const result = await app.setPointActive(point.id, next);
      setToggling(false);
      if (!result.ok) setError(result.error ?? "Não foi possível alterar o ponto agora. Tente novamente.");
    };
    Alert.alert(
      next ? "Reativar ponto?" : "Desativar ponto?",
      next
        ? "O ponto volta a aparecer para estudantes e doadores."
        : "O ponto deixa de aparecer para estudantes e doadores. Quem tem pedido em aberto aqui será avisado.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: next ? "Reativar" : "Desativar", style: next ? "default" : "destructive", onPress: () => void apply() },
      ],
    );
  };

  const edit = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setError(null);
  };

  return (
    <Screen title={editingId ? "Editar ponto de coleta" : "Cadastrar ponto de coleta"}>
      {point && !point.active ? <Pill label={inactivePointBadge.label} tone={inactivePointBadge.tone} /> : null}
      <Txt>Informe os dados do local. Procuramos o endereço no mapa para posicionar o ponto automaticamente.</Txt>
      <Field label="Nome do ponto" maxLength={POINT_LIMITS.name.max} onChangeText={edit(setName)} placeholder="Ex.: Escola Municipal Centro" required value={name} />
      <Field label="Endereço" maxLength={POINT_LIMITS.address.max} onChangeText={edit(setAddress)} placeholder="Rua, número e cidade" required value={address} />
      <Field label="Bairro" maxLength={POINT_LIMITS.district.max} onChangeText={edit(setDistrict)} required value={district} />
      <Field label="Horário de funcionamento" maxLength={POINT_LIMITS.hours.max} onChangeText={edit(setHours)} placeholder="Ex.: Seg a Sex, 9h às 17h" required value={hours} />
      <Field hint={`De ${POINT_LIMITS.capacity.min} a ${POINT_LIMITS.capacity.max} lotes por semana`} keyboardType="number-pad" label="Capacidade" maxLength={3} onChangeText={edit(setCapacity)} required value={capacity} />
      {error ? <Notice icon="alert-circle-outline" title="Confira os dados" body={error} tone="rose" /> : null}
      <Button label={editingId ? "Salvar alterações" : "Cadastrar ponto"} loading={loading} onPress={save} />
      {point ? (
        <Button
          icon={point.active ? "pause-circle-outline" : "play-circle-outline"}
          label={point.active ? "Desativar ponto" : "Reativar ponto"}
          loading={toggling}
          onPress={toggleActive}
          variant="secondary"
        />
      ) : null}
    </Screen>
  );
}
