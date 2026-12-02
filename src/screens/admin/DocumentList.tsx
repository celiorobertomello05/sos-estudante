import { Alert, Linking, View } from "react-native";
import { ListRow, Notice } from "../../components/ui";
import { documentFileLabel } from "../../domain/rules";
import { useApp } from "../../store/AppStore";
import { spacing } from "../../theme";

/** Lista de arquivos do bucket privado; abre um link temporário de 1 hora. */
export function DocumentList({ files }: { files: string[] }) {
  const app = useApp();
  const open = async (path: string) => {
    const result = await app.openReviewDocument(path);
    if (!result.ok || !result.value) return Alert.alert("Documento indisponível", result.error ?? "Tente novamente.");
    await Linking.openURL(result.value).catch(() => Alert.alert("Documento indisponível", "Não foi possível abrir o arquivo."));
  };
  if (!files.length) {
    return <Notice icon="alert-circle-outline" title="Nenhum documento enviado" tone="rose" />;
  }
  return (
    <View style={{ gap: spacing.xs }}>
      {files.map((path) => (
        <ListRow flat icon="document-text-outline" key={path} onPress={() => open(path)} title={documentFileLabel(path)} tone="trust" />
      ))}
    </View>
  );
}
