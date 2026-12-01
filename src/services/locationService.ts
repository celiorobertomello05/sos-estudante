import { geocodeFallbackQueries, type GeoCoordinates } from "../domain/location";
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

/** Política de uso do Nominatim: no máximo uma consulta por segundo. */
const NOMINATIM_INTERVAL_MS = 1100;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function searchNominatim(query: string, isFirstAttempt: boolean): Promise<GeoCoordinates | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, { headers: { Accept: "application/json", "Accept-Language": "pt-BR" } });
  // Nas tentativas seguintes, uma resposta de erro vale como "não encontrado" e segue para a próxima.
  if (!response.ok) {
    if (isFirstAttempt) throw new Error(String(response.status));
    return null;
  }
  const [first] = (await response.json()) as { lat: string; lon: string }[];
  return first ? { latitude: Number(first.lat), longitude: Number(first.lon) } : null;
}

/**
 * Tenta o endereço completo, depois sem o número e, por fim, só bairro e
 * cidade. `notFoundMessage` vem de quem chama (perfil, cadastro de ponto…).
 */
export async function geocodeAddress(query: string, notFoundMessage: string): Promise<LocationResult> {
  try {
    const attempts = geocodeFallbackQueries(query);
    for (const [index, attempt] of attempts.entries()) {
      if (index > 0) await wait(NOMINATIM_INTERVAL_MS);
      const coordinates = await searchNominatim(attempt, index === 0);
      if (coordinates) return { ok: true, coordinates };
    }
    return { ok: false, reason: "unavailable", message: notFoundMessage };
  } catch {
    return { ok: false, reason: "unavailable", message: "Não foi possível localizar esse endereço agora. Tente novamente." };
  }
}
