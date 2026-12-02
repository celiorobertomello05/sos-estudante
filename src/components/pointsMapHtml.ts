import type { GeoCoordinates } from "../domain/location";
import { colors } from "../theme";

export interface MapPoint extends GeoCoordinates {
  id: string;
  name?: string;
  color?: string;
}

/** Centro usado quando ainda não há pontos nem localização (Mogi das Cruzes, SP). */
const DEFAULT_CENTER: GeoCoordinates = { latitude: -23.5229, longitude: -46.188 };

/**
 * Monta a página do mapa: Leaflet + mapa do OpenStreetMap (sem chave do Google),
 * com marcadores em forma de gota como no Google Maps. Compartilhada pelo app
 * nativo (WebView) e pela web (iframe). Os dados entram como JSON; nomes
 * passam por escape para não virar HTML.
 */
export function mapHtml(points: MapPoint[], userLocation: GeoCoordinates | undefined, interactive: boolean): string {
  const data = JSON.stringify({
    points: points.map((point) => ({
      lat: point.latitude,
      lng: point.longitude,
      name: point.name ?? "Ponto de coleta",
      color: point.color ?? colors.brand700,
    })),
    user: userLocation ? { lat: userLocation.latitude, lng: userLocation.longitude, color: colors.trust600 } : null,
    center: { lat: DEFAULT_CENTER.latitude, lng: DEFAULT_CENTER.longitude },
    interactive,
  }).replace(/</g, "\\u003c");

  return `<!doctype html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{height:100%;margin:0;padding:0;background:#eef2f0}.pin{background:none;border:0}</style>
</head><body><div id="map"></div>
<script>
  var d = ${data};
  var i = d.interactive;
  var map = L.map("map", {
    zoomControl: i, dragging: i, touchZoom: i, doubleClickZoom: i,
    scrollWheelZoom: i, boxZoom: i, keyboard: i, tap: i, attributionControl: true
  });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }
  function pin(lat, lng, color) {
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="42" viewBox="0 0 30 42">' +
      '<path d="M15 1C7.3 1 1 7.2 1 14.9 1 25.4 15 41 15 41s14-15.6 14-26.1C29 7.2 22.7 1 15 1z" fill="' + color + '" stroke="#ffffff" stroke-width="2"/>' +
      '<circle cx="15" cy="15" r="5.5" fill="#ffffff"/></svg>';
    return L.marker([lat, lng], {
      icon: L.divIcon({ className: "pin", html: svg, iconSize: [30, 42], iconAnchor: [15, 41], popupAnchor: [0, -36] })
    });
  }
  var bounds = [];
  d.points.forEach(function (p) {
    pin(p.lat, p.lng, p.color).addTo(map).bindPopup("<b>" + esc(p.name) + "</b><br>Ponto de coleta");
    bounds.push([p.lat, p.lng]);
  });
  if (d.user) {
    pin(d.user.lat, d.user.lng, d.user.color).addTo(map).bindPopup("Sua localização");
    bounds.push([d.user.lat, d.user.lng]);
  }
  if (bounds.length > 1) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  else if (bounds.length === 1) map.setView(bounds[0], 14);
  else map.setView([d.center.lat, d.center.lng], 12);
</script></body></html>`;
}
