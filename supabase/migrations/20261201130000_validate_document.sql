-- CPF/CNPJ validado e único no servidor.
--
-- * is_valid_cpf_cnpj: confere os dígitos verificadores de CPF (11 dígitos)
--   e CNPJ (14 dígitos) e rejeita sequências repetidas, igual a
--   isValidCpf/isValidCnpj em src/utils/validation.ts.
-- * handle_new_user: documento inválido nos metadados é descartado (null) e
--   birth_date inválida vira null, em vez de derrubar o cadastro com erro 500.
-- * complete_profile: recusa documento inválido ou já usado por outra conta.
-- * Índice único parcial em profiles(document): um CPF/CNPJ por conta, para
--   que ninguém burle o limite anual de pedidos com contas repetidas. Só é
--   criado se não houver duplicados; senão avisa que é preciso limpar antes.

begin;

create or replace function public.is_valid_cpf_cnpj(p text) returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := regexp_replace(coalesce(p, ''), '\D', '', 'g');
  v_len integer := char_length(v);
  v_cnpj_weights integer[] := array[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  v_sum integer;
  v_rest integer;
begin
  if v_len not in (11, 14) or v = repeat(left(v, 1), v_len) then
    return false;
  end if;

  if v_len = 11 then
    for n in 9..10 loop
      v_sum := 0;
      for i in 1..n loop
        v_sum := v_sum + substr(v, i, 1)::integer * (n + 2 - i);
      end loop;
      v_rest := (v_sum * 10) % 11;
      if v_rest = 10 then
        v_rest := 0;
      end if;
      if v_rest <> substr(v, n + 1, 1)::integer then
        return false;
      end if;
    end loop;
    return true;
  end if;

  for n in 12..13 loop
    v_sum := 0;
    for i in 1..n loop
      -- 12 dígitos usam os pesos 5,4,3,2,9,...; 13 dígitos usam 6,5,4,3,2,9,...
      v_sum := v_sum + substr(v, i, 1)::integer * v_cnpj_weights[i + 13 - n];
    end loop;
    v_rest := v_sum % 11;
    v_rest := case when v_rest < 2 then 0 else 11 - v_rest end;
    if v_rest <> substr(v, n + 1, 1)::integer then
      return false;
    end if;
  end loop;
  return true;
end $$;

revoke execute on function public.is_valid_cpf_cnpj(text) from public, anon;
grant execute on function public.is_valid_cpf_cnpj(text) to authenticated;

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
  exception when invalid_datetime_format or datetime_field_overflow then
    v_birth_date := null;
  end;
  insert into public.profiles (id, role, status, full_name, email, phone, document, rg, birth_date, donor_kind, postal_code, address)
  values (
    new.id,
    v_role,
    case when v_role = 'collector' then 'pending' else 'active' end,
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

create or replace function public.complete_profile(
  p_full_name text,
  p_document text,
  p_rg text,
  p_birth_date date,
  p_donor_kind text,
  p_phone text,
  p_postal_code text,
  p_address text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
  v_document text := regexp_replace(coalesce(p_document, ''), '\D', '', 'g');
  v_rg text := nullif(regexp_replace(coalesce(p_rg, ''), '[^0-9A-Za-z]', '', 'g'), '');
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_cep text := regexp_replace(coalesce(p_postal_code, ''), '\D', '', 'g');
  v_company boolean;
begin
  select * into v_profile from public.profiles where id = auth.uid() for update;
  if not found or v_profile.role is null then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_profile.document is not null then
    raise exception 'BUSINESS_RULE: O cadastro já foi concluído. Para corrigir CPF ou RG, fale com o suporte.';
  end if;

  v_company := v_profile.role = 'donor' and p_donor_kind = 'company';
  if char_length(trim(coalesce(p_full_name, ''))) < 5 then
    raise exception 'BUSINESS_RULE: Informe o nome completo.';
  end if;
  if (v_company and v_document !~ '^\d{14}$') or (not v_company and v_document !~ '^\d{11}$')
     or not public.is_valid_cpf_cnpj(v_document) then
    raise exception 'BUSINESS_RULE: Documento inválido.';
  end if;
  if exists (select 1 from public.profiles where document = v_document and id <> auth.uid()) then
    raise exception 'BUSINESS_RULE: Este CPF/CNPJ já está cadastrado.';
  end if;
  if not v_company and (v_rg is null or v_rg !~ '^[0-9A-Za-z]{5,14}$') then
    raise exception 'BUSINESS_RULE: Informe o número do RG.';
  end if;
  if v_profile.role = 'student' and (p_birth_date is null or p_birth_date > current_date) then
    raise exception 'BUSINESS_RULE: Informe a data de nascimento.';
  end if;
  if v_phone !~ '^\d{10,11}$' then
    raise exception 'BUSINESS_RULE: Telefone inválido.';
  end if;
  if v_cep !~ '^\d{8}$' then
    raise exception 'BUSINESS_RULE: CEP inválido.';
  end if;
  if char_length(trim(coalesce(p_address, ''))) < 5 then
    raise exception 'BUSINESS_RULE: Informe o endereço.';
  end if;

  update public.profiles
     set full_name = left(trim(p_full_name), 120),
         document = v_document,
         rg = case when v_company then null else v_rg end,
         birth_date = case when v_profile.role = 'student' then p_birth_date else birth_date end,
         donor_kind = case when v_profile.role = 'donor' then
                        case when v_company then 'company' else 'individual' end
                      else donor_kind end,
         phone = v_phone,
         postal_code = v_cep,
         address = left(trim(p_address), 200)
   where id = auth.uid();

  perform public.audit('complete_profile', 'profiles', auth.uid()::text);
end $$;

revoke execute on function public.complete_profile(text, text, text, date, text, text, text, text) from public, anon;
grant execute on function public.complete_profile(text, text, text, date, text, text, text, text) to authenticated;

-- Um CPF/CNPJ por conta. Com duplicados já gravados, o índice não é criado
-- (a migration não falha): limpe os duplicados e crie o índice depois.
do $$
begin
  if exists (
    select 1
      from public.profiles
     where document is not null
     group by document
    having count(*) > 1
  ) then
    raise notice 'Índice único de CPF/CNPJ não criado: há documentos repetidos em public.profiles. Limpe os duplicados e crie o índice profiles_document_unique manualmente.';
  else
    create unique index if not exists profiles_document_unique
      on public.profiles (document)
      where document is not null;
  end if;
end $$;

commit;
