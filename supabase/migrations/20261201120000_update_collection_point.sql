-- Edição e desativação de pontos de coleta pela equipe.
--
-- A tabela já tem a coluna `is_active boolean not null default true` desde a
-- migration inicial, e as RPCs de pedido e doação já recusam ponto inativo.
-- Por isso não criamos outra coluna: `is_active` é o "ativo" do ponto (o app
-- expõe como `active`).
--
-- Leitura: estudante e doador continuam vendo só pontos ativos, exceto o ponto
-- de um pedido ou doação seus (para não sumir o local de retirada do
-- histórico). O coletor ativo vê todos, inclusive os inativos, para gerenciar.
--
-- Escrita: só pelas RPCs abaixo, por coletor com conta ativa. Ao alterar,
-- desativar ou reativar um ponto, os estudantes com pedido em aberto (status
-- diferente de 'delivered' e 'cancelled') naquele ponto recebem um aviso (RF03).
-- Desativar com pedidos em aberto é permitido; o aviso informa o estudante.

begin;

drop policy if exists "pontos para contas ativas" on public.collection_points;
create policy "pontos para contas ativas"
on public.collection_points for select to authenticated
using (
  (select public.current_user_is_active())
  and (
    is_active
    or (select public.is_collector())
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
  v_req record;
begin
  if not public.is_collector() then
    raise exception 'NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.collection_points where id = p_id) then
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
  if not public.is_collector() then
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

commit;
