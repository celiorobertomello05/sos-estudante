import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { WebView } from "react-native-webview";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { GeoCoordinates } from "../domain/location";
import { colors, radius } from "../theme";
import { mapHtml } from "./pointsMapHtml";
import type { MapPoint } from "./pointsMapHtml";
import { Txt } from "./ui";

function MapFrame({ html, label }: { html: string; label: string }) {
  return (
    <WebView
      accessibilityLabel={label}
      javaScriptEnabled
      originWhitelist={["*"]}
      scrollEnabled={false}
      setSupportMultipleWindows={false}
      source={{ html }}
      style={styles.web}
    />
  );
}

export default function PointsMap({
  points,
  caption,
  userLocation,
}: {
  points: MapPoint[];
  caption?: string;
  userLocation?: GeoCoordinates;
}) {
  const [expanded, setExpanded] = useState(false);
  const insets = useSafeAreaInsets();
  // O mapa aparece mesmo sem pontos cadastrados, para o usuário explorar a região.
  const label = caption ?? (points.length === 0 ? "Nenhum ponto de coleta cadastrado ainda" : undefined);

  return (
    <View style={styles.container}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <MapFrame html={mapHtml(points, userLocation, false)} label="Mapa dos pontos de coleta" />
      </View>
      {/* Camada de toque: a miniatura é só prévia; o toque abre o mapa interativo. */}
      <Pressable
        accessibilityHint="Abre o mapa em tela cheia para mover e dar zoom"
        accessibilityLabel="Mapa dos pontos de coleta. Toque para ampliar."
        accessibilityRole="button"
        onPress={() => setExpanded(true)}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.hint}>
        <Ionicons color={colors.brand700} name="expand-outline" size={16} />
        <Txt variant="label">Toque para ampliar</Txt>
      </View>
      {label ? (
        <View pointerEvents="none" style={styles.caption}>
          <Txt variant="label">{label}</Txt>
        </View>
      ) : null}

      <Modal animationType="slide" onRequestClose={() => setExpanded(false)} visible={expanded}>
        <View style={[styles.full, { paddingTop: insets.top }]}>
          <MapFrame html={mapHtml(points, userLocation, true)} label="Mapa ampliado dos pontos de coleta" />
          <Pressable
            accessibilityLabel="Fechar mapa"
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => setExpanded(false)}
            style={[styles.close, { top: insets.top + 12 }]}
          >
            <Ionicons color={colors.brand800} name="close" size={24} />
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radius.lg,
    height: 170,
    overflow: "hidden",
  },
  web: { flex: 1, backgroundColor: "#eef2f0" },
  full: { flex: 1, backgroundColor: "#eef2f0" },
  close: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.96)",
    borderRadius: 22,
    height: 44,
    justifyContent: "center",
    position: "absolute",
    right: 16,
    width: 44,
  },
  hint: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 10,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    position: "absolute",
    right: 10,
    top: 10,
  },
  caption: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 10,
    bottom: 10,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    position: "absolute",
    right: 10,
  },
});
