/**
 * Consulta de CEP no ViaCEP (gratuito, sem chave). Só o CEP sai do aparelho.
 * Devolve "Rua, Bairro, Cidade - UF" para pré-preencher o endereço.
 */
export type CepResult = { ok: true; address: string } | { ok: false; message: string };

interface ViaCepResponse {
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  erro?: boolean | string;
}

export function formatViaCepAddress(data: ViaCepResponse): string | null {
  const city = data.localidade && data.uf ? `${data.localidade} - ${data.uf}` : data.localidade;
  const parts = [data.logradouro, data.bairro, city].map((part) => part?.trim()).filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

export async function lookupCep(cep: string): Promise<CepResult> {
  const digits = cep.replace(/\D/g, "");
  if (digits.length !== 8) return { ok: false, message: "CEP inválido." };
  try {
    const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
    if (!response.ok) return { ok: false, message: "Não foi possível consultar o CEP agora." };
    const data = (await response.json()) as ViaCepResponse;
    const address = data.erro ? null : formatViaCepAddress(data);
    return address ? { ok: true, address } : { ok: false, message: "CEP não encontrado." };
  } catch {
    return { ok: false, message: "Sem conexão para consultar o CEP. Preencha o endereço." };
  }
}
