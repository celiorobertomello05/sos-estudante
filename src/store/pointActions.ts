import { cleanPointInput, pointGeocodeQuery, pointInputIssue } from "../domain/pointRegistration";
import type { PointInput } from "../domain/pointRegistration";
import * as api from "../services/dataService";
import { geocodeAddress } from "../services/locationService";
import { localId } from "../utils/format";
import type { StoreCore } from "./core";

/** Pontos de coleta: cadastro, edição e desativação pela equipe (distribuidor com conta ativa). */
export function createPointActions(core: StoreCore) {
  const { data, patch, run, refresh, isDemo, ensureActiveAccount } = core;

  /** Valida o formulário e localiza o endereço (sem chave de API); o servidor valida de novo. */
  const locatePoint = async (raw: PointInput) => {
    ensureActiveAccount();
    const issue = pointInputIssue(raw);
    if (issue) throw new Error(`BUSINESS_RULE: ${issue}`);
    const input = cleanPointInput(raw);
    const located = await geocodeAddress(pointGeocodeQuery(input));
    if (!located.ok) throw new Error(`BUSINESS_RULE: ${located.message}`);
    const { latitude, longitude } = located.coordinates;
    return { ...input, capacity: Number(input.capacity), latitude, longitude };
  };

  const createPoint = (raw: PointInput) =>
    run(async () => {
      const payload = await locatePoint(raw);
      if (!isDemo) {
        await api.createCollectionPoint(payload);
        return refresh();
      }
      patch({
        points: [
          ...data.points,
          { id: localId("pt"), distanceKm: 0, openNow: true, rating: 5, imageKey: "pointA", active: true, ...payload },
        ],
      });
    });

  const updatePoint = (id: string, raw: PointInput) =>
    run(async () => {
      const payload = await locatePoint(raw);
      if (!isDemo) {
        await api.updateCollectionPoint(id, payload);
        return refresh();
      }
      patch({ points: data.points.map((point) => (point.id === id ? { ...point, ...payload } : point)) });
    });

  const setPointActive = (id: string, active: boolean) =>
    run(async () => {
      ensureActiveAccount();
      if (!isDemo) {
        await api.setCollectionPointActive(id, active);
        return refresh();
      }
      patch({ points: data.points.map((point) => (point.id === id ? { ...point, active } : point)) });
    });

  return { createPoint, updatePoint, setPointActive };
}
