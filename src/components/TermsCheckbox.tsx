import { Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card, Row, Txt } from "./ui";
import { colors } from "../theme";

interface TermsCheckboxProps {
  checked: boolean;
  onToggle: () => void;
  error?: string;
}

/** Aceite dos Termos de Uso e da Política de Privacidade (LGPD) no cadastro. */
export function TermsCheckbox({ checked, onToggle, error }: TermsCheckboxProps) {
  return (
    <>
      <Card>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onToggle}>
          <Row style={{ alignItems: "flex-start" }}>
            <Ionicons color={checked ? colors.brand600 : colors.ink400} name={checked ? "checkbox" : "square-outline"} size={22} />
            <Txt variant="small" style={{ flex: 1 }}>
              Li e aceito os Termos de Uso e a Política de Privacidade, incluindo o tratamento dos meus dados conforme a LGPD.
            </Txt>
          </Row>
        </Pressable>
      </Card>
      {error ? (
        <Txt variant="small" color={colors.rose500}>
          {error}
        </Txt>
      ) : null}
    </>
  );
}
