import { useEffect, useRef, useState } from "react";
import { useApp } from "../store/AppStore";

/**
 * Quando o CEP fica completo e o endereço está vazio, busca no ViaCEP e
 * pré-preenche "Rua, Bairro, Cidade - UF". O usuário completa o número.
 */
export function useCepAutofill(postalCode: string, address: string, setAddress: (value: string) => void) {
  const { lookupPostalCode } = useApp();
  const [hint, setHint] = useState<string | null>(null);
  const lastLookup = useRef("");
  // Funções recriadas a cada render: guardadas em ref para não cancelar a consulta em andamento.
  const actions = useRef({ lookupPostalCode, setAddress });
  useEffect(() => {
    actions.current = { lookupPostalCode, setAddress };
  });
  const digits = postalCode.replace(/\D/g, "");

  useEffect(() => {
    if (digits.length !== 8 || address.trim() || lastLookup.current === digits) return;
    lastLookup.current = digits;
    let active = true;
    actions.current.lookupPostalCode(digits).then((result) => {
      if (!active) return;
      if (result.ok && result.value) {
        actions.current.setAddress(`${result.value}, `);
        setHint("Endereço preenchido pelo CEP. Complete com o número.");
      } else {
        setHint(result.error ?? null);
      }
    });
    return () => {
      active = false;
    };
  }, [digits, address]);

  return digits.length === 8 ? hint : null;
}
