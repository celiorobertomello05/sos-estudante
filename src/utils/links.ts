import { Alert, Linking } from "react-native";

/** Abre um link externo; se o aparelho não conseguir (ex.: sem app de e-mail), avisa o usuário. */
export function openUrlSafely(url: string, failureMessage = "Não foi possível abrir este link no aparelho.") {
  return Linking.openURL(url).catch(() => Alert.alert("Link indisponível", failureMessage));
}
