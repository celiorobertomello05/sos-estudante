import { Alert, Platform } from "react-native";
import type { AlertButton } from "react-native";

/**
 * No react-native-web `Alert.alert` não mostra nada, e confirmações (sair,
 * cancelar pedido, validar matrícula) ficavam sem efeito. Na web, usa os
 * diálogos do navegador: um botão → aviso; dois ou mais → confirmação, em que
 * "OK" aciona o primeiro botão que não é de cancelar.
 */
export function installWebAlert() {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
    const text = message ? `${title}\n\n${message}` : title;
    if (!buttons || buttons.length <= 1) {
      window.alert(text);
      buttons?.[0]?.onPress?.();
      return;
    }
    const cancel = buttons.find((button) => button.style === "cancel");
    const confirm = buttons.find((button) => button.style !== "cancel") ?? buttons[buttons.length - 1];
    if (window.confirm(text)) confirm.onPress?.();
    else cancel?.onPress?.();
  };
}
