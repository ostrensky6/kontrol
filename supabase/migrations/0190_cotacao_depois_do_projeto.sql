-- 0190 — Ordem nova do pedido: as três aprovações primeiro, depois a cotação
-- de quem pediu e, por último, a conferência do financeiro.
--
-- Pedido de Antonio em 01/12/2026 17:57 UTC, com a ordem passada pela Rafaela:
--   "Ordem de permissão: coordenador do laboratório, financeiro e por último o
--    coordenador do projeto. Aí a cotação volta para o solicitante. Ele faz a
--    cotação. E depois vai para o financeiro."
--
-- A ordem fica:
--   laboratório ou campo → financeiro (fonte de pagamento) → coordenador do
--   projeto → cotação de quem pediu (3 orçamentos) → conferência da cotação
--   pelo financeiro, que libera a compra.
--
-- O que muda no banco (sobre a 0189):
--   1. Status novo aguardando_conferencia (só na ordem nova) e as colunas
--      cotacao_conferida_em e cotacao_conferida_por, gravadas só pela RPC.
--   2. decidir_aprovacao_pedido: o financeiro leva ao coordenador do projeto; o
--      coordenador leva à cotação; a conferência do financeiro exige a cotação
--      completa, cria a compra formal e libera a compra. Devolver na
--      conferência volta para a cotação (as três aprovações ficam).
--   3. enviar_cotacao_pedido manda a cotação ao financeiro (conferência).
--   4. O reenvio que volta direto ao coordenador do projeto não exige mais a
--      cotação (ela vem depois dele).
--   5. Escolher o orçamento: quem pediu, na cotação; o financeiro, na conferência.
--   6. Ciclo do dia 10, Funpar para produto controlado, reprovar, avisos e
--      "Aguardando você" conhecem a etapa nova.
--   7. Pedido que estava na cotação sem a aprovação do projeto (ordem da 0189)
--      passa para a vez do coordenador do projeto; os orçamentos ficam.
--   8. Pedido que já enviou a cotação na ordem da 0189 e espera o coordenador
--      do projeto: aprovado por ele, vai direto à conferência do financeiro.
--
-- Não destrutiva: acrescenta um status e duas colunas e troca o corpo de
-- funções existentes (a definição anterior de cada uma está na 0188 ou na 0189).
--
-- Rollback (só se nenhum pedido estiver em aguardando_conferencia; conferir antes com
--   select id, status from public.pedidos_internos where status = 'aguardando_conferencia';):
--   recriar as funções a partir da 0189 (e pode_decidir_fluxo2,
--   formalizar_compra_fluxo2, definir_ciclo_pagamento e
--   proteger_pedido_interno_direto a partir da 0188; o backup do deploy guarda
--   as definições atuais), o check de status sem aguardando_conferencia e
--   alter table public.pedidos_internos drop column cotacao_conferida_em,
--   drop column cotacao_conferida_por (vazias se nenhum pedido passou pela
--   conferência). Pedidos que voltaram de aguardando_cotacao para
--   aguardando_projeto estão em eventos_status com a observação "0190".

begin;

set local lock_timeout = '5s';
set local statement_timeout = '120s';

do $$
begin
  if to_regprocedure('public.enviar_cotacao_pedido(bigint, text)') is null then
    raise exception '0190: requer a migration 0189';
  end if;
end $$;

-- ---- 1. Status novo e quem conferiu ----------------------------------------------------------
alter table public.pedidos_internos drop constraint if exists pedidos_internos_status_check;
alter table public.pedidos_internos add constraint pedidos_internos_status_check check (status = any (array[
  'rascunho', 'em_validacao', 'ajuste_solicitante', 'validado', 'formalizado', 'analise_administrativa',
  'ajuste_compras', 'aprovado_compra', 'orcamentos', 'orcamentos_recebidos', 'aguardando_aprovacao_final',
  'aprovado_para_compra', 'compra_fechada', 'encaminhado_instituicao', 'aguardando_pagamento_nf',
  'compra_concluida', 'cancelado',
  'aguardando_area', 'aguardando_financeiro', 'aguardando_projeto', 'aguardando_cotacao',
  'aguardando_conferencia'
]::text[])) not valid;

alter table public.pedidos_internos add column if not exists cotacao_conferida_em timestamptz;
alter table public.pedidos_internos add column if not exists cotacao_conferida_por text;

comment on column public.pedidos_internos.cotacao_conferida_em is
  '0190: quando o financeiro conferiu a cotação e liberou a compra. Gravado só pela RPC decidir_aprovacao_pedido.';
comment on column public.pedidos_internos.cotacao_conferida_por is
  '0190: e-mail de quem conferiu a cotação pelo financeiro. Gravado só pela RPC decidir_aprovacao_pedido.';
comment on column public.pedidos_internos.fluxo is
  '0188/0190: ordem das aprovações. 1 = antiga (coordenador, laboratório, administrativo, cotação, aprovação final); 2 = nova (laboratório ou campo, financeiro, coordenador do projeto, cotação de quem pediu e conferência do financeiro).';

-- ---- 3. Orçamentos: quem mexe e quem escolhe, em que etapa -----------------------------------

-- Quem pode mexer nos orçamentos, em que etapa (gatilho da 0171).
create or replace function kontrol_private.proteger_cotacao()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_pedido_id bigint;
  v_status text;
  v_fluxo smallint;
  v_mexeu_escolha boolean := false;
  v_aberto boolean;
begin
  if tg_op = 'DELETE' then
    v_pedido_id := old.pedido_interno_id;
  else
    v_pedido_id := new.pedido_interno_id;
  end if;
  select pi.status, pi.fluxo into v_status, v_fluxo from public.pedidos_internos pi where pi.id = v_pedido_id;

  if current_user = 'authenticated' then
    if tg_op = 'UPDATE' then
      if new.pedido_interno_id is distinct from old.pedido_interno_id then
        raise exception 'O orçamento não muda de pedido.' using errcode = '42501';
      end if;
      v_mexeu_escolha := new.escolhida is distinct from old.escolhida
        or new.escolhida_por is distinct from old.escolhida_por
        or new.escolhida_em is distinct from old.escolhida_em
        or new.justificativa_escolha is distinct from old.justificativa_escolha;
    elsif tg_op = 'INSERT' then
      v_mexeu_escolha := new.escolhida or new.escolhida_por is not null
        or new.escolhida_em is not null or new.justificativa_escolha is not null;
    end if;
    if v_mexeu_escolha then
      raise exception 'A escolha do orçamento só é registrada pelo botão "Escolher" do pedido.' using errcode = '42501';
    end if;
    -- 0189/0190: na ordem nova, os orçamentos entram na cotação (depois das
    -- três aprovações) e quando o pedido volta para ajuste
    v_aberto := case when coalesce(v_fluxo, 1) = 2
                     then coalesce(v_status, '') in ('aguardando_cotacao', 'ajuste_solicitante')
                     else coalesce(v_status, '') in ('orcamentos', 'orcamentos_recebidos') end;
    if not v_aberto then
      if coalesce(v_fluxo, 1) = 2 then
        raise exception 'Os orçamentos entram na cotação, depois das três aprovações (laboratório ou campo, financeiro e coordenador do projeto), ou quando o pedido volta para ajuste. No pedido vai só o orçamento prévio.'
          using errcode = '22023';
      end if;
      raise exception 'Orçamentos só entram ou mudam com o pedido em "Cotações solicitadas" ou "Cotações recebidas".'
        using errcode = '22023';
    end if;
    if tg_op = 'DELETE' then
      -- na ordem antiga o escolhido fica; na nova a escolha é refeita no envio
      if old.escolhida and coalesce(v_fluxo, 1) <> 2 then
        raise exception 'O orçamento escolhido não pode ser removido. Escolha outro antes.' using errcode = '22023';
      end if;
      return old;
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'INSERT' then
    new.registrada_em := now();
    new.registrada_por := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email',
                                   new.registrada_por);
  end if;
  new.fornecedor_nome := btrim(new.fornecedor_nome);
  return new;
end $function$;

-- Escolher outro orçamento. Ordem nova (0190): quem pediu, na cotação e no
-- ajuste; o financeiro (ou quem aprova pedidos), também na conferência.
create or replace function public.escolher_orcamento_pedido_interno(p_cotacao_id bigint, p_justificativa text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email', 'sistema');
  v_cot public.pedidos_internos_cotacoes%rowtype;
  v_pedido public.pedidos_internos%rowtype;
  v_menor numeric;
  v_just text := nullif(btrim(coalesce(p_justificativa, '')), '');
  v_compras integer := 0;
  v_aprova boolean := kontrol_private.tem_permissao_efetiva('pedido.aprovar');
begin
  select * into v_cot from public.pedidos_internos_cotacoes where id = p_cotacao_id;
  if not found then
    raise exception 'Orçamento não encontrado.' using errcode = 'P0002';
  end if;
  select * into v_pedido from public.pedidos_internos where id = v_cot.pedido_interno_id for update;
  if v_pedido.fluxo = 2 then
    if v_pedido.status not in ('aguardando_cotacao', 'ajuste_solicitante', 'aguardando_conferencia') then
      raise exception 'O orçamento é escolhido na cotação e pode ser trocado até a conferência do financeiro.'
        using errcode = '22023';
    end if;
    -- 0190: quem pediu faz a cotação e escolhe; na conferência, o financeiro
    -- (ou quem aprova pedidos, o Administrador e quem conduz a compra inteira)
    if v_pedido.status = 'aguardando_conferencia' then
      v_aprova := v_aprova or kontrol_private.pode_decidir_fluxo2(
        v_pedido.status, kontrol_private.aprovadores_fluxo2(v_pedido.projeto_id, v_pedido.area_id));
    end if;
    if not v_aprova and not (v_pedido.status in ('aguardando_cotacao', 'ajuste_solicitante')
                             and lower(btrim(coalesce(v_pedido.solicitante, ''))) = lower(v_email)) then
      raise exception 'Escolher o orçamento é de quem pediu, na cotação, ou do financeiro, na conferência.' using errcode = '42501';
    end if;
  elsif not v_aprova then
    raise exception 'Escolher o orçamento exige a permissão "Aprovar pedidos internos".' using errcode = '42501';
  elsif v_pedido.status <> 'orcamentos_recebidos' then
    raise exception 'O orçamento é escolhido com o pedido em "Cotações recebidas".' using errcode = '22023';
  end if;
  if coalesce((kontrol_private.resumo_orcamentos(v_pedido.id) ->> 'fornecedores')::integer, 0) < 3 then
    raise exception 'Toda compra precisa de 3 orçamentos de fornecedores diferentes antes da escolha.' using errcode = '22023';
  end if;

  select min(valor_total) into v_menor from public.pedidos_internos_cotacoes where pedido_interno_id = v_pedido.id;
  if v_cot.valor_total > v_menor and coalesce(char_length(v_just), 0) < 15 then
    raise exception 'Este não é o orçamento mais barato. Escreva por que ele foi escolhido (prazo, qualidade, exclusividade...).'
      using errcode = '22023';
  end if;
  if char_length(coalesce(v_just, '')) > 1000 then
    raise exception 'Justificativa muito longa (até 1000 caracteres).' using errcode = '22023';
  end if;

  update public.pedidos_internos_cotacoes
     set escolhida = false, escolhida_por = null, escolhida_em = null, justificativa_escolha = null
   where pedido_interno_id = v_pedido.id and escolhida and id <> v_cot.id;
  update public.pedidos_internos_cotacoes
     set escolhida = true, escolhida_por = v_email, escolhida_em = now(), justificativa_escolha = v_just
   where id = v_cot.id;

  insert into public.pedidos_internos_aprovacoes (
    pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
  values (
    v_pedido.id, 'Orçamento escolhido', 'registrado', v_email, public.current_papel(),
    format('%s: R$ %s%s', v_cot.fornecedor_nome, replace(to_char(v_cot.valor_total, 'FM999999999990.00'), '.', ','),
           case when v_just is not null then ' — ' || v_just else ' (menor valor)' end),
    v_pedido.status, v_pedido.status);

  -- um caminho só: o fornecedor escolhido vai para a compra formal ainda não enviada
  if v_cot.fornecedor_id is not null and v_pedido.pedido_compra_id is not null then
    update public.pedidos_compra
       set fornecedor_id = v_cot.fornecedor_id
     where id = v_pedido.pedido_compra_id
       and status in ('solicitado', 'aprovado')
       and fornecedor_id is distinct from v_cot.fornecedor_id;
    get diagnostics v_compras = row_count;
  end if;

  return jsonb_build_object('pedido_id', v_pedido.id, 'cotacao_id', v_cot.id,
                            'menor_valor', v_cot.valor_total <= v_menor, 'compra_atualizada', v_compras > 0);
end $function$;

-- ---- 4. Nome da etapa, quem decide e a recusa ------------------------------------------------

-- Nome de cada vez como fica gravado em pedidos_internos_aprovacoes.etapa.
create or replace function kontrol_private.etapa_fluxo2(p_status text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select case p_status
           when 'aguardando_area' then 'Aprovação do laboratório ou campo'
           when 'aguardando_financeiro' then 'Aprovação financeira'
           when 'aguardando_projeto' then 'Aprovação do coordenador do projeto'
           when 'aguardando_cotacao' then 'Cotação do solicitante'
           when 'aguardando_conferencia' then 'Conferência da cotação pelo financeiro'
         end
$function$;

revoke all on function kontrol_private.etapa_fluxo2(text) from public, anon;
grant execute on function kontrol_private.etapa_fluxo2(text) to authenticated, service_role;

create or replace function kontrol_private.recusa_fluxo2(p_status text, p_aprovadores jsonb)
returns text
language sql
stable
set search_path = ''
as $function$
  select case p_status
    when 'aguardando_area' then format(
      'Esta aprovação é da coordenação de %s (%s). Na ausência, o substituto cadastrado, o Administrador ou quem tem "Conduzir a compra inteira" decide.',
      coalesce(p_aprovadores -> 'laboratorio' ->> 'area', 'laboratório ou campo'),
      coalesce(p_aprovadores -> 'laboratorio' ->> 'nome', 'sem coordenação'))
    when 'aguardando_financeiro' then format(
      'Esta aprovação é do financeiro (%s). Na ausência, o Administrador ou quem tem "Conduzir a compra inteira" decide.',
      coalesce(p_aprovadores -> 'financeiro' ->> 'nome', 'função Administrativo'))
    when 'aguardando_projeto' then format(
      'Esta aprovação é de %s (%s). Na ausência, o Administrador ou quem tem "Conduzir a compra inteira" decide como substituto.',
      coalesce(p_aprovadores -> 'coordenador' ->> 'nome', 'quem coordena'),
      coalesce(p_aprovadores -> 'coordenador' ->> 'rotulo', 'coordenador do projeto'))
    when 'aguardando_cotacao' then
      'O pedido está na cotação, com quem pediu. Nesta etapa, só o Administrador ou quem tem "Conduzir a compra inteira" reprova.'
    when 'aguardando_conferencia' then format(
      'A conferência da cotação é do financeiro (%s). Na ausência, o Administrador ou quem tem "Conduzir a compra inteira" decide.',
      coalesce(p_aprovadores -> 'financeiro' ->> 'nome', 'função Administrativo'))
    else 'Este pedido não está esperando uma das aprovações.'
  end
$function$;

revoke all on function kontrol_private.recusa_fluxo2(text, jsonb) from public, anon;
grant execute on function kontrol_private.recusa_fluxo2(text, jsonb) to authenticated, service_role;

create or replace function kontrol_private.pode_decidir_fluxo2(p_status text, p_aprovadores jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null and (
    coalesce(kontrol_private.conduz_compra(), false)
    or case p_status
         when 'aguardando_area' then coalesce((p_aprovadores -> 'laboratorio' -> 'ids') ? auth.uid()::text, false)
         when 'aguardando_financeiro' then coalesce((p_aprovadores -> 'financeiro' -> 'ids') ? auth.uid()::text, false)
         -- 0190: a conferência da cotação é do financeiro
         when 'aguardando_conferencia' then coalesce((p_aprovadores -> 'financeiro' -> 'ids') ? auth.uid()::text, false)
         when 'aguardando_projeto' then coalesce((p_aprovadores -> 'coordenador' -> 'ids') ? auth.uid()::text, false)
         else false
       end)
$function$;

revoke all on function kontrol_private.pode_decidir_fluxo2(text, jsonb) from public, anon;
grant execute on function kontrol_private.pode_decidir_fluxo2(text, jsonb) to authenticated, service_role;

-- ---- 5. Compra formal: nasce na conferência do financeiro ------------------------------------

create or replace function kontrol_private.formalizar_compra_fluxo2(p_pedido_id bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_p record;
  v_compra record;
  v_compra_id bigint;
  v_fornecedor bigint;
  v_email text;
begin
  begin
    v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  exception when others then
    v_email := null;
  end;
  select pi.id, pi.titulo, pi.solicitante, pi.projeto_id, pi.pedido_compra_id
    into v_p
    from public.pedidos_internos pi where pi.id = p_pedido_id;
  select c.fornecedor_id into v_fornecedor
    from public.pedidos_internos_cotacoes c
   where c.pedido_interno_id = p_pedido_id and c.escolhida
   limit 1;

  if v_p.pedido_compra_id is not null then
    select pc.id, pc.status into v_compra
      from public.pedidos_compra pc where pc.id = v_p.pedido_compra_id for update;
    if not found or v_compra.status = 'cancelado' then
      raise exception 'A compra formal #% deste pedido foi cancelada. Cancele este pedido interno e registre um novo.',
        v_p.pedido_compra_id using errcode = '22023';
    end if;
    v_compra_id := v_compra.id;
    if v_compra.status = 'solicitado' then
      update public.pedidos_compra_itens ci
         set insumo_id = pii.insumo_id,
             quantidade = pii.quantidade,
             custo_unitario_estimado = pii.orcamento_previo,
             quantidade_em = coalesce(pii.quantidade_em, ci.quantidade_em),
             conteudo_embalagem = coalesce(pii.conteudo_embalagem, ci.conteudo_embalagem)
        from public.pedidos_internos_itens pii
       where ci.pedido_id = v_compra_id
         and ci.pedido_interno_item_id = pii.id
         and pii.pedido_interno_id = p_pedido_id
         and pii.insumo_id is not null
         and (ci.insumo_id, ci.quantidade, ci.custo_unitario_estimado, ci.quantidade_em, ci.conteudo_embalagem)
             is distinct from (pii.insumo_id, pii.quantidade, pii.orcamento_previo,
                               coalesce(pii.quantidade_em, ci.quantidade_em),
                               coalesce(pii.conteudo_embalagem, ci.conteudo_embalagem));
      insert into public.pedidos_compra_itens (pedido_id, insumo_id, pedido_interno_item_id, quantidade, custo_unitario_estimado)
      select v_compra_id, pii.insumo_id, pii.id, pii.quantidade, pii.orcamento_previo
        from public.pedidos_internos_itens pii
       where pii.pedido_interno_id = p_pedido_id
         and pii.insumo_id is not null
         and not exists (select 1 from public.pedidos_compra_itens ci
                          where ci.pedido_id = v_compra_id and ci.pedido_interno_item_id = pii.id);
      delete from public.pedidos_compra_itens ci
       where ci.pedido_id = v_compra_id
         and ci.pedido_interno_item_id is not null
         and not exists (select 1 from public.pedidos_internos_itens pii
                          where pii.id = ci.pedido_interno_item_id
                            and pii.pedido_interno_id = p_pedido_id
                            and pii.insumo_id is not null);
      if v_fornecedor is not null then
        update public.pedidos_compra set fornecedor_id = v_fornecedor
         where id = v_compra_id and fornecedor_id is distinct from v_fornecedor;
      end if;
    end if;
    return v_compra_id;
  end if;

  insert into public.pedidos_compra (projeto_id, solicitante, status, observacao, fornecedor_id)
  values (v_p.projeto_id, coalesce(v_p.solicitante, v_email), 'solicitado',
          'Formalizado a partir do pedido interno #' || v_p.id || ': ' || v_p.titulo, v_fornecedor)
  returning id into v_compra_id;

  insert into public.pedidos_compra_itens (pedido_id, insumo_id, pedido_interno_item_id, quantidade, custo_unitario_estimado)
  select v_compra_id, pii.insumo_id, pii.id, pii.quantidade, pii.orcamento_previo
    from public.pedidos_internos_itens pii
   where pii.pedido_interno_id = p_pedido_id and pii.insumo_id is not null;

  update public.pedidos_internos
     set pedido_compra_id = v_compra_id, formalizado_em = coalesce(formalizado_em, now())
   where id = p_pedido_id;

  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('pedido_compra', v_compra_id, null, 'solicitado', v_email,
          'Criado pelo pedido interno #' || p_pedido_id || ' na conferência da cotação pelo financeiro.');
  return v_compra_id;
end $function$;

revoke all on function kontrol_private.formalizar_compra_fluxo2(bigint) from public, anon;

-- ---- 6. Envio e reenvio ----------------------------------------------------------------------

create or replace function public.enviar_pedido_interno(p_pedido_id bigint, p_observacao text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text;
  v_p record;
  v_ap jsonb;
  v_obs text := nullif(btrim(coalesce(p_observacao, '')), '');
  v_fornecedores integer;
  v_com_documento integer;
  v_destino text := 'aguardando_area';
  v_mantem boolean := false;
  v_sit jsonb;
  v_comentario text;
begin
  perform kontrol_private.exigir_permissao('pedido.criar');
  begin
    v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  exception when others then
    v_email := null;
  end;

  select pi.* into v_p from public.pedidos_internos pi where pi.id = p_pedido_id for update;
  if not found then
    raise exception 'Pedido interno não encontrado.' using errcode = 'P0002';
  end if;
  if v_p.fluxo <> 2 then
    raise exception 'Este pedido segue a ordem antiga de aprovações: use "Enviar para validação".' using errcode = '22023';
  end if;
  if lower(btrim(coalesce(v_p.solicitante, ''))) <> lower(coalesce(v_email, '-'))
     and not kontrol_private.tem_permissao_efetiva('pedido.aprovar') then
    raise exception 'Só quem abriu o pedido o envia para aprovação.' using errcode = '42501';
  end if;
  if v_p.status not in ('rascunho', 'ajuste_solicitante') then
    raise exception 'Só pedido em rascunho ou devolvido para ajuste é enviado para aprovação.' using errcode = '22023';
  end if;

  if not exists (select 1 from public.pedidos_internos_itens i where i.pedido_interno_id = p_pedido_id) then
    raise exception 'Inclua ao menos um item antes de enviar.' using errcode = '22023';
  end if;
  if nullif(btrim(coalesce(v_p.justificativa, '')), '') is null then
    raise exception 'Escreva a justificativa técnica antes de enviar.' using errcode = '22023';
  end if;
  if v_p.area_id is null then
    raise exception 'Escolha o laboratório ou o campo do pedido (Editar, no topo do pedido): é a primeira aprovação.'
      using errcode = '22023';
  end if;
  if coalesce(v_p.urgencia, 'normal') in ('alta', 'critica')
     and char_length(btrim(coalesce(v_p.urgencia_justificativa, ''))) < 15 then
    raise exception 'Pedido urgente fura o ciclo do dia 10 e precisa de justificativa: escreva por que não pode esperar o próximo ciclo.'
      using errcode = '22023';
  end if;

  v_ap := kontrol_private.aprovadores_fluxo2(v_p.projeto_id, v_p.area_id);
  if not kontrol_private.conduz_compra() then
    if v_ap ->> 'falta_laboratorio' is not null then
      raise exception '%', v_ap ->> 'falta_laboratorio' using errcode = '22023';
    end if;
    if v_ap ->> 'falta_coordenador' is not null then
      raise exception '%', v_ap ->> 'falta_coordenador' using errcode = '22023';
    end if;
  end if;

  -- 0189/0190: os 3 orçamentos não vão no envio; vêm na cotação, depois das três aprovações

  -- devolvido e corrigido sem mudar o que foi aprovado: volta para quem devolveu
  if v_p.status = 'ajuste_solicitante' and v_p.devolvido_na_etapa is not null
     and v_p.devolvido_na_etapa <> 'aguardando_area' then
    v_sit := public.reenvio_mantem_aprovacoes(p_pedido_id);
    if coalesce((v_sit ->> 'mantem')::boolean, false)
       and (v_p.devolvido_na_etapa <> 'aguardando_projeto' or v_p.aprovacao_financeiro_em is not null)
       and v_p.aprovacao_area_em is not null then
      v_destino := v_p.devolvido_na_etapa;
      v_mantem := true;
    end if;
  end if;

  perform set_config('app.pedido_interno_transicao', 'permitida', true);
  update public.pedidos_internos
     set status = v_destino,
         enviado_validacao_em = now(),
         devolvido_na_etapa = null,
         aprovacao_area_em = case when v_mantem then aprovacao_area_em end,
         aprovacao_area_por = case when v_mantem then aprovacao_area_por end,
         aprovacao_financeiro_em = case when v_mantem and v_destino = 'aguardando_projeto' then aprovacao_financeiro_em end,
         aprovacao_financeiro_por = case when v_mantem and v_destino = 'aguardando_projeto' then aprovacao_financeiro_por end
   where id = p_pedido_id;
  perform set_config('app.pedido_interno_transicao', '', true);

  v_comentario := concat_ws(' ',
    case when v_mantem then format('Corrigido e reenviado: volta para %s, com as aprovações anteriores mantidas.',
                                   lower(kontrol_private.etapa_fluxo2(v_destino)))
         when v_p.status = 'ajuste_solicitante' then 'Corrigido e reenviado: as aprovações recomeçam pelo laboratório ou campo.'
    end,
    v_obs);

  insert into public.pedidos_internos_aprovacoes (
    pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
  values (p_pedido_id,
          case when v_p.status = 'rascunho' then 'Envio para aprovação' else 'Reenvio depois do ajuste' end,
          'registrado', v_email, public.current_papel(), nullif(v_comentario, ''), v_p.status, v_destino);
  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('pedido_interno', p_pedido_id, v_p.status, v_destino, v_email, nullif(v_comentario, ''));

  return jsonb_build_object('status_origem', v_p.status, 'status_destino', v_destino,
                            'aprovacoes_mantidas', v_mantem, 'mudou', coalesce(v_sit -> 'mudou', '[]'::jsonb));
end $function$;

comment on function public.enviar_pedido_interno(bigint, text) is
  '0190: envia (ou reenvia, depois do ajuste) o pedido da ordem nova: exige item, justificativa, laboratório ou campo e quem aprove. Os 3 orçamentos vêm depois das três aprovações, na cotação de quem pediu.';

revoke all on function public.enviar_pedido_interno(bigint, text) from public, anon;
grant execute on function public.enviar_pedido_interno(bigint, text) to authenticated;

-- ---- 7. Aprovar ou devolver: projeto leva à cotação; conferência libera a compra -------------

create or replace function public.decidir_aprovacao_pedido(
  p_pedido_id bigint,
  p_decisao text,
  p_observacao text default null,
  p_dados jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_papel text := public.current_papel();
  v_p record;
  v_ap jsonb;
  v_etapa text;
  v_destino text;
  v_obs text := nullif(btrim(coalesce(p_observacao, '')), '');
  v_dados jsonb := coalesce(p_dados, '{}'::jsonb);
  v_fonte text;
  v_rubrica text;
  v_conformidade text;
  v_compra_id bigint;
begin
  if v_uid is null then
    raise exception 'Entre no Kontrol para registrar a decisão.' using errcode = '42501';
  end if;
  begin
    v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  exception when others then
    v_email := null;
  end;
  if p_decisao is null or p_decisao not in ('aprovado', 'devolvido') then
    raise exception 'Decisão inválida: use aprovar ou devolver. Para encerrar o pedido, use Reprovar.' using errcode = '22023';
  end if;

  select pi.* into v_p from public.pedidos_internos pi where pi.id = p_pedido_id for update;
  if not found then
    raise exception 'Pedido interno não encontrado.' using errcode = 'P0002';
  end if;
  if v_p.fluxo <> 2 or v_p.status not in ('aguardando_area', 'aguardando_financeiro', 'aguardando_projeto', 'aguardando_conferencia') then
    raise exception 'Este pedido não está esperando uma aprovação (laboratório ou campo, financeiro, projeto ou conferência da cotação). A tela foi atualizada.'
      using errcode = '22023';
  end if;
  v_etapa := kontrol_private.etapa_fluxo2(v_p.status);
  v_ap := kontrol_private.aprovadores_fluxo2(v_p.projeto_id, v_p.area_id);
  if not kontrol_private.pode_decidir_fluxo2(v_p.status, v_ap) then
    raise exception '%', kontrol_private.recusa_fluxo2(v_p.status, v_ap) using errcode = '42501';
  end if;

  if p_decisao = 'devolvido' then
    if v_obs is null then
      raise exception 'Escreva o que precisa ser corrigido: quem pediu recebe este texto.' using errcode = '22023';
    end if;
    -- 0190: na conferência, a devolução é da cotação: volta para quem pediu
    -- refazer os orçamentos, com as três aprovações mantidas
    if v_p.status = 'aguardando_conferencia' then
      perform set_config('app.pedido_interno_transicao', 'permitida', true);
      update public.pedidos_internos set status = 'aguardando_cotacao' where id = p_pedido_id;
      perform set_config('app.pedido_interno_transicao', '', true);
      insert into public.pedidos_internos_aprovacoes (
        pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
      values (p_pedido_id, v_etapa, 'devolvido', v_email, v_papel, v_obs, v_p.status, 'aguardando_cotacao');
      insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
      values ('pedido_interno', p_pedido_id, v_p.status, 'aguardando_cotacao', v_email, 'Cotação devolvida: ' || v_obs);
      return jsonb_build_object('pedido_id', p_pedido_id, 'decisao', p_decisao, 'etapa', v_etapa,
                                'status_origem', v_p.status, 'status_destino', 'aguardando_cotacao');
    end if;
    perform set_config('app.pedido_interno_transicao', 'permitida', true);
    update public.pedidos_internos
       set status = 'ajuste_solicitante', devolvido_na_etapa = v_p.status
     where id = p_pedido_id;
    perform set_config('app.pedido_interno_transicao', '', true);
    insert into public.pedidos_internos_aprovacoes (
      pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
    values (p_pedido_id, v_etapa, 'devolvido', v_email, v_papel, v_obs, v_p.status, 'ajuste_solicitante');
    insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
    values ('pedido_interno', p_pedido_id, v_p.status, 'ajuste_solicitante', v_email, 'Devolvido: ' || v_obs);
    return jsonb_build_object('pedido_id', p_pedido_id, 'decisao', p_decisao, 'etapa', v_etapa,
                              'status_origem', v_p.status, 'status_destino', 'ajuste_solicitante');
  end if;

  -- 0136 (D2): quem pediu não aprova o próprio pedido (salvo coordenador do projeto,
  -- Administrador ou quem conduz a compra inteira)
  if not kontrol_private.pode_decidir_proprio_pedido(v_p.solicitante, v_p.projeto_id) then
    raise exception 'Quem pediu não pode validar nem aprovar o próprio pedido. Peça ao coordenador do projeto ou a outra pessoa com a permissão.'
      using errcode = '42501';
  end if;

  perform set_config('app.pedido_interno_transicao', 'permitida', true);
  if v_p.status = 'aguardando_area' then
    v_destino := 'aguardando_financeiro';
    update public.pedidos_internos
       set status = v_destino, aprovacao_area_em = now(), aprovacao_area_por = coalesce(v_email, v_uid::text)
     where id = p_pedido_id;

  elsif v_p.status = 'aguardando_financeiro' then
    v_fonte := nullif(btrim(coalesce(v_dados ->> 'fonte_recurso', '')), '');
    v_rubrica := nullif(btrim(coalesce(v_dados ->> 'rubrica', '')), '');
    v_conformidade := nullif(btrim(coalesce(v_dados ->> 'conformidade_admin', '')), '');
    if v_fonte is null then
      raise exception 'Escolha a fonte de pagamento (Ineo, Funpar, ATGC, CNPq...).' using errcode = '22023';
    end if;
    if not exists (select 1 from public.fontes_recurso f where lower(btrim(f.nome)) = lower(v_fonte) and f.ativo) then
      raise exception 'A fonte "%" não está na lista de fontes de pagamento. Escolha uma da lista ou peça para cadastrá-la em Cadastros.',
        v_fonte using errcode = '22023';
    end if;
    select f.nome into v_fonte from public.fontes_recurso f where lower(btrim(f.nome)) = lower(v_fonte) limit 1;
    if char_length(coalesce(v_rubrica, '')) > 200 or char_length(coalesce(v_conformidade, '')) > 1000 then
      raise exception 'Texto muito longo na rubrica (até 200) ou na conformidade (até 1000 caracteres).' using errcode = '22023';
    end if;
    if exists (select 1 from public.pedidos_internos_itens i
                where i.pedido_interno_id = p_pedido_id
                  and i.tipo in ('material', 'equipamento') and i.insumo_id is null) then
      raise exception 'Há item novo, ainda sem cadastro. Use "Cadastrar insumo" na lista de itens antes da aprovação financeira.'
        using errcode = '22023';
    end if;
    -- 0190: aprovado pelo financeiro, o pedido vai para o coordenador do projeto
    v_destino := 'aguardando_projeto';
    update public.pedidos_internos
       set status = v_destino,
           fonte_recurso = v_fonte,
           rubrica = coalesce(v_rubrica, rubrica),
           conformidade_admin = coalesce(v_conformidade, conformidade_admin),
           observacao_compras = coalesce(v_obs, observacao_compras),
           analisado_em = now(),
           aprovacao_financeiro_em = now(),
           aprovacao_financeiro_por = coalesce(v_email, v_uid::text)
     where id = p_pedido_id;

  elsif v_p.status = 'aguardando_projeto' then
    -- 0190: coordenador do projeto, a última das três aprovações. Depois dela,
    -- quem pediu faz a cotação; a compra formal nasce na conferência do financeiro.
    v_destino := 'aguardando_cotacao';
    -- Pedido que já enviou a cotação na ordem da 0189 (cotação antes do projeto),
    -- depois do último envio para aprovação, não refaz: vai direto à conferência.
    if exists (
      select 1 from public.pedidos_internos_aprovacoes a
       where a.pedido_interno_id = p_pedido_id
         and a.etapa = 'Cotação do solicitante' and a.decisao = 'registrado'
         and a.status_origem = 'aguardando_cotacao' and a.status_destino = 'aguardando_projeto'
         and a.criado_em > coalesce((select max(e.criado_em) from public.pedidos_internos_aprovacoes e
                                      where e.pedido_interno_id = p_pedido_id
                                        and e.status_destino = 'aguardando_area'), '-infinity'::timestamptz)
    ) then
      v_destino := 'aguardando_conferencia';
    end if;
    update public.pedidos_internos
       set status = v_destino,
           validado_em = now(),
           aprovado_coordenador_em = now(),
           aprovador_coordenador = coalesce(v_email, v_uid::text)
     where id = p_pedido_id;

  else
    -- 0190: conferência da cotação pelo financeiro. Com a cotação completa e um
    -- orçamento escolhido, a compra formal nasce aqui e é aprovada junto
    -- (aprovar_compra_ligada, 0170).
    if coalesce((kontrol_private.resumo_orcamentos(p_pedido_id) ->> 'fornecedores')::integer, 0) < 3
       or (select count(distinct lower(btrim(c.fornecedor_nome))) from public.pedidos_internos_cotacoes c
            where c.pedido_interno_id = p_pedido_id and c.anexo_id is not null) < 3 then
      raise exception 'A cotação está incompleta: são precisos 3 orçamentos de fornecedores diferentes, cada um com o documento. Devolva a cotação a quem pediu para completar.'
        using errcode = '22023';
    end if;
    if not exists (select 1 from public.pedidos_internos_cotacoes c
                    where c.pedido_interno_id = p_pedido_id and c.escolhida) then
      raise exception 'Escolha um dos orçamentos antes de liberar a compra.' using errcode = '22023';
    end if;
    v_destino := 'aprovado_para_compra';
    v_compra_id := kontrol_private.formalizar_compra_fluxo2(p_pedido_id);
    update public.pedidos_internos
       set status = v_destino,
           aprovacao_final_em = now(),
           cotacao_conferida_em = now(),
           cotacao_conferida_por = coalesce(v_email, v_uid::text)
     where id = p_pedido_id;
  end if;
  perform set_config('app.pedido_interno_transicao', '', true);

  insert into public.pedidos_internos_aprovacoes (
    pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
  values (p_pedido_id, v_etapa, 'aprovado', v_email, v_papel,
          concat_ws(' ', case when v_fonte is not null then format('Fonte: %s.', v_fonte) end, v_obs),
          v_p.status, v_destino);
  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('pedido_interno', p_pedido_id, v_p.status, v_destino, v_email,
          concat_ws(' ', v_etapa || ': aprovado.', case when v_fonte is not null then format('Fonte: %s.', v_fonte) end, v_obs));

  return jsonb_build_object('pedido_id', p_pedido_id, 'decisao', p_decisao, 'etapa', v_etapa,
                            'status_origem', v_p.status, 'status_destino', v_destino,
                            'pedido_compra_id', v_compra_id);
end $function$;

comment on function public.decidir_aprovacao_pedido(bigint, text, text, jsonb) is
  '0190: aprova ou devolve o pedido na vez em que ele está: laboratório ou campo, financeiro com a fonte de pagamento, coordenador do projeto (que leva à cotação de quem pediu) e a conferência da cotação pelo financeiro, que exige os 3 orçamentos, cria a compra formal e libera a compra. Na conferência, devolver volta para a cotação.';

revoke all on function public.decidir_aprovacao_pedido(bigint, text, text, jsonb) from public, anon;
grant execute on function public.decidir_aprovacao_pedido(bigint, text, text, jsonb) to authenticated;

-- ---- 8. A cotação de quem pediu vai ao financeiro --------------------------------------------

create or replace function public.enviar_cotacao_pedido(p_pedido_id bigint, p_observacao text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text;
  v_p record;
  v_obs text := nullif(btrim(coalesce(p_observacao, '')), '');
  v_fornecedores integer;
  v_com_documento integer;
  v_escolhido record;
  v_comentario text;
begin
  if auth.uid() is null then
    raise exception 'Entre no Kontrol para enviar a cotação.' using errcode = '42501';
  end if;
  begin
    v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  exception when others then
    v_email := null;
  end;

  select pi.* into v_p from public.pedidos_internos pi where pi.id = p_pedido_id for update;
  if not found then
    raise exception 'Pedido interno não encontrado.' using errcode = 'P0002';
  end if;
  if v_p.fluxo <> 2 or v_p.status <> 'aguardando_cotacao' then
    raise exception 'Este pedido não está na cotação. A tela foi atualizada.' using errcode = '22023';
  end if;
  if lower(btrim(coalesce(v_p.solicitante, ''))) <> lower(coalesce(v_email, '-'))
     and not coalesce(kontrol_private.conduz_compra(), false) then
    raise exception 'A cotação é de quem pediu (%). Na ausência, o Administrador ou quem tem "Conduzir a compra inteira" envia.',
      coalesce(v_p.solicitante, 'solicitante') using errcode = '42501';
  end if;

  select count(distinct lower(btrim(c.fornecedor_nome))),
         count(distinct lower(btrim(c.fornecedor_nome))) filter (where c.anexo_id is not null)
    into v_fornecedores, v_com_documento
    from public.pedidos_internos_cotacoes c
   where c.pedido_interno_id = p_pedido_id;
  if v_fornecedores < 3 then
    raise exception 'A cotação precisa de 3 orçamentos de fornecedores diferentes. Este pedido tem %. Registre os que faltam, com o documento de cada um.',
      v_fornecedores using errcode = '22023';
  end if;
  if v_com_documento < 3 then
    raise exception 'Anexe o documento de cada orçamento (PDF, foto ou planilha do fornecedor). Há % com documento; são precisos 3.',
      v_com_documento using errcode = '22023';
  end if;
  -- sem escolha, vale o de menor valor
  if not exists (select 1 from public.pedidos_internos_cotacoes c
                  where c.pedido_interno_id = p_pedido_id and c.escolhida) then
    update public.pedidos_internos_cotacoes
       set escolhida = true, escolhida_por = 'menor valor, no envio da cotação', escolhida_em = now(), justificativa_escolha = null
     where id = (select c.id from public.pedidos_internos_cotacoes c
                  where c.pedido_interno_id = p_pedido_id
                  order by c.valor_total, c.id limit 1);
  end if;
  select c.fornecedor_nome, c.valor_total into v_escolhido
    from public.pedidos_internos_cotacoes c
   where c.pedido_interno_id = p_pedido_id and c.escolhida
   limit 1;

  perform set_config('app.pedido_interno_transicao', 'permitida', true);
  update public.pedidos_internos
     set status = 'aguardando_conferencia', orcamentos_em = now()
   where id = p_pedido_id;
  perform set_config('app.pedido_interno_transicao', '', true);

  v_comentario := concat_ws(' ',
    format('%s orçamentos; escolhido: %s, R$ %s.', v_fornecedores, v_escolhido.fornecedor_nome,
           replace(to_char(v_escolhido.valor_total, 'FM999999999990.00'), '.', ',')),
    v_obs);
  insert into public.pedidos_internos_aprovacoes (
    pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
  values (p_pedido_id, 'Cotação do solicitante', 'registrado', v_email, public.current_papel(), v_comentario,
          'aguardando_cotacao', 'aguardando_conferencia');
  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('pedido_interno', p_pedido_id, 'aguardando_cotacao', 'aguardando_conferencia', v_email,
          'Cotação enviada ao financeiro: ' || v_comentario);

  return jsonb_build_object('pedido_id', p_pedido_id, 'status_origem', 'aguardando_cotacao',
                            'status_destino', 'aguardando_conferencia', 'orcamentos', v_fornecedores,
                            'fornecedor', v_escolhido.fornecedor_nome);
end $function$;

comment on function public.enviar_cotacao_pedido(bigint, text) is
  '0190: quem pediu (ou quem conduz a compra inteira) envia a cotação (3 orçamentos de fornecedores diferentes, cada um com o documento) ao financeiro, que confere e libera a compra; sem escolha, vale o de menor valor.';

revoke all on function public.enviar_cotacao_pedido(bigint, text) from public, anon;
grant execute on function public.enviar_cotacao_pedido(bigint, text) to authenticated;

-- ---- 9. Reprovar também na conferência -------------------------------------------------------

create or replace function public.reprovar_pedido_interno(p_pedido_id bigint, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_papel text := public.current_papel();
  v_p record;
  v_ap jsonb;
  v_etapa text;
  v_quem text;
  v_compra record;
  v_motivo text := nullif(btrim(coalesce(p_motivo, '')), '');
begin
  if v_uid is null then
    raise exception 'Entre no Kontrol para registrar a decisão.' using errcode = '42501';
  end if;
  begin
    v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  exception when others then
    v_email := null;
  end;
  if v_motivo is null then
    raise exception 'Escreva o motivo da reprovação: o solicitante vê esse texto.' using errcode = '22023';
  end if;

  select pi.id, pi.status, pi.natureza, pi.area_id, pi.projeto_id, pi.aprovacao_area_em,
         pi.pedido_compra_id, pi.titulo, pi.fluxo
    into v_p
    from public.pedidos_internos pi
   where pi.id = p_pedido_id
   for update;
  if not found then
    raise exception 'Pedido interno não encontrado.' using errcode = 'P0002';
  end if;

  if v_p.fluxo = 2 and v_p.status in ('aguardando_area', 'aguardando_financeiro', 'aguardando_projeto',
                                       'aguardando_cotacao', 'aguardando_conferencia') then
    -- 0188: a vez em que o pedido está (0189: na cotação, só quem conduz a compra
    -- inteira; 0190: na conferência, o financeiro)
    v_etapa := kontrol_private.etapa_fluxo2(v_p.status);
    v_ap := kontrol_private.aprovadores_fluxo2(v_p.projeto_id, v_p.area_id);
    if not kontrol_private.pode_decidir_fluxo2(v_p.status, v_ap) then
      raise exception '%', kontrol_private.recusa_fluxo2(v_p.status, v_ap) using errcode = '42501';
    end if;
  else
    v_ap := kontrol_private.aprovadores_pedido(v_p.projeto_id, v_p.natureza, v_p.area_id);
    if v_p.status = 'em_validacao' then
      v_etapa := 'Validação das especificações técnicas';
      if not kontrol_private.conduz_compra()
         and not coalesce((v_ap -> 'coordenador' -> 'ids') ? v_uid::text, false) then
        raise exception 'Este pedido é decidido por % (%). Na ausência, o Administrador ou quem tem "Conduzir a compra inteira" decide como substituto.',
          coalesce(v_ap -> 'coordenador' ->> 'nome', 'quem coordena'),
          coalesce(v_ap -> 'coordenador' ->> 'rotulo', 'coordenador competente')
          using errcode = '42501';
      end if;
    elsif v_p.status = 'validado' and coalesce(v_p.natureza, '') = 'material_consumo_lab'
          and v_p.aprovacao_area_em is null then
      v_etapa := 'Aprovação da coordenação do laboratório';
      if not kontrol_private.conduz_compra()
         and not coalesce((v_ap -> 'laboratorio' -> 'ids') ? v_uid::text, false) then
        raise exception 'Esta etapa é da coordenação do laboratório % (%). Na ausência, o substituto cadastrado, o Administrador ou quem tem "Conduzir a compra inteira" decide.',
          coalesce(v_ap -> 'laboratorio' ->> 'area', ''), coalesce(v_ap -> 'laboratorio' ->> 'nome', 'sem coordenador')
          using errcode = '42501';
      end if;
    elsif v_p.status in ('formalizado', 'analise_administrativa') then
      v_etapa := 'Análise de fonte de recurso, rubrica e conformidade';
      perform kontrol_private.exigir_permissao('pedido.aprovar');
    else
      raise exception 'Este pedido não está esperando aprovação. Só se reprova na vez do laboratório, do financeiro, do coordenador do projeto ou na conferência da cotação; em outra etapa, use Cancelar.'
        using errcode = '22023';
    end if;
  end if;

  -- compra ligada (nasce na formalização): nesta etapa nada chegou, então é cancelada junto
  if v_p.pedido_compra_id is not null then
    select pc.id, pc.status into v_compra
      from public.pedidos_compra pc
     where pc.id = v_p.pedido_compra_id
     for update;
    if found and v_compra.status <> 'cancelado' then
      if v_compra.status not in ('solicitado', 'aprovado') then
        raise exception 'A compra deste pedido já foi enviada ao fornecedor. Cancele a compra antes de reprovar.'
          using errcode = '22023';
      end if;
      perform set_config('app.pedido_compra_transicao', 'permitida', true);
      update public.pedidos_compra set status = 'cancelado' where id = v_compra.id;
      perform set_config('app.pedido_compra_transicao', '', true);
    end if;
  end if;

  perform set_config('app.pedido_interno_transicao', 'permitida', true);
  update public.pedidos_internos set status = 'cancelado' where id = p_pedido_id;
  perform set_config('app.pedido_interno_transicao', '', true);

  insert into public.pedidos_internos_aprovacoes (
    pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
  values (p_pedido_id, v_etapa, 'reprovado', v_email, v_papel, v_motivo, v_p.status, 'cancelado');

  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('pedido_interno', p_pedido_id, v_p.status, 'cancelado', v_email, 'Reprovado: ' || v_motivo);

  -- o aviso de cancelamento ao solicitante (avisar_passagem_etapa) já foi gravado
  -- neste mesmo comando; ele passa a dizer quem reprovou e por quê
  select coalesce(nullif(btrim(pf.nome), ''), v_email) into v_quem
    from public.perfis pf where pf.id = v_uid;
  update public.notificacoes n
     set titulo = 'Seu pedido interno foi reprovado',
         corpo = format('Pedido interno #%s: %s. Reprovado por %s (%s). Motivo: %s O pedido foi encerrado.',
                        p_pedido_id, coalesce(v_p.titulo, 'sem título'), coalesce(v_quem, 'quem aprova'),
                        lower(v_etapa), v_motivo || case when right(v_motivo, 1) in ('.', '!', '?') then '' else '.' end)
   where n.entidade_tipo = 'pedido_interno'
     and n.entidade_id = p_pedido_id
     and n.dedupe_key like format('etapa:pedidos_internos:%s:cancelado:%%', p_pedido_id)
     and n.criado_em >= now();

  return jsonb_build_object('pedido_id', p_pedido_id, 'etapa', v_etapa, 'status_origem', v_p.status);
end $function$;

revoke all on function public.reprovar_pedido_interno(bigint, text) from public, anon;
grant execute on function public.reprovar_pedido_interno(bigint, text) to authenticated;

-- ---- 10. Gatilhos que dependem do status -----------------------------------------------------

create or replace function kontrol_private.exigir_competencia_pedido()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_ap jsonb;
begin
  if current_user = 'authenticated' and (
       new.aprovacao_area_em is distinct from old.aprovacao_area_em
       or new.aprovacao_area_por is distinct from old.aprovacao_area_por) then
    raise exception 'A aprovação da coordenação do laboratório só é registrada pelo botão do pedido.'
      using errcode = '42501';
  end if;
  -- 0188: o que só as RPCs da ordem nova gravam
  if current_user = 'authenticated' and (
       new.fluxo is distinct from old.fluxo
       or new.aprovacao_financeiro_em is distinct from old.aprovacao_financeiro_em
       or new.aprovacao_financeiro_por is distinct from old.aprovacao_financeiro_por
       or new.cotacao_conferida_em is distinct from old.cotacao_conferida_em
       or new.cotacao_conferida_por is distinct from old.cotacao_conferida_por
       or new.devolvido_na_etapa is distinct from old.devolvido_na_etapa) then
    raise exception 'A ordem das aprovações e as decisões do pedido só mudam pelos botões do pedido.'
      using errcode = '42501';
  end if;

  if current_user = 'authenticated'
     and old.status not in ('rascunho', 'ajuste_solicitante', 'ajuste_compras')
     and (new.area_id is distinct from old.area_id
          or new.natureza is distinct from old.natureza
          or new.projeto_id is distinct from old.projeto_id) then
    raise exception 'Projeto, tipo de material e laboratório só mudam com o pedido em rascunho ou devolvido para ajuste.'
      using errcode = '42501';
  end if;

  if new.status is not distinct from old.status then
    return new;
  end if;

  -- 0188: cada pedido segue uma ordem só
  if new.fluxo = 2 and new.status in ('em_validacao', 'validado', 'formalizado', 'analise_administrativa',
                                       'ajuste_compras', 'aprovado_compra', 'orcamentos', 'orcamentos_recebidos',
                                       'aguardando_aprovacao_final') then
    raise exception 'Este pedido segue a ordem nova de aprovações (laboratório ou campo, financeiro, projeto, cotação e conferência do financeiro): use "Enviar para aprovação" e os botões de cada etapa.'
      using errcode = '22023';
  end if;
  if new.fluxo = 1 and new.status in ('aguardando_area', 'aguardando_financeiro', 'aguardando_cotacao', 'aguardando_projeto',
                                       'aguardando_conferencia') then
    raise exception 'Este pedido segue a ordem antiga de aprovações e termina nela.' using errcode = '22023';
  end if;
  if new.fluxo = 2 then
    -- as passagens da ordem nova são validadas pelas RPCs enviar_pedido_interno,
    -- decidir_aprovacao_pedido e enviar_cotacao_pedido (0189/0190)
    return new;
  end if;

  -- Envio para validação: precisa haver quem valide (e, para material de
  -- consumo de laboratório, quem aprove pelo laboratório).
  if new.status = 'em_validacao' then
    -- 0184: quem conduz a compra inteira envia mesmo sem coordenador indicado
    if v_uid is not null and not kontrol_private.conduz_compra() then
      v_ap := kontrol_private.aprovadores_pedido(new.projeto_id, new.natureza, new.area_id);
      if v_ap ->> 'falta_coordenador' is not null then
        raise exception '%', v_ap ->> 'falta_coordenador' using errcode = '22023';
      end if;
      if v_ap ->> 'falta_laboratorio' is not null then
        raise exception '%', v_ap ->> 'falta_laboratorio' using errcode = '22023';
      end if;
    end if;
    new.aprovacao_area_em := null;
    new.aprovacao_area_por := null;
    return new;
  end if;

  if old.status = 'em_validacao' and new.status = 'validado' and v_uid is not null then
    v_ap := kontrol_private.aprovadores_pedido(new.projeto_id, new.natureza, new.area_id);
    if v_ap ->> 'falta_coordenador' is not null and not kontrol_private.conduz_compra() then
      raise exception '%', v_ap ->> 'falta_coordenador' using errcode = '42501';
    end if;
    if not kontrol_private.conduz_compra()
       and not coalesce((v_ap -> 'coordenador' -> 'ids') ? v_uid::text, false) then
      raise exception 'Este pedido é validado por % (%). Na ausência, o Administrador ou quem tem "Conduzir a compra inteira" valida como substituto.',
        coalesce(v_ap -> 'coordenador' ->> 'nome', 'quem coordena'),
        coalesce(v_ap -> 'coordenador' ->> 'rotulo', 'coordenador competente')
        using errcode = '42501';
    end if;
    return new;
  end if;

  if old.status = 'validado'
     and new.status not in ('ajuste_solicitante', 'cancelado')
     and coalesce(new.natureza, '') = 'material_consumo_lab'
     and new.aprovacao_area_em is null then
    raise exception 'Material de consumo de laboratório precisa da aprovação da coordenação do laboratório antes de seguir para compras.'
      using errcode = '42501';
  end if;

  return new;
end $function$;

revoke all on function kontrol_private.exigir_competencia_pedido() from public, anon;


create or replace function kontrol_private.exigir_funpar_pedido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_itens text;
  v_base text;
begin
  if new.status is not distinct from old.status
     or new.status not in ('em_validacao', 'aguardando_area', 'aprovado_compra', 'aguardando_cotacao',
                           'aguardando_projeto', 'aguardando_conferencia', 'compra_fechada', 'encaminhado_instituicao') then
    return new;
  end if;
  v_itens := kontrol_private.itens_controlados_pedido(new.id);
  if v_itens is null then
    return new;
  end if;
  v_base := format('Produto controlado (%s): a ATGC não tem licença, a compra só sai pela FUNPAR, em projeto com recurso na fundação.', v_itens);

  if new.status in ('em_validacao', 'aguardando_area') and new.projeto_id is null then
    raise exception '% Escolha o projeto do pedido (Editar, no topo).', v_base using errcode = '22023';
  end if;
  if new.status = 'aprovado_compra' and coalesce(new.fonte_recurso, '') !~* 'funpar' then
    raise exception '% Na análise administrativa, a fonte do recurso tem que ser a FUNPAR.', v_base using errcode = '22023';
  end if;
  -- 0190: a aprovação financeira leva ao projeto; a fonte é conferida ali, na cotação e na conferência
  if new.status in ('aguardando_projeto', 'aguardando_cotacao', 'aguardando_conferencia') and coalesce(new.fonte_recurso, '') !~* 'funpar' then
    raise exception '% Na aprovação financeira, a fonte de pagamento tem que ser a Funpar.', v_base using errcode = '22023';
  end if;
  if new.status = 'compra_fechada' then
    raise exception '% Não pode ser compra direta: use "Encaminhar à instituição", com destino FUNPAR.', v_base using errcode = '22023';
  end if;
  if new.status = 'encaminhado_instituicao' and coalesce(new.instituicao_destino, '') !~* 'funpar' then
    raise exception '% Encaminhe à FUNPAR (instituição de destino: FUNPAR).', v_base using errcode = '22023';
  end if;
  return new;
end $function$;

create or replace function kontrol_private.definir_ciclo_pagamento()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_urgente boolean := coalesce(new.urgencia, 'normal') in ('alta', 'critica');
begin
  if tg_op = 'INSERT' then
    if v_urgente and nullif(btrim(coalesce(new.urgencia_justificativa, '')), '') is null
       and new.origem = 'reposicao_estoque' then
      new.urgencia_justificativa := 'Reposição de insumo crítico abaixo do mínimo (gerada pelo painel de estoque).';
    end if;
    if current_user = 'authenticated' then
      new.ciclo_pagamento := null;
    end if;
    return new;
  end if;

  if current_user = 'authenticated' and new.ciclo_pagamento is distinct from old.ciclo_pagamento then
    raise exception 'O ciclo de pagamento é definido pelo sistema na aprovação da coordenação.' using errcode = '42501';
  end if;

  -- envio (ou reenvio): urgência precisa de justificativa; ciclo recomeça
  if new.status in ('em_validacao', 'aguardando_area') and new.status is distinct from old.status then
    if v_urgente and char_length(btrim(coalesce(new.urgencia_justificativa, ''))) < 15 then
      raise exception 'Pedido urgente fura o ciclo do dia 10 e precisa de justificativa: escreva por que não pode esperar o próximo ciclo.'
        using errcode = '22023';
    end if;
    new.ciclo_pagamento := null;
    return new;
  end if;

  -- 0188/0190: ordem nova, a liberação da compra (conferência da cotação pelo
  -- financeiro) define o ciclo
  if old.status = 'aguardando_conferencia' and new.status = 'aprovado_para_compra' then
    new.ciclo_pagamento := kontrol_private.ciclo_para(now(), v_urgente);
    return new;
  end if;
  if new.fluxo = 2 then
    return new;
  end if;

  if old.status = 'em_validacao' and new.status = 'validado' then
    new.ciclo_pagamento := kontrol_private.ciclo_para(now(), v_urgente);
    return new;
  end if;
  if new.aprovacao_area_em is not null and old.aprovacao_area_em is null then
    new.ciclo_pagamento := kontrol_private.ciclo_para(new.aprovacao_area_em, v_urgente);
  end if;
  return new;
end $function$;

create or replace function kontrol_private.proteger_pedido_interno_direto()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  v_editaveis constant text[] := array['rascunho', 'ajuste_solicitante', 'ajuste_compras'];
  v_protegidas constant text[] := array[
    'status', 'solicitante', 'pedido_compra_id', 'validado_em', 'formalizado_em', 'analisado_em',
    'orcamentos_em', 'fechado_em', 'encaminhado_em', 'aprovacao_final_em', 'pagamento_nf_em',
    'concluido_em', 'recebido_em', 'recebido_por', 'rubrica', 'conformidade_admin',
    'observacao_compras', 'comprador_responsavel', 'aprovador_coordenador',
    'aprovado_coordenador_em', 'aprovador_coordenador_diferente', 'modalidade_compra',
    'modalidade_definida_em', 'modalidade_definida_por', 'instituicao_destino',
    'protocolo_externo', 'data_envio_instituicao', 'data_retorno_instituicao',
    'observacao_administrativa', 'origem',
    -- 0188
    'fluxo', 'aprovacao_financeiro_em', 'aprovacao_financeiro_por', 'devolvido_na_etapa',
    -- 0190
    'cotacao_conferida_em', 'cotacao_conferida_por'
  ];
  v_novo jsonb;
  v_antigo jsonb;
  v_coluna text;
begin
  if current_user <> 'authenticated'
    or kontrol_private.tem_permissao_efetiva('pedido.aprovar') then
    return new;
  end if;

  if lower(coalesce(old.solicitante, '')) <> lower(coalesce(auth.jwt() ->> 'email', '-')) then
    raise exception 'Só quem abriu o pedido interno pode alterá-lo. Quem aprova pedidos usa as etapas do pedido.'
      using errcode = '42501';
  end if;

  v_novo := to_jsonb(new) - 'atualizado_em' - 'enviado_validacao_em';
  v_antigo := to_jsonb(old) - 'atualizado_em' - 'enviado_validacao_em';

  if not (old.status = any (v_editaveis)) then
    if v_novo = v_antigo then
      new.enviado_validacao_em := old.enviado_validacao_em;
      return new;
    end if;
    raise exception 'O pedido interno só pode ser alterado em rascunho ou em ajuste.'
      using errcode = '42501';
  end if;

  foreach v_coluna in array v_protegidas loop
    if (v_novo -> v_coluna) is distinct from (v_antigo -> v_coluna) then
      raise exception 'O campo % só muda pelas etapas do pedido interno.', v_coluna
        using errcode = '42501';
    end if;
  end loop;
  return new;
end $function$;

-- ---- 11. Avisos de cada passagem -------------------------------------------------------------

create or replace function kontrol_private.avisar_passagem_etapa()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_coluna text := coalesce(nullif(tg_argv[0], ''), 'status');
  v_novo_reg jsonb := to_jsonb(new);
  v_novo text;
  v_antigo text;
  v_id bigint := (to_jsonb(new) ->> 'id')::bigint;
  v_permissao text;
  v_titulo text;
  v_corpo text;
  v_entidade_tipo text;
  v_entidade_id bigint := (to_jsonb(new) ->> 'id')::bigint;
  v_chave text;
  v_rotulo text;
  v_usuario uuid;
  v_solicitante uuid;
  v_pedido text;
  v_admin_resp uuid;
  v_libera date;
  v_reenvio text;
begin
  v_novo := v_novo_reg ->> v_coluna;
  if tg_op = 'UPDATE' then
    v_antigo := to_jsonb(old) ->> v_coluna;
  end if;
  if v_novo is null or v_novo is not distinct from v_antigo then
    return null;
  end if;
  v_chave := format('etapa:%s:%s:%s:%s', tg_table_name, v_id, v_novo,
    (extract(epoch from clock_timestamp()) * 1000)::bigint);

  if tg_table_name = 'pedidos_internos' then
    v_pedido := format('Pedido interno #%s: %s.', v_id, coalesce(v_novo_reg ->> 'titulo', 'sem título'));
    v_solicitante := kontrol_private.usuario_por_email(v_novo_reg ->> 'solicitante');
    v_admin_resp := kontrol_private.responsavel_compras('administrativo');
    v_reenvio := case when v_antigo = 'ajuste_solicitante' then ' Corrigido e reenviado por quem pediu.' else '' end;

    -- ---- 0188: ordem nova ----
    if v_novo = 'aguardando_area' then
      select coalesce(c.coordenador_id, c.substituto_id), c.nome into v_usuario, v_rotulo
        from public.coordenacoes_area c
       where c.id = nullif(v_novo_reg ->> 'area_id', '')::bigint;
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno aguardando a sua aprovação (laboratório ou campo)',
        format('%s %s: primeira das três aprovações. Solicitante: %s.%s', v_pedido, coalesce(v_rotulo, 'Laboratório ou campo'),
               coalesce(v_novo_reg ->> 'solicitante', '—'), v_reenvio),
        v_id, v_usuario, 'pedido.aprovar', v_chave);

    elsif v_novo = 'aguardando_financeiro' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno aguardando a aprovação financeira',
        format('%s O laboratório ou campo já aprovou. Escolha a fonte de pagamento e aprove.%s', v_pedido, v_reenvio),
        v_id, v_admin_resp, null, v_chave, 'admin');

    -- 0190: depois do financeiro, o coordenador do projeto (a última das três aprovações)
    elsif v_novo = 'aguardando_projeto' then
      if nullif(v_novo_reg ->> 'projeto_id', '') is not null then
        select coordenador_id into v_usuario
          from public.projetos where id = (v_novo_reg ->> 'projeto_id')::bigint;
      else
        select pf.id into v_usuario
          from public.perfis pf
         where pf.papel = 'supervisor' and not coalesce(pf.suspenso, false)
         order by coalesce(pf.nome, pf.email)
         limit 1;
      end if;
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno aguardando a sua aprovação (coordenador do projeto)',
        format('%s Laboratório ou campo e financeiro (fonte: %s) já aprovaram. Falta a sua, a última das três; depois, quem pediu faz a cotação.%s', v_pedido,
               coalesce(v_novo_reg ->> 'fonte_recurso', '—'), v_reenvio),
        v_id, v_usuario, 'pedido.aprovar', v_chave);

    -- 0190: aprovado pelo coordenador do projeto, a cotação é de quem pediu;
    -- devolvida pelo financeiro na conferência, volta para ela
    elsif v_novo = 'aguardando_cotacao' and v_antigo = 'aguardando_conferencia' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'O financeiro devolveu a cotação do seu pedido',
        format('%s O financeiro pediu correção nos orçamentos; o motivo está no histórico do pedido. Corrija a cotação e envie de novo ao financeiro. As três aprovações continuam valendo.',
               v_pedido),
        v_id, v_solicitante, null, v_chave);

    elsif v_novo = 'aguardando_cotacao' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Faça a cotação do seu pedido: 3 orçamentos',
        format('%s As três aprovações foram dadas (fonte: %s). Registre 3 orçamentos de fornecedores diferentes, com o documento de cada um, e envie a cotação ao financeiro.',
               v_pedido, coalesce(v_novo_reg ->> 'fonte_recurso', '—')),
        v_id, v_solicitante, null, v_chave);

    -- 0190: a cotação vai para o financeiro conferir e liberar a compra
    elsif v_novo = 'aguardando_conferencia' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Cotação recebida: conferir e liberar a compra',
        format('%s Quem pediu enviou os 3 orçamentos. Confira, troque o escolhido se precisar e libere a compra, ou devolva a cotação.', v_pedido),
        v_id, v_admin_resp, null, v_chave, 'admin');

    elsif v_novo = 'ajuste_solicitante' and (v_novo_reg ->> 'fluxo') = '2' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno devolvido para você corrigir',
        format('%s Devolvido na %s. Corrija e reenvie: se itens, valor, justificativa e projeto não mudarem, ele volta direto para quem devolveu.',
               v_pedido, lower(coalesce(kontrol_private.etapa_fluxo2(v_novo_reg ->> 'devolvido_na_etapa'), 'aprovação'))),
        v_id, v_solicitante, null, v_chave);

    -- ---- ordem antiga (0136/0169/0173/0176) ----
    elsif v_novo = 'em_validacao' then
      if nullif(v_novo_reg ->> 'projeto_id', '') is not null then
        select coordenador_id into v_usuario
          from public.projetos where id = (v_novo_reg ->> 'projeto_id')::bigint;
      else
        select pf.id into v_usuario
          from public.perfis pf
         where pf.papel = 'supervisor' and not coalesce(pf.suspenso, false)
         order by coalesce(pf.nome, pf.email)
         limit 1;
      end if;
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno aguardando validação',
        format('%s Solicitante: %s.', v_pedido, coalesce(v_novo_reg ->> 'solicitante', '—')),
        v_id, v_usuario, 'pedido.aprovar', v_chave);

    elsif v_novo = 'validado' and coalesce(v_novo_reg ->> 'natureza', '') = 'material_consumo_lab'
          and v_novo_reg ->> 'aprovacao_area_em' is null then
      select c.coordenador_id, c.nome into v_usuario, v_rotulo
        from public.coordenacoes_area c
       where c.id = nullif(v_novo_reg ->> 'area_id', '')::bigint;
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno aguardando a coordenação do laboratório',
        format('%s Laboratório: %s. O coordenador do projeto já validou.', v_pedido, coalesce(v_rotulo, 'não informado')),
        v_id, v_usuario, 'pedido.aprovar', v_chave);

    elsif v_novo = 'validado'
          and kontrol_private.ciclo_libera_em(nullif(v_novo_reg ->> 'ciclo_pagamento', '')::date,
                v_novo_reg ->> 'urgencia', v_novo_reg ->> 'urgencia_justificativa') is not null then
      v_libera := kontrol_private.ciclo_libera_em(nullif(v_novo_reg ->> 'ciclo_pagamento', '')::date,
                    v_novo_reg ->> 'urgencia', v_novo_reg ->> 'urgencia_justificativa');
      perform kontrol_private.notificar_pedido('sistema',
        format('Pedido interno validado: aguarda o ciclo de %s', kontrol_private.rotulo_ciclo(v_libera)),
        format('%s %s Aprovado depois do prazo do dia 10, entrou no ciclo de %s: a formalização abre em %s, e você recebe outro aviso nesse dia.',
               v_pedido,
               case when v_antigo in ('ajuste_solicitante', 'ajuste_compras')
                    then 'Reenviado depois do ajuste, com as aprovações mantidas.'
                    else 'O coordenador validou.' end,
               kontrol_private.rotulo_ciclo(v_libera), to_char(v_libera, 'DD/MM/YYYY')),
        v_id, v_admin_resp, null, v_chave, 'admin');

    elsif v_novo = 'validado' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno validado: formalizar a compra',
        format('%s %s Formalize para seguir à autorização administrativa.', v_pedido,
               case when v_antigo in ('ajuste_solicitante', 'ajuste_compras')
                    then 'Reenviado depois do ajuste, com as aprovações mantidas.'
                    else 'O coordenador validou.' end),
        v_id, v_admin_resp, null, v_chave, 'admin');

    elsif v_novo in ('ajuste_solicitante', 'ajuste_compras') then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno devolvido para ajuste',
        format('%s Devolvido %s. Ajuste e reenvie: se valor, justificativa e projeto não mudarem, as aprovações continuam valendo.', v_pedido,
               case v_novo when 'ajuste_solicitante' then 'pela validação' else 'pelo administrativo' end),
        v_id, v_solicitante, null, v_chave);

    elsif v_novo in ('formalizado', 'analise_administrativa') and v_antigo is distinct from 'formalizado' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno aguardando autorização administrativa',
        format('%s Defina fonte e rubrica e autorize a compra.', v_pedido),
        v_id, v_admin_resp, null, v_chave, 'admin');

    elsif v_novo = 'aprovado_compra' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Compra autorizada: pedir os 3 orçamentos',
        format('%s Autorizado pelo administrativo (fonte: %s; rubrica: %s).', v_pedido,
               coalesce(v_novo_reg ->> 'fonte_recurso', '—'), coalesce(v_novo_reg ->> 'rubrica', '—')),
        v_id, v_admin_resp, null, v_chave, 'admin');

    elsif v_novo = 'orcamentos_recebidos' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Orçamentos recebidos: escolher o orçamento',
        format('%s Os 3 orçamentos foram registrados. Escolha um e envie para a aprovação final.', v_pedido),
        v_id, v_admin_resp, null, v_chave, 'admin');

    elsif v_novo = 'aguardando_aprovacao_final' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno aguardando aprovação final',
        format('%s Orçamento escolhido; falta a aprovação final da compra.', v_pedido),
        v_id, v_admin_resp, null, v_chave, 'admin');

    -- ---- daqui em diante, as duas ordens seguem iguais ----
    elsif v_novo = 'aprovado_para_compra' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Compra aprovada: fechar com o fornecedor',
        format('%s %s Feche com o fornecedor ou encaminhe à instituição.', v_pedido,
               case when v_antigo = 'aguardando_conferencia' then 'As três aprovações foram dadas e o financeiro conferiu a cotação.' else '' end),
        v_id, v_admin_resp, null, v_chave, 'admin');
      perform kontrol_private.notificar_pedido('sistema', 'Seu pedido interno foi aprovado para compra',
        format('%s A compra foi aprovada.', v_pedido), v_id, v_solicitante, null, v_chave || ':solicitante');

    elsif v_novo in ('compra_fechada', 'encaminhado_instituicao') then
      perform kontrol_private.notificar_pedido('sistema', 'Seu pedido interno está a caminho',
        format('%s %s Quando chegar (ou o serviço for prestado), registre no pedido: o pagamento só sai depois disso.', v_pedido,
               case v_novo when 'compra_fechada' then 'A compra foi fechada com o fornecedor.' else 'Foi encaminhado à instituição.' end),
        v_id, v_solicitante, null, v_chave);

    elsif v_novo = 'aguardando_pagamento_nf' then
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Pedido interno aguardando pagamento e nota fiscal',
        format('%s Entrega registrada. Faça o pagamento e anexe a nota fiscal.', v_pedido),
        v_id, kontrol_private.responsavel_compras('pagamento'), null, v_chave, 'admin');

    elsif v_novo = 'compra_concluida' then
      perform kontrol_private.notificar_pedido('sistema', 'Seu pedido interno foi concluído',
        format('%s Compra concluída e paga.', v_pedido), v_id, v_solicitante, null, v_chave);

    elsif v_novo = 'cancelado' then
      perform kontrol_private.notificar_pedido('sistema', 'Seu pedido interno foi cancelado',
        format('%s O motivo está no histórico do pedido.', v_pedido), v_id, v_solicitante, null, v_chave);
    end if;
    return null;
  end if;

  if tg_table_name = 'pedidos_compra' and v_novo = 'solicitado' then
    if coalesce(v_novo_reg ->> 'observacao', '') like 'Formalizado a partir do pedido interno #%' then
      return null;
    end if;
    v_permissao := 'compras.aprovar';
    v_titulo := 'Compra aguardando aprovação';
    v_corpo := format('Compra #%s solicitada%s.', v_id,
      coalesce(' para ' || nullif(v_novo_reg ->> 'projeto', ''), ''));
    v_entidade_tipo := 'pedido_compra';
  elsif tg_table_name = 'pedidos_compra' and v_novo in ('aprovado', 'enviado') then
    v_permissao := 'compras.receber';
    v_titulo := case v_novo when 'aprovado' then 'Compra aprovada: acompanhe até o recebimento'
      else 'Compra enviada: prepare o recebimento' end;
    v_corpo := format('Compra #%s está %s.', v_id, case v_novo when 'aprovado' then 'aprovada' else 'enviada' end);
    v_entidade_tipo := 'pedido_compra';
  elsif tg_table_name = 'lotes_estoque' and v_novo = 'quarentena' then
    v_permissao := 'estoque.lote.aceitar';
    select especificacao into v_rotulo from public.insumos where id = (v_novo_reg ->> 'insumo_id')::bigint;
    v_titulo := 'Lote em quarentena aguardando aceite';
    v_corpo := format('Lote %s de %s aguarda conferência e aceite.',
      coalesce(v_novo_reg ->> 'codigo_lote', '#' || v_id), coalesce(v_rotulo, 'insumo'));
    v_entidade_tipo := 'lote';
    v_chave := format('etapa:lotes_estoque:%s:quarentena', v_id);
  elsif tg_table_name = 'orcamentos' and v_novo = 'revisado' then
    v_permissao := 'orcamentos.emitir';
    v_titulo := 'Módulo laboratorial revisado: proposta pronta para emissão';
    v_corpo := format('O orçamento de análises #%s foi revisado.', v_id);
    if v_novo_reg ->> 'demanda_id' is not null then
      v_entidade_tipo := 'demanda';
      v_entidade_id := (v_novo_reg ->> 'demanda_id')::bigint;
    else
      v_entidade_tipo := 'orcamento';
    end if;
  elsif tg_table_name = 'orcamento_projetos' and v_novo = 'enviado' then
    v_permissao := 'orcamentos.emitir';
    v_titulo := 'Custos de projeto revisados: proposta pronta para emissão';
    v_corpo := format('Os custos de projeto #%s foram revisados.', v_id);
    if v_novo_reg ->> 'demanda_id' is not null then
      v_entidade_tipo := 'demanda';
      v_entidade_id := (v_novo_reg ->> 'demanda_id')::bigint;
    else
      v_entidade_tipo := 'orcamento_projeto';
    end if;
  else
    return null;
  end if;

  begin
    insert into public.notificacoes (tipo, titulo, corpo, entidade_tipo, entidade_id, permissao_destino, usuario_destino, dedupe_key)
    values ('aprovacao_pendente', v_titulo, v_corpo, v_entidade_tipo, v_entidade_id, v_permissao, v_usuario, v_chave)
    on conflict do nothing;
  exception when others then
    raise warning 'Kontrol: aviso de etapa não gravado (% #%): %', tg_table_name, v_id, sqlerrm;
  end;
  return null;
end $function$;

-- ---- 12. Aguardando você ---------------------------------------------------------------------

create or replace function public.aguardando_voce()
returns jsonb
language plpgsql
stable
set search_path = ''
as $function$
declare
  v_saida jsonb := '[]'::jsonb;
  v_qtd bigint;
  v_itens jsonb;
  v_uid uuid := auth.uid();
  v_admin boolean := coalesce(public.current_papel(), '') = 'admin';
  v_conduz boolean := coalesce(kontrol_private.conduz_compra(), false);
  v_financeiro boolean := false;
begin
  if v_uid is null then
    return v_saida;
  end if;
  -- 0188: financeiro = função Administrativo ou o responsável do administrativo
  v_financeiro := coalesce(public.current_papel(), '') = 'administrativo'
    or v_uid is not distinct from kontrol_private.responsavel_compras('administrativo');

  -- coordenador do projeto: validação (ordem antiga) e a última aprovação (ordem nova)
  with minhas as (
    select p.id, '#' || p.id || ' · ' || coalesce(p.titulo, 'sem título') as rotulo,
           coalesce(p.enviado_validacao_em, p.atualizado_em, p.criado_em) as desde
      from public.pedidos_internos p
     where p.status in ('em_validacao', 'aguardando_projeto')
       and (v_admin or coalesce(
             (kontrol_private.aprovadores_pedido(p.projeto_id, p.natureza, p.area_id) -> 'coordenador' -> 'ids') ? v_uid::text,
             false))
  )
  select (select count(*) from minhas),
         coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo))
                     from (select id, rotulo from minhas order by desde limit 3) s), '[]'::jsonb)
    into v_qtd, v_itens;
  if v_qtd > 0 or kontrol_private.tem_permissao_efetiva('pedido.aprovar') then
    v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'pedidos_validacao', 'quantidade', v_qtd, 'itens', v_itens));
  end if;

  -- 0189/0190: a cotação é de quem pediu (depois das três aprovações)
  with minhas as (
    select p.id, '#' || p.id || ' · ' || coalesce(p.titulo, 'sem título') as rotulo, p.atualizado_em as desde
      from public.pedidos_internos p
     where p.status = 'aguardando_cotacao'
       and lower(btrim(coalesce(p.solicitante, ''))) = lower(coalesce(auth.jwt() ->> 'email', '-'))
  )
  select (select count(*) from minhas),
         coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo))
                     from (select id, rotulo from minhas order by desde limit 3) s), '[]'::jsonb)
    into v_qtd, v_itens;
  if v_qtd > 0 then
    v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'pedidos_cotacao', 'quantidade', v_qtd, 'itens', v_itens));
  end if;

  -- coordenação do laboratório ou do campo (coordenador ou substituto)
  with minhas as (
    select p.id, '#' || p.id || ' · ' || coalesce(p.titulo, 'sem título') as rotulo, p.atualizado_em as desde
      from public.pedidos_internos p
      join public.coordenacoes_area c on c.id = p.area_id
     where ((p.status = 'validado' and p.natureza = 'material_consumo_lab' and p.aprovacao_area_em is null)
            or p.status = 'aguardando_area')
       and (v_admin or v_uid in (c.coordenador_id, c.substituto_id))
  )
  select (select count(*) from minhas),
         coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo))
                     from (select id, rotulo from minhas order by desde limit 3) s), '[]'::jsonb)
    into v_qtd, v_itens;
  if v_qtd > 0 then
    v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'pedidos_laboratorio', 'quantidade', v_qtd, 'itens', v_itens));
  end if;

  -- etapas de compras (responsável do administrativo; sem ele, o Administrador),
  -- quem conduz a compra inteira e, na ordem nova, o financeiro
  if v_admin or v_conduz or v_financeiro then
    with fila as (
      select p.id, '#' || p.id || ' · ' || coalesce(p.titulo, 'sem título') as rotulo, p.atualizado_em as desde
        from public.pedidos_internos p
       where p.status in ('formalizado', 'analise_administrativa', 'aguardando_financeiro', 'aguardando_conferencia')
          or (p.status = 'validado'
              and (coalesce(p.natureza, '') <> 'material_consumo_lab' or p.aprovacao_area_em is not null)
              and (v_conduz
                   or kontrol_private.ciclo_libera_em(p.ciclo_pagamento, p.urgencia, p.urgencia_justificativa) is null))
    )
    select (select count(*) from fila),
           coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo))
                       from (select id, rotulo from fila order by desde limit 3) s), '[]'::jsonb)
      into v_qtd, v_itens;
    if v_qtd > 0 then
      v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'pedidos_administrativo', 'quantidade', v_qtd, 'itens', v_itens));
    end if;
  end if;
  if v_admin or v_conduz or v_uid is not distinct from kontrol_private.responsavel_compras('administrativo') then
    with fila as (
      select p.id, '#' || p.id || ' · ' || coalesce(p.titulo, 'sem título') as rotulo, p.atualizado_em as desde
        from public.pedidos_internos p
       where p.status in ('aprovado_compra', 'orcamentos', 'orcamentos_recebidos', 'aguardando_aprovacao_final', 'aprovado_para_compra')
    )
    select (select count(*) from fila),
           coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo))
                       from (select id, rotulo from fila order by desde limit 3) s), '[]'::jsonb)
      into v_qtd, v_itens;
    if v_qtd > 0 then
      v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'pedidos_compras', 'quantidade', v_qtd, 'itens', v_itens));
    end if;
  end if;
  if v_admin or v_conduz or v_uid is not distinct from kontrol_private.responsavel_compras('pagamento') then
    with prontos as (
      select p.id, '#' || p.id || ' · ' || coalesce(p.titulo, 'sem título') as rotulo, p.atualizado_em as desde
        from public.pedidos_internos p
       where p.status = 'aguardando_pagamento_nf'
          or (p.status in ('compra_fechada', 'encaminhado_instituicao') and kontrol_private.pendencia_pagamento(p.id) is null)
    )
    select (select count(*) from prontos),
           coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo))
                       from (select id, rotulo from prontos order by desde limit 3) s), '[]'::jsonb)
      into v_qtd, v_itens;
    if v_qtd > 0 then
      v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'pedidos_pagamento', 'quantidade', v_qtd, 'itens', v_itens));
    end if;
  end if;

  if kontrol_private.tem_permissao_efetiva('compras.aprovar') then
    with soltas as (
      select pc.id, 'Compra #' || pc.id || coalesce(' · ' || nullif(pc.projeto, ''), '') as rotulo, pc.criado_em
        from public.pedidos_compra pc
       where pc.status = 'solicitado'
         and coalesce(pc.observacao, '') not like 'Formalizado a partir do pedido interno #%'
         and not exists (select 1 from public.pedidos_internos pi where pi.pedido_compra_id = pc.id)
    )
    select (select count(*) from soltas),
           coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo))
                       from (select id, rotulo from soltas order by criado_em limit 3) s), '[]'::jsonb)
      into v_qtd, v_itens;
    v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'compras_aprovar', 'quantidade', v_qtd, 'itens', v_itens));
  end if;

  if kontrol_private.tem_permissao_efetiva('compras.receber') then
    select count(*) into v_qtd from public.pedidos_compra where status in ('aprovado', 'enviado', 'em_transito');
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo)), '[]'::jsonb) into v_itens
    from (
      select id, 'Compra #' || id || coalesce(' · ' || nullif(projeto, ''), '') as rotulo
      from public.pedidos_compra where status in ('aprovado', 'enviado', 'em_transito')
      order by criado_em limit 3
    ) s;
    v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'compras_receber', 'quantidade', v_qtd, 'itens', v_itens));
  end if;

  if kontrol_private.tem_permissao_efetiva('orcamentos.emitir') then
    with prontas as (
      select d.id, coalesce(d.titulo, 'Proposta #' || d.id) as rotulo, d.criado_em
      from public.demandas_propostas d
      where d.status in ('nova', 'em_analise')
        and (
          exists (select 1 from public.orcamentos o where o.demanda_id = d.id and o.status_operacional = 'revisado')
          or exists (select 1 from public.orcamento_projetos p where p.demanda_id = d.id and p.status = 'enviado')
        )
        and not exists (
          select 1 from public.orcamento_final_versoes f
          where f.demanda_id = d.id and f.status not in ('cancelado', 'substituido')
        )
    )
    select (select count(*) from prontas),
      coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo))
        from (select id, rotulo from prontas order by criado_em limit 3) s), '[]'::jsonb)
    into v_qtd, v_itens;
    v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'propostas_emitir', 'quantidade', v_qtd, 'itens', v_itens));
  end if;

  if kontrol_private.tem_permissao_efetiva('planejamento.editar') then
    select count(*) into v_qtd from public.planejamento where coalesce(status_operacional, 'rascunho') = 'rascunho';
    select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'rotulo', s.rotulo)), '[]'::jsonb) into v_itens
    from (
      select id, coalesce(nome, 'Plano #' || id) as rotulo
      from public.planejamento where coalesce(status_operacional, 'rascunho') = 'rascunho'
      order by coalesce(data_alvo, criado_em::date), id limit 3
    ) s;
    v_saida := v_saida || jsonb_build_array(jsonb_build_object('chave', 'planos_rascunho', 'quantidade', v_qtd, 'itens', v_itens));
  end if;

  return v_saida;
end $function$;

-- ---- 13. Pedidos no meio do caminho ---------------------------------------------------------
-- Na ordem da 0189 a cotação vinha antes do coordenador do projeto. Pedido que
-- está na cotação sem a aprovação do projeto passa para a vez dele; os
-- orçamentos já registrados ficam para a cotação, que vem depois.
do $$
declare
  r record;
begin
  for r in
    select pi.id from public.pedidos_internos pi
     where pi.fluxo = 2 and pi.status = 'aguardando_cotacao' and pi.aprovado_coordenador_em is null
     order by pi.id
  loop
    perform set_config('app.pedido_interno_transicao', 'permitida', true);
    update public.pedidos_internos set status = 'aguardando_projeto' where id = r.id;
    perform set_config('app.pedido_interno_transicao', '', true);
    insert into public.pedidos_internos_aprovacoes (
      pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
    values (r.id, 'Ordem nova das aprovações', 'registrado', 'sistema', null,
            'Ordem nova (0190): o coordenador do projeto aprova antes da cotação. Os orçamentos já registrados ficam para a cotação.',
            'aguardando_cotacao', 'aguardando_projeto');
    insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
    values ('pedido_interno', r.id, 'aguardando_cotacao', 'aguardando_projeto', 'sistema',
            '0190: ordem nova, o coordenador do projeto aprova antes da cotação.');
  end loop;
end $$;

notify pgrst, 'reload schema';

commit;
