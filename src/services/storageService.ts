import { requireSupabase } from "../lib/supabase";

/** Buckets privados criados na migração. Nenhum arquivo é público. */
export type Bucket = "avatars" | "documents" | "delivery-proofs";

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

/**
 * Documentos nunca sobrescrevem: cada envio usa um nome novo e o servidor
 * recusa troca/exclusão depois da matrícula verificada. Avatar e comprovante
 * de entrega mantêm o caminho fixo e podem ser substituídos.
 */
function uploadOptions(bucket: Bucket, contentType: string) {
  return { contentType, upsert: bucket !== "documents" };
}

/** Recusa do storage (RLS ou arquivo já existente) vira mensagem amigável; falha de rede segue como está. */
function uploadError(bucket: Bucket, error: { message?: string }) {
  if (bucket !== "documents" || !/row-level security|already exists|duplicate|unauthorized/i.test(error.message ?? "")) return error;
  return new Error(
    "BUSINESS_RULE: O documento não pôde ser salvo. Documentos de matrícula já aprovada não podem ser trocados; se precisar corrigir, abra um atendimento em Ajuda.",
  );
}

async function upload(bucket: Bucket, path: string, body: ArrayBuffer | Uint8Array, contentType: string) {
  if (body.byteLength > MAX_UPLOAD_BYTES) throw new Error("BUSINESS_RULE: O arquivo deve ter até 8 MB.");
  const { error } = await requireSupabase().storage.from(bucket).upload(path, body, uploadOptions(bucket, contentType));
  if (error) throw uploadError(bucket, error);
  return path;
}

export async function uploadFile(bucket: Bucket, path: string, uri: string, contentType: string) {
  const response = await fetch(uri);
  return upload(bucket, path, await response.arrayBuffer(), contentType);
}

export async function uploadText(bucket: Bucket, path: string, text: string, contentType: string) {
  return upload(bucket, path, new TextEncoder().encode(text), contentType);
}

/** Nomes dos arquivos de uma pasta (o RLS limita às pastas permitidas). */
export async function listFiles(bucket: Bucket, folder: string) {
  const { data, error } = await requireSupabase().storage.from(bucket).list(folder, { limit: 100 });
  if (error) throw error;
  return (data ?? []).map((file) => `${folder}/${file.name}`);
}

/** Links temporários (1 hora) para exibir arquivos privados. */
export async function signedUrl(bucket: Bucket, path: string) {
  const { data, error } = await requireSupabase().storage.from(bucket).createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
