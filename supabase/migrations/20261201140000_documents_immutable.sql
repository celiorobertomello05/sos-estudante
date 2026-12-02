-- Documentos do aluno imutáveis após aprovação.
--
-- A policy "documentos próprios" (for all) deixava o dono trocar ou apagar
-- arquivos do bucket documents a qualquer momento, inclusive o comprovante
-- já aprovado pela equipe. Ela é trocada por quatro policies com a mesma
-- regra de bucket e pasta (<uid>/...):
-- * SELECT e INSERT próprios: sempre (ler os próprios arquivos e enviar novos).
-- * UPDATE e DELETE próprios: só enquanto o usuário não tiver matrícula
--   verified em public.enrollments. Depois disso, os arquivos ficam fixos.
-- O app envia sem upsert e com nome único por envio, então o reenvio cria
-- um arquivo novo em vez de sobrescrever.
-- A leitura da equipe ("documentos em revisão para equipe ativa") não muda.

begin;

drop policy if exists "documentos próprios" on storage.objects;
drop policy if exists "documentos próprios leitura" on storage.objects;
drop policy if exists "documentos próprios envio" on storage.objects;
drop policy if exists "documentos próprios troca antes da verificação" on storage.objects;
drop policy if exists "documentos próprios exclusão antes da verificação" on storage.objects;

create policy "documentos próprios leitura"
on storage.objects for select to authenticated
using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "documentos próprios envio"
on storage.objects for insert to authenticated
with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "documentos próprios troca antes da verificação"
on storage.objects for update to authenticated
using (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and not exists (
    select 1 from public.enrollments e
     where e.student_id = auth.uid() and e.status = 'verified'
  )
)
with check (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and not exists (
    select 1 from public.enrollments e
     where e.student_id = auth.uid() and e.status = 'verified'
  )
);

create policy "documentos próprios exclusão antes da verificação"
on storage.objects for delete to authenticated
using (
  bucket_id = 'documents'
  and (storage.foldername(name))[1] = auth.uid()::text
  and not exists (
    select 1 from public.enrollments e
     where e.student_id = auth.uid() and e.status = 'verified'
  )
);

commit;
