-- Equipe responde atendimentos (suporte).
--
-- Até aqui só o autor via o próprio atendimento (policy "atendimentos
-- próprios"); ninguém da equipe lia nem respondia, embora Ajuda, "Reagendar
-- retirada" e o pedido de exclusão (LGPD) abram atendimentos.
--
-- Agora o coletor ativo lê todos os atendimentos e responde pela RPC
-- answer_support_ticket. A resposta fica gravada no próprio atendimento, o
-- status passa a 'answered' e o autor recebe uma notificação com o protocolo.
-- Escrita direta continua revogada: tudo passa pela RPC.

begin;

alter table public.support_tickets
  add column answer text check (answer is null or char_length(answer) <= 1000),
  add column answered_at timestamptz,
  add column answered_by uuid references public.profiles (id) on delete set null;

create index if not exists support_tickets_answered_by_idx
  on public.support_tickets (answered_by);
create index if not exists support_tickets_status_created_idx
  on public.support_tickets (status, created_at desc);

-- Leitura pela equipe: só coletor com conta ativa.
create policy "atendimentos da equipe" on public.support_tickets
  for select to authenticated
  using ((select public.is_collector()));

-- Mesmo padrão de 20261109120000: leitura pelo app, escrita só por RPC.
revoke all on table public.support_tickets from anon;
revoke insert, update, delete on table public.support_tickets from authenticated;
grant select on table public.support_tickets to authenticated;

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
  if not public.is_collector() then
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
