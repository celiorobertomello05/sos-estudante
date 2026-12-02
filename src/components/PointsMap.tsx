import { createElement, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { GeoCoordinates } from "../domain/location";
import { colors, radius } from "../theme";
import { mapHtml } from "./pointsMapHtml";
import type { MapPoint } from "./pointsMapHtml";
import { Txt } from "./ui";

/**
 * Web: mapa real (OpenStreetMap via Leaflet) dentro de um iframe, com zoom,
 * arrastar e marcadores em gota. O app nativo usa PointsMap.native.tsx.
 */
export default function PointsMap({
  points,
  caption,
  userLocation,
}: {
  points: MapPoint[];
  caption?: string;
  userLocation?: GeoCoordinates;
}) {
  const html = useMemo(() => mapHtml(points, userLocation, true), [points, userLocation]);
  const label = caption ?? (points.length === 0 ? "Nenhum ponto de coleta cadastrado ainda" : undefined);

  return (
    <View style={styles.map}>
      {createElement("iframe", {
        srcDoc: html,
        title: "Mapa dos pontos de coleta",
        style: { border: 0, width: "100%", height: "100%" },
      })}
      {label ? (
        <View pointerEvents="none" style={styles.caption}>
          <Ionicons color={colors.brand700} name="location-outline" size={16} />
          <Txt variant="label">{label}</Txt>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { borderRadius: radius.lg, height: 300, overflow: "hidden", backgroundColor: "#eef2f0" },
  caption: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.94)",
    borderRadius: 10,
    bottom: 22,
    flexDirection: "row",
    gap: 6,
    left: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    position: "absolute",
  },
});
