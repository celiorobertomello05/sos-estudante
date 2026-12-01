import type { LocationResult } from "./locationService.types";

export type { LocationResult } from "./locationService.types";

/** Versão web: geolocalização do navegador e geocodificação pelo Nominatim (OpenStreetMap, gratuito). */
export function requestCurrentLocation(): Promise<LocationResult> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    return Promise.resolve({ ok: false, reason: "unavailable", message: "Este navegador não informa a localização." });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({ ok: true, coordinates: { latitude: position.coords.latitude, longitude: position.coords.longitude } }),
      (error) =>
        resolve(
          error.code === error.PERMISSION_DENIED
            ? { ok: false, reason: "denied", message: "Permita a localização no navegador para ver os pontos próximos." }
            : { ok: false, reason: "unavailable", message: "Não foi possível obter sua localização agora. Tente novamente." },
        ),
      { enableHighAccuracy: false, maximumAge: 5 * 60 * 1000, timeout: 15000 },
    );
  });
}

export async function geocodeAddress(query: string): Promise<LocationResult> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(query)}`;
    const response = await fetch(url, { headers: { Accept: "application/json", "Accept-Language": "pt-BR" } });
    if (!response.ok) throw new Error(String(response.status));
    const [first] = (await response.json()) as { lat: string; lon: string }[];
    if (!first) {
      return { ok: false, reason: "unavailable", message: "Não encontramos esse endereço no mapa. Confira os dados no seu perfil." };
    }
    return { ok: true, coordinates: { latitude: Number(first.lat), longitude: Number(first.lon) } };
  } catch {
    return { ok: false, reason: "unavailable", message: "Não foi possível localizar esse endereço agora. Tente novamente." };
  }
}
