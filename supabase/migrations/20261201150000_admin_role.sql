-- Perfil administrador (decisão do PO de 2026-12-01).
--
-- Antes, qualquer coletor ativo validava matrículas/CadÚnico, aprovava
-- coletores, cadastrava pontos e respondia atendimentos. Agora essas tarefas
-- são do papel `admin`; o voluntário (collector) mantém doações, triagem,
-- estoque, pedidos e entregas.
--
-- * Admin NUNCA nasce pelo cadastro: handle_new_user (versão de
--   20261201130000) e claim_initial_role (versão de 20261106120000) só aceitam
--   'student', 'donor' e 'collector' e por isso não são redefinidas aqui. O
--   papel também não é editável pelo app (grant de update só em colunas de
--   dados pessoais).
-- * Primeiro admin: promover manualmente no SQL Editor do Supabase, por quem
--   administra o projeto (NÃO é executado por esta migration):
--
--     update public.profiles set role = 'admin', status = 'active' where email = 'email-do-admin@exemplo.org';
--
-- * Leitura: o admin vê o que as telas dele precisam (pontos inativos,
--   atendimentos, documentos em revisão) e, só leitura, os dados do painel e do
--   mapa de impacto (doações, pedidos, entregas, movimentações e catálogo).
--   Nenhuma escrita direta nova é liberada: tudo continua por RPC.

begin;

-- ───────────── Papel ─────────────
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('student', 'donor', 'collector', 'admin'));

-- Mesmo padrão de public.is_collector(): conta ativa com o papel.
create or replace function public.is_admin() returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Conta ativa passa a incluir o admin (notificações, perfil, painel).
create or replace function public.current_user_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.profiles
     where id = auth.uid()
       and status = 'active'
       and role in ('student', 'donor', 'collector', 'admin')
  );
$$;

revoke execute on function public.current_user_is_active() from public, anon;
grant execute on function public.current_user_is_active() to authenticated;

-- ───────────── Leitura (só leitura) ─────────────
alter policy "catálogo de estoque para contas ativas" on public.stock_items
  using (
    (select auth.uid()) is not null
    and exists (
      select 1 from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.status = 'active'
        and profiles.role = any (array['student', 'donor', 'collector', 'admin'])
    )
  );

-- Pontos: o admin gerencia todos, inclusive os inativos.
drop policy if exists "pontos para contas ativas" on public.collection_points;
create policy "pontos para contas ativas"
on public.collection_points for select to authenticated
using (
  (select public.current_user_is_active())
  and (
    is_active
    or (select public.is_collector())
    or (select public.is_admin())
    or exists (
      select 1 from public.requests r
       where r.point_id = collection_points.id and r.student_id = (select auth.uid())
    )
    or exists (
      select 1 from public.donations d
       where d.point_id = collection_points.id and d.donor_id = (select auth.uid())
    )
  )
);

-- Atendimentos: quem responde é o admin.
drop policy if exists "atendimentos da equipe" on public.support_tickets;
create policy "atendimentos da equipe" on public.support_tickets
  for select to authenticated
  using ((select public.is_admin()));

-- Painel e mapa de impacto do admin (consulta).
alter policy "doações próprias ou equipe ativa" on public.donations
  using ((select public.current_user_is_active()) and (donor_id = (select auth.uid()) or (select public.is_collector()) or (select public.is_admin())));

alter policy "pedidos próprios ou equipe ativa" on public.requests
  using ((select public.current_user_is_active()) and (student_id = (select auth.uid()) or (select public.is_collector()) or (select public.is_admin())));

alter policy "itens visíveis com o pedido para conta ativa" on public.request_items
  using (
    (select public.current_user_is_active())
    and exists (
      select 1 from public.requests r
      where r.id = request_items.request_id
        and (r.student_id = (select auth.uid()) or (select public.is_collector()) or (select public.is_admin()))
    )
  );

alter policy "eventos visíveis com o pedido para conta ativa" on public.request_events
  using (
    (select public.current_user_is_active())
    and exists (
      select 1 from public.requests r
      where r.id = request_events.request_id
        and (r.student_id = (select auth.uid()) or (select public.is_collector()) or (select public.is_admin()))
    )
  );

alter policy "entregas da equipe ou do aluno ativo" on public.deliveries
  using (
    (select public.current_user_is_active())
    and (
      (select public.is_collector())
      or (select public.is_admin())
      or exists (select 1 from public.requests r where r.id = deliveries.request_id and r.student_id = (select auth.uid()))
    )
  );

alter policy "movimentos da equipe" on public.stock_movements
  using ((select public.is_collector()) or (select public.is_admin()));

-- ───────────── Documentos em revisão (versão de 20261110120000) ─────────────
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
          where p.id::text = p_owner and p.role = 'collector' and p.status = 'pending'
       )
     );
$$;

revoke execute on function public.can_review_documents_of(text) from public, anon;
grant execute on function public.can_review_documents_of(text) to authenticated;

-- ───────────── Validações (versões de 20261110120000) ─────────────
create or replace function public.list_pending_enrollments()
returns table (
  enrollment_id uuid,
  student_id uuid,
  student_name text,
  school_name text,
  enrollment_number text,
  grade text,
  valid_until text,
  document_path text,
  cadunico_document_path text,
  submitted_at timestamptz,
  student_files text[]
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
    select e.id, e.student_id, p.full_name, e.school_name, e.enrollment_number, e.grade,
           e.valid_until, e.document_path, e.cadunico_document_path, e.created_at,
           coalesce((
             select array_agg(o.name order by o.name)
               from storage.objects o
              where o.bucket_id = 'documents'
                and (storage.foldername(o.name))[1] = e.student_id::text
           ), '{}')
      from public.enrollments e
      join public.profiles p on p.id = e.student_id
     where e.is_active and e.status = 'pending'
     order by e.created_at;
end $$;

revoke execute on function public.list_pending_enrollments() from public, anon;
grant execute on function public.list_pending_enrollments() to authenticated;

create or replace function public.list_pending_collectors()
returns table (
  profile_id uuid,
  full_name text,
  email text,
  phone text,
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
    select p.id, p.full_name, p.email, p.phone, p.created_at,
           coalesce((
             select array_agg(o.name order by o.name)
               from storage.objects o
              where o.bucket_id = 'documents'
                and (storage.foldername(o.name))[1] = p.id::text
           ), '{}')
      from public.profiles p
     where p.role = 'collector' and p.status = 'pending'
     order by p.created_at;
end $$;

revoke execute on function public.list_pending_collectors() from public, anon;
grant execute on function public.list_pending_collectors() to authenticated;

create or replace function public.review_enrollment(
  p_enrollment_id uuid,
  p_decision text,
  p_note text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enrollment public.enrollments;
  v_note text := nullif(left(trim(coalesce(p_note, '')), 300), '');
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_decision not in ('verify', 'reject') then
    raise exception 'BUSINESS_RULE: Decisão inválida.';
  end if;
  if p_decision = 'reject' and v_note is null then
    raise exception 'BUSINESS_RULE: Informe o motivo da recusa para o estudante.';
  end if;

  select * into v_enrollment from public.enrollments where id = p_enrollment_id;
  if not found then
    raise exception 'BUSINESS_RULE: Matrícula não encontrada.';
  end if;
  if v_enrollment.student_id = auth.uid() then
    raise exception 'NOT_ALLOWED';
  end if;

  -- Mesmo lock de create_request: a elegibilidade do aluno muda aqui.
  perform 1 from public.profiles where id = v_enrollment.student_id for update;

  select * into v_enrollment from public.enrollments where id = p_enrollment_id for update;
  if not v_enrollment.is_active or v_enrollment.status <> 'pending' then
    raise exception 'BUSINESS_RULE: Esta matrícula já foi revisada ou foi substituída por um envio mais recente.';
  end if;
  if p_decision = 'verify' and (v_enrollment.document_path is null or v_enrollment.cadunico_document_path is null) then
    raise exception 'BUSINESS_RULE: A matrícula precisa da declaração e da folha resumo do CadÚnico para ser validada.';
  end if;

  update public.enrollments
     set status = case when p_decision = 'verify' then 'verified' else 'rejected' end,
         review_note = v_note,
         reviewed_at = now(),
         reviewed_by = auth.uid()
   where id = p_enrollment_id;

  if p_decision = 'verify' then
    perform public.notify(v_enrollment.student_id, 'Matrícula validada',
      'Sua matrícula e o CadÚnico foram validados. Você já pode solicitar itens.', 'success');
  else
    perform public.notify(v_enrollment.student_id, 'Matrícula recusada',
      'Motivo: ' || v_note || ' Envie os documentos novamente na tela de matrícula.', 'info');
  end if;
  perform public.audit('review_enrollment', 'enrollments', p_enrollment_id::text,
    jsonb_build_object('decision', p_decision));
end $$;

revoke execute on function public.review_enrollment(uuid, text, text) from public, anon;
grant execute on function public.review_enrollment(uuid, text, text) to authenticated;

create or replace function public.review_collector(
  p_profile_id uuid,
  p_decision text
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_decision not in ('approve', 'reject') then
    raise exception 'BUSINESS_RULE: Decisão inválida.';
  end if;
  if p_profile_id = auth.uid() then
    raise exception 'NOT_ALLOWED';
  end if;

  select * into v_profile from public.profiles where id = p_profile_id for update;
  if not found or v_profile.role is distinct from 'collector' or v_profile.status <> 'pending' then
    raise exception 'BUSINESS_RULE: Este cadastro de voluntário já foi revisado.';
  end if;

  update public.profiles
     set status = case when p_decision = 'approve' then 'active' else 'blocked' end
   where id = p_profile_id;

  if p_decision = 'approve' then
    perform public.notify(p_profile_id, 'Cadastro aprovado',
      'Seu cadastro de voluntário foi aprovado. As ações da equipe já estão liberadas.', 'success');
  end if;
  perform public.audit('review_collector', 'profiles', p_profile_id::text,
    jsonb_build_object('decision', p_decision));
end $$;

revoke execute on function public.review_collector(uuid, text) from public, anon;
grant execute on function public.review_collector(uuid, text) to authenticated;

-- ───────────── Pontos de coleta (versões de 20261119120000 e 20261201120000) ─────────────
create or replace function public.create_collection_point(
  p_name text,
  p_address text,
  p_district text,
  p_hours text,
  p_capacity integer,
  p_latitude double precision,
  p_longitude double precision
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_address text := trim(coalesce(p_address, ''));
  v_district text := trim(coalesce(p_district, ''));
  v_hours text := trim(coalesce(p_hours, ''));
  v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if char_length(v_name) not between 3 and 80 then
    raise exception 'BUSINESS_RULE: Informe o nome do ponto (3 a 80 caracteres).';
  end if;
  if char_length(v_address) not between 5 and 150 then
    raise exception 'BUSINESS_RULE: Informe o endereço completo (5 a 150 caracteres).';
  end if;
  if char_length(v_district) not between 2 and 60 then
    raise exception 'BUSINESS_RULE: Informe o bairro.';
  end if;
  if char_length(v_hours) not between 3 and 80 then
    raise exception 'BUSINESS_RULE: Informe o horário de funcionamento.';
  end if;
  if p_capacity is null or p_capacity not between 1 and 100 then
    raise exception 'BUSINESS_RULE: A capacidade deve ficar entre 1 e 100.';
  end if;
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90
     or p_longitude not between -180 and 180 then
    raise exception 'BUSINESS_RULE: Localização inválida. Confira o endereço.';
  end if;
  if exists (
    select 1 from public.collection_points
     where lower(name) = lower(v_name) and lower(address) = lower(v_address)
  ) then
    raise exception 'BUSINESS_RULE: Este ponto já está cadastrado.';
  end if;

  insert into public.collection_points (name, address, district, hours, capacity, latitude, longitude)
  values (v_name, v_address, v_district, v_hours, p_capacity, p_latitude, p_longitude)
  returning id into v_id;

  perform public.audit('create_collection_point', 'collection_points', v_id::text);
  return v_id;
end $$;

revoke execute on function public.create_collection_point(text, text, text, text, integer, double precision, double precision) from public, anon;
grant execute on function public.create_collection_point(text, text, text, text, integer, double precision, double precision) to authenticated;

-- Só avisa e audita quando algum campo realmente mudou.
create or replace function public.update_collection_point(
  p_id uuid,
  p_name text,
  p_address text,
  p_district text,
  p_hours text,
  p_capacity integer,
  p_latitude double precision,
  p_longitude double precision
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_address text := trim(coalesce(p_address, ''));
  v_district text := trim(coalesce(p_district, ''));
  v_hours text := trim(coalesce(p_hours, ''));
  v_point public.collection_points;
  v_req record;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  select * into v_point from public.collection_points where id = p_id for update;
  if not found then
    raise exception 'BUSINESS_RULE: Ponto de coleta não encontrado.';
  end if;
  if char_length(v_name) not between 3 and 80 then
    raise exception 'BUSINESS_RULE: Informe o nome do ponto (3 a 80 caracteres).';
  end if;
  if char_length(v_address) not between 5 and 150 then
    raise exception 'BUSINESS_RULE: Informe o endereço completo (5 a 150 caracteres).';
  end if;
  if char_length(v_district) not between 2 and 60 then
    raise exception 'BUSINESS_RULE: Informe o bairro.';
  end if;
  if char_length(v_hours) not between 3 and 80 then
    raise exception 'BUSINESS_RULE: Informe o horário de funcionamento.';
  end if;
  if p_capacity is null or p_capacity not between 1 and 100 then
    raise exception 'BUSINESS_RULE: A capacidade deve ficar entre 1 e 100.';
  end if;
  if p_latitude is null or p_longitude is null
     or p_latitude not between -90 and 90
     or p_longitude not between -180 and 180 then
    raise exception 'BUSINESS_RULE: Localização inválida. Confira o endereço.';
  end if;
  if exists (
    select 1 from public.collection_points
     where id <> p_id and lower(name) = lower(v_name) and lower(address) = lower(v_address)
  ) then
    raise exception 'BUSINESS_RULE: Este ponto já está cadastrado.';
  end if;

  if (v_point.name, v_point.address, v_point.district, v_point.hours,
      v_point.capacity, v_point.latitude, v_point.longitude)
     is not distinct from
     (v_name, v_address, v_district, v_hours, p_capacity, p_latitude, p_longitude) then
    return;
  end if;

  update public.collection_points
     set name = v_name,
         address = v_address,
         district = v_district,
         hours = v_hours,
         capacity = p_capacity,
         latitude = p_latitude,
         longitude = p_longitude
   where id = p_id;

  -- RF03: avisa cada pedido em aberto naquele ponto.
  for v_req in
    select r.student_id, r.protocol from public.requests r
     where r.point_id = p_id and r.status not in ('delivered', 'cancelled')
  loop
    perform public.notify(
      v_req.student_id,
      'Ponto de retirada atualizado',
      'Pedido ' || v_req.protocol || ': o ponto ' || v_name || ' teve os dados alterados. Confira endereço e horário antes de ir.',
      'info'
    );
  end loop;
  perform public.audit('update_collection_point', 'collection_points', p_id::text);
end $$;

revoke execute on function public.update_collection_point(uuid, text, text, text, text, integer, double precision, double precision) from public, anon;
grant execute on function public.update_collection_point(uuid, text, text, text, text, integer, double precision, double precision) to authenticated;

create or replace function public.set_collection_point_active(p_id uuid, p_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_point public.collection_points;
  v_req record;
  v_title text;
  v_detail text;
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_active is null then
    raise exception 'BUSINESS_RULE: Informe se o ponto fica ativo ou inativo.';
  end if;
  select * into v_point from public.collection_points where id = p_id for update;
  if not found then
    raise exception 'BUSINESS_RULE: Ponto de coleta não encontrado.';
  end if;
  if v_point.is_active = p_active then
    return;
  end if;

  update public.collection_points set is_active = p_active where id = p_id;

  if p_active then
    v_title := 'Ponto de retirada reativado';
    v_detail := ' voltou a funcionar.';
  else
    v_title := 'Ponto de retirada desativado';
    v_detail := ' foi desativado. Fale com a equipe em Ajuda para combinar a retirada.';
  end if;
  -- RF03: avisa cada pedido em aberto naquele ponto (desativar continua permitido).
  for v_req in
    select r.student_id, r.protocol from public.requests r
     where r.point_id = p_id and r.status not in ('delivered', 'cancelled')
  loop
    perform public.notify(
      v_req.student_id,
      v_title,
      'Pedido ' || v_req.protocol || ': o ponto ' || v_point.name || v_detail,
      'info'
    );
  end loop;
  perform public.audit(
    case when p_active then 'activate_collection_point' else 'deactivate_collection_point' end,
    'collection_points',
    p_id::text
  );
end $$;

revoke execute on function public.set_collection_point_active(uuid, boolean) from public, anon;
grant execute on function public.set_collection_point_active(uuid, boolean) to authenticated;

-- ───────────── Atendimentos (versão de 20261201110000) ─────────────
create or replace function public.answer_support_ticket(p_ticket uuid, p_answer text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket public.support_tickets;
  v_answer text := trim(coalesce(p_answer, ''));
begin
  if not public.is_admin() then
    raise exception 'NOT_ALLOWED';
  end if;
  if char_length(v_answer) < 5 or char_length(v_answer) > 1000 then
    raise exception 'BUSINESS_RULE: A resposta precisa ter entre 5 e 1000 caracteres.';
  end if;

  select *
    into v_ticket
    from public.support_tickets
   where id = p_ticket
   for update;
  if not found then
    raise exception 'BUSINESS_RULE: Atendimento não encontrado.';
  end if;
  if v_ticket.status <> 'open' then
    raise exception 'BUSINESS_RULE: Este atendimento já foi respondido.';
  end if;

  update public.support_tickets
     set answer = v_answer,
         answered_at = now(),
         answered_by = auth.uid(),
         status = 'answered'
   where id = p_ticket;

  perform public.notify(
    v_ticket.user_id,
    'Atendimento respondido',
    'A equipe respondeu o atendimento ' || v_ticket.protocol || '. Veja a resposta em Ajuda.',
    'info'
  );
  perform public.audit('answer_support_ticket', 'support_tickets', p_ticket::text);
end $$;

revoke execute on function public.answer_support_ticket(uuid, text) from public, anon;
grant execute on function public.answer_support_ticket(uuid, text) to authenticated;

commit;
