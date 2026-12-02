-- Administrador valida todos os usuários e pode pedir correção
-- (decisão do PO de 2026-12-01).
--
-- * Doador (pessoa física ou empresa) passa a nascer pendente, como o
--   voluntário: handle_new_user (versão de 20261201130000) e
--   claim_initial_role (versão de 20261106120000, cadastro pelo Google).
--   Contas de doador já existentes NÃO são alteradas: continuam ativas.
-- * current_user_is_active e as policies não mudam: status diferente de
--   active já bloqueia doações e necessidades.
-- * profiles ganha review_note (até 300) e reviewed_at: a nota da correção
--   pedida fica no perfil, que a conta pendente lê (as notificações só são
--   lidas por conta ativa).
-- * list_pending_accounts: doadores e voluntários pendentes, com arquivos do
--   bucket documents (mesmo padrão de list_pending_collectors).
-- * review_account: approve | reject | request_changes. list_pending_collectors
--   e review_collector continuam como estão (compatibilidade).
-- * can_review_documents_of (versão de 20261201150000) libera também os
--   documentos de doador pendente.
-- * Aluno: "pedir correção" continua sendo a recusa com motivo de
--   review_enrollment (o aluno reenvia pela tela de matrícula).

begin;

-- ───────────── Nota de revisão da conta ─────────────
alter table public.profiles
  add column if not exists review_note text check (review_note is null or char_length(review_note) <= 300),
  add column if not exists reviewed_at timestamptz;

-- ───────────── Cadastro (versão de 20261201130000) ─────────────
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_role text := new.raw_user_meta_data ->> 'role';
  v_rg text := nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'rg', ''), '[^0-9A-Za-z]', '', 'g'), '');
  v_document text := nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'document', ''), '\D', '', 'g'), '');
  v_birth_date date;
begin
  if v_role not in ('student', 'donor', 'collector') then
    v_role := null;
  end if;
  if v_rg is not null and v_rg !~ '^[0-9A-Za-z]{5,14}$' then
    v_rg := null;
  end if;
  if v_document is not null and not public.is_valid_cpf_cnpj(v_document) then
    v_document := null;
  end if;
  begin
    v_birth_date := nullif(new.raw_user_meta_data ->> 'birth_date', '')::date;
  exception when others then
    v_birth_date := null;
  end;
  insert into public.profiles (id, role, status, full_name, email, phone, document, rg, birth_date, donor_kind, postal_code, address)
  values (
    new.id,
    v_role,
    case when v_role in ('collector', 'donor') then 'pending' else 'active' end,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120),
    coalesce(new.email, ''),
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '\D', '', 'g'), ''),
    v_document,
    v_rg,
    v_birth_date,
    case when new.raw_user_meta_data ->> 'donor_kind' in ('individual', 'company') then new.raw_user_meta_data ->> 'donor_kind' end,
    nullif(regexp_replace(coalesce(new.raw_user_meta_data ->> 'postal_code', ''), '\D', '', 'g'), ''),
    nullif(left(new.raw_user_meta_data ->> 'address', 200), '')
  );
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;

-- ───────────── Papel escolhido depois do Google (versão de 20261106120000) ─────────────
create or replace function public.claim_initial_role(p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_role is null or p_role not in ('student', 'donor', 'collector') then
    raise exception 'BUSINESS_RULE: Perfil inválido.';
  end if;
  update public.profiles
     set role = p_role,
         status = case when p_role in ('collector', 'donor') then 'pending' else 'active' end
   where id = auth.uid()
     and role is null;
  if not found then
    raise exception 'NOT_ALLOWED';
  end if;
  perform public.audit(
    'claim_role',
    'profiles',
    auth.uid()::text,
    jsonb_build_object('role', p_role)
  );
end $$;

revoke execute on function public.claim_initial_role(text) from public, anon;
grant execute on function public.claim_initial_role(text) to authenticated;

-- ───────────── Documentos em revisão (versão de 20261201150000) ─────────────
create or replace function public.can_review_documents_of(p_owner text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin()
     and p_owner is not null
     and p_owner <> auth.uid()::text
     and (
       exists (
         select 1 from public.enrollments e
          where e.student_id::text = p_owner and e.is_active and e.status = 'pending'
       )
       or exists (
         select 1 from public.profiles p
          where p.id::text = p_owner and p.role in ('collector', 'donor') and p.status = 'pending'
       )
     );
$$;

revoke execute on function public.can_review_documents_of(text) from public, anon;
grant execute on function public.can_review_documents_of(text) to authenticated;

-- ───────────── Contas pendentes (doadores e voluntários) ─────────────
create or replace function public.list_pending_accounts()
returns table (
  profile_id uuid,
  role text,
  full_name text,
  email text,
  phone text,
  donor_kind text,
  review_note text,
  created_at timestamptz,
  files text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  return query
    select p.id, p.role, p.full_name, p.email, p.phone, p.donor_kind, p.review_note, p.created_at,
           coalesce((
             select array_agg(o.name order by o.name)
               from storage.objects o
              where o.bucket_id = 'documents'
                and (storage.foldername(o.name))[1] = p.id::text
           ), '{}')
      from public.profiles p
     where p.role in ('donor', 'collector') and p.status = 'pending'
     order by p.created_at;
end $$;

revoke execute on function public.list_pending_accounts() from public, anon;
grant execute on function public.list_pending_accounts() to authenticated;

create or replace function public.review_account(
  p_profile_id uuid,
  p_decision text,
  p_note text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_decision is null or p_decision not in ('approve', 'reject', 'request_changes') then
    raise exception 'BUSINESS_RULE: Decisão inválida.';
  end if;
  if p_decision in ('reject', 'request_changes')
     and (v_note is null or char_length(v_note) not between 5 and 300) then
    raise exception 'BUSINESS_RULE: Informe o motivo (5 a 300 caracteres).';
  end if;
  if p_profile_id is null or p_profile_id = auth.uid() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into v_profile from public.profiles where id = p_profile_id for update;
  if not found or coalesce(v_profile.role, '') not in ('donor', 'collector') or v_profile.status <> 'pending' then
    raise exception 'BUSINESS_RULE: Este cadastro já foi revisado.';
  end if;

  if p_decision = 'approve' then
    update public.profiles
       set status = 'active', review_note = null, reviewed_at = now()
     where id = p_profile_id;
    perform public.notify(p_profile_id, 'Cadastro aprovado',
      case when v_profile.role = 'donor'
        then 'Seu cadastro de doador foi aprovado. Você já pode agendar doações.'
        else 'Seu cadastro de voluntário foi aprovado. As ações da equipe já estão liberadas.'
      end, 'success');
  elsif p_decision = 'reject' then
    update public.profiles
       set status = 'blocked', review_note = v_note, reviewed_at = now()
     where id = p_profile_id;
  else
    update public.profiles
       set review_note = v_note, reviewed_at = now()
     where id = p_profile_id;
    perform public.notify(p_profile_id, 'Correção solicitada',
      'Correção solicitada: ' || v_note || ' Reenvie em Meus documentos.', 'info');
  end if;

  perform public.audit('review_account', 'profiles', p_profile_id::text,
    jsonb_build_object('decision', p_decision, 'role', v_profile.role));
end $$;

revoke execute on function public.review_account(uuid, text, text) from public, anon;
grant execute on function public.review_account(uuid, text, text) to authenticated;

commit;
