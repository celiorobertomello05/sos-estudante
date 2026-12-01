export interface GeoCoordinates {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_KM = 6371.0088;

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Distância do arco entre duas coordenadas, calculada pela fórmula de Haversine. */
export function distanceBetweenCoordinatesKm(from: GeoCoordinates, to: GeoCoordinates) {
  const latitudeDelta = toRadians(to.latitude - from.latitude);
  const longitudeDelta = toRadians(to.longitude - from.longitude);
  const fromLatitude = toRadians(from.latitude);
  const toLatitude = toRadians(to.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  const normalizedHaversine = Math.min(1, Math.max(0, haversine));

  return (
    EARTH_RADIUS_KM *
    2 *
    Math.atan2(Math.sqrt(normalizedHaversine), Math.sqrt(1 - normalizedHaversine))
  );
}

const CEP_PATTERN = /^\d{5}-?\d{3}$/;
const LEADING_NUMBER = /^(?:n[º°o]\.?\s*)?(?:\d+[a-z]?|s\/n)\b\s*(?:-\s*)?/i;
const TRAILING_NUMBER = /\s+(?:n[º°o]\.?\s*)?(?:\d+[a-z]?|s\/n)$/i;

/** Tira o número do imóvel de um trecho do endereço ("100 - Centro" → "Centro"). */
function withoutHouseNumber(part: string) {
  if (CEP_PATTERN.test(part)) return part;
  return part.replace(LEADING_NUMBER, "").replace(TRAILING_NUMBER, "").trim();
}

/**
 * Tentativas de geocodificação, da mais precisa à mais ampla: o endereço
 * completo; sem o número do imóvel; e, por fim, sem a rua (bairro, cidade,
 * CEP). O mapa gratuito nem sempre conhece a numeração das ruas.
 */
export function geocodeFallbackQueries(query: string): string[] {
  const parts = query.split(",").map((part) => part.replace(/\s+/g, " ").trim()).filter(Boolean);
  if (parts.length === 0) return [];
  const withoutNumber = parts.map(withoutHouseNumber).filter(Boolean);
  const withoutStreet = withoutNumber.slice(1);
  const candidates = [parts.join(", "), withoutNumber.join(", ")];
  // Só sem a rua quando sobra bairro + cidade (ou um CEP): um bairro sozinho casaria com qualquer cidade do país.
  const meaningful = withoutStreet.filter((part) => part.toLowerCase() !== "brasil");
  if (meaningful.length >= 2 || meaningful.some((part) => CEP_PATTERN.test(part))) candidates.push(withoutStreet.join(", "));
  return [...new Set(candidates.filter(Boolean))];
}
