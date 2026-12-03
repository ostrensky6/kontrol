-- 0191 — O fechamento da compra é sempre do financeiro.
--
-- Relatório de ajustes da Rafaela de 02/12/2026 (versão 2.4.8), enviado por
-- Antonio em 03/12/2026:
--   Ajuste 7: "O fechamento do pedido é sempre feito pelo financeiro."
--   Ajuste 6: saem os botões "Fechar com fornecedor" e "Encaminhar à
--   instituição"; o contato com o fornecedor e com a instituição é feito pelo
--   financeiro, fora do sistema. Decisão de Antonio (03/12/2026, 10:14 UTC):
--   um botão só, "Registrar compra feita", apenas para o financeiro.
--
-- Como estava: do "aprovado para compra" em diante (fechar, aguardar
-- pagamento, exceção de pagamento e concluir), bastava a permissão "Aprovar
-- pedidos", que Coordenador e Supervisor também têm.
--
-- Como fica (nas duas ordens de aprovação):
--   1. kontrol_private.financeiro_compras(): quem é o financeiro no fechamento:
--      a função Administrativo e os responsáveis indicados para as etapas
--      "administrativo" e "pagamento" (Cadastros > Responsáveis por etapa), que
--      já recebem os avisos de fechar e de pagar.
--   2. kontrol_private.pode_fechar_compra(): o financeiro ou, na ausência, o
--      Administrador e quem tem "Conduzir a compra inteira".
--   3. exigir_competencia_pedido recusa as passagens aprovado_para_compra →
--      compra_fechada/encaminhado_instituicao → aguardando_pagamento_nf →
--      compra_concluida para quem não é o financeiro. Registrar chegada,
--      confirmar serviço prestado e cancelar não mudam.
--   4. registrar_excecao_pagamento (pagar antes da entrega) segue a mesma regra.
--   5. aprovadores_pedido_interno informa quem fecha a compra ("fechamento"),
--      nas duas ordens, para a tela dizer de quem é a vez.
--   6. Textos: o aviso de "aprovado para compra" e a recusa do produto
--      controlado falam do botão novo. As regras do controlado não mudam.
--
-- Não destrutiva: cria três funções e troca o corpo de cinco existentes. Não
-- muda tabela, coluna, dado, RLS nem trigger.
--
-- Rollback: recriar exigir_competencia_pedido, exigir_funpar_pedido e
--   avisar_passagem_etapa a partir da 0190, registrar_excecao_pagamento a
--   partir da 0170 e aprovadores_pedido_interno a partir da 0188 (o backup do
--   deploy guarda as definições atuais); depois
--   drop function kontrol_private.recusa_fechamento_compra();
--   drop function kontrol_private.pode_fechar_compra();
--   drop function kontrol_private.financeiro_compras();
--   Nenhum dado precisa ser desfeito.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '120s';

do $$
begin
  if to_regprocedure('kontrol_private.pode_decidir_fluxo2(text, jsonb)') is null
     or not exists (select 1 from pg_constraint
                     where conname = 'pedidos_internos_status_check'
                       and pg_get_constraintdef(oid) like '%aguardando_conferencia%') then
    raise exception '0191: requer a migration 0190';
  end if;
end $$;

-- ---- 1. Quem é o financeiro ------------------------------------------------------------------
-- A função Administrativo (como na aprovação financeira da 0188) e os
-- responsáveis das etapas "administrativo" e "pagamento" (0173/0180), que já
-- recebem os avisos de fechar a compra e de pagar.
create or replace function kontrol_private.financeiro_compras()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select case when count(*) > 0 then jsonb_build_object(
           'nome', string_agg(coalesce(pf.nome, pf.email), ', ' order by coalesce(pf.nome, pf.email)),
           'ids', jsonb_agg(pf.id order by coalesce(pf.nome, pf.email)))
         end
    from public.perfis pf
   where not coalesce(pf.suspenso, false)
     and (pf.papel = 'administrativo'
          or pf.id = kontrol_private.responsavel_compras('administrativo')
          or pf.id = kontrol_private.responsavel_compras('pagamento'))
$function$;

revoke all on function kontrol_private.financeiro_compras() from public, anon;
grant execute on function kontrol_private.financeiro_compras() to authenticated, service_role;

comment on function kontrol_private.financeiro_compras() is
  '0191: o financeiro no fechamento das compras (função Administrativo e os responsáveis das etapas administrativo e pagamento), com nome e ids; null quando não há ninguém ativo.';

-- ---- 2. Quem fecha a compra ------------------------------------------------------------------
create or replace function kontrol_private.pode_fechar_compra()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select auth.uid() is not null and (
    coalesce(kontrol_private.conduz_compra(), false)
    or coalesce((kontrol_private.financeiro_compras() -> 'ids') ? auth.uid()::text, false))
$function$;

revoke all on function kontrol_private.pode_fechar_compra() from public, anon;
grant execute on function kontrol_private.pode_fechar_compra() to authenticated, service_role;

comment on function kontrol_private.pode_fechar_compra() is
  '0191: o usuário fecha a compra (registrar compra feita, pagamento, exceção e conclusão)? O financeiro; na ausência, o Administrador ou quem tem "Conduzir a compra inteira".';

create or replace function kontrol_private.recusa_fechamento_compra()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select format(
    'O fechamento da compra é do financeiro (%s). Na ausência, o Administrador ou quem tem "Conduzir a compra inteira" registra.',
    coalesce(kontrol_private.financeiro_compras() ->> 'nome', 'função Administrativo'))
$function$;

revoke all on function kontrol_private.recusa_fechamento_compra() from public, anon;
grant execute on function kontrol_private.recusa_fechamento_compra() to authenticated, service_role;

-- ---- 3. As passagens do fechamento são do financeiro -----------------------------------------
-- Corpo da 0190, com o bloco "0191" antes da separação das duas ordens.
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

  -- 0191: do fechamento da compra à conclusão, a etapa é do financeiro (nas duas ordens)
  if v_uid is not null
     and old.status in ('aprovado_para_compra', 'compra_fechada', 'encaminhado_instituicao', 'aguardando_pagamento_nf')
     and new.status in ('compra_fechada', 'encaminhado_instituicao', 'aguardando_pagamento_nf', 'compra_concluida')
     and not kontrol_private.pode_fechar_compra() then
    raise exception '%', kontrol_private.recusa_fechamento_compra() using errcode = '42501';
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

-- ---- 4. Exceção de pagamento: também do financeiro -------------------------------------------
-- Corpo da 0170, com a conferência "0191" depois da permissão.
create or replace function public.registrar_excecao_pagamento(
  p_pedido_id bigint,
  p_justificativa text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_email text;
  v_status text;
  v_excecao timestamptz;
  v_texto text := nullif(btrim(coalesce(p_justificativa, '')), '');
begin
  if auth.uid() is null then
    raise exception 'Entre no Kontrol para registrar a exceção.' using errcode = '42501';
  end if;
  perform kontrol_private.exigir_permissao('pedido.aprovar');
  -- 0191: a exceção de pagamento é do financeiro, como o fechamento
  if not kontrol_private.pode_fechar_compra() then
    raise exception '%', kontrol_private.recusa_fechamento_compra() using errcode = '42501';
  end if;
  if v_texto is null or char_length(v_texto) < 15 then
    raise exception 'Descreva o acordo que permite pagar antes da entrega (com quem, o quê e por quê).'
      using errcode = '22023';
  end if;
  begin
    v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  exception when others then
    v_email := null;
  end;

  select pi.status, pi.excecao_pagamento_em into v_status, v_excecao
    from public.pedidos_internos pi where pi.id = p_pedido_id for update;
  if not found then
    raise exception 'Pedido interno não encontrado.' using errcode = 'P0002';
  end if;
  if v_status not in ('aprovado_para_compra', 'compra_fechada', 'encaminhado_instituicao') then
    raise exception 'A exceção de pagamento só é registrada depois que a compra é aprovada e antes do pagamento.'
      using errcode = '22023';
  end if;
  if v_excecao is not null then
    raise exception 'Este pedido já tem exceção de pagamento registrada.' using errcode = '22023';
  end if;

  update public.pedidos_internos
     set excecao_pagamento = left(v_texto, 1000),
         excecao_pagamento_por = coalesce(v_email, auth.uid()::text),
         excecao_pagamento_em = now()
   where id = p_pedido_id;
  insert into public.pedidos_internos_aprovacoes (
    pedido_interno_id, etapa, decisao, responsavel, papel, comentario, status_origem, status_destino)
  values (p_pedido_id, 'Exceção: pagamento antes da entrega (acordo registrado)', 'registrado', v_email,
          public.current_papel(), left(v_texto, 1000), v_status, v_status);
  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('pedido_interno', p_pedido_id, v_status, v_status, v_email,
          left('Exceção de pagamento antes da entrega: ' || v_texto, 1000));
  return jsonb_build_object('pedido_id', p_pedido_id, 'excecao_registrada', true);
end $function$;

-- ---- 5. A tela sabe quem fecha a compra, nas duas ordens -------------------------------------
create or replace function public.aprovadores_pedido_interno(p_pedido_id bigint)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_projeto_id bigint;
  v_natureza text;
  v_area_id bigint;
  v_fluxo smallint;
begin
  select pi.projeto_id, pi.natureza, pi.area_id, pi.fluxo
    into v_projeto_id, v_natureza, v_area_id, v_fluxo
    from public.pedidos_internos pi where pi.id = p_pedido_id;
  if not found then
    return null;
  end if;
  -- 0191: nas duas ordens, a tela recebe quem fecha a compra (o financeiro)
  if v_fluxo = 2 then
    return kontrol_private.aprovadores_fluxo2(v_projeto_id, v_area_id)
           || jsonb_build_object('fechamento', kontrol_private.financeiro_compras());
  end if;
  return kontrol_private.aprovadores_pedido(v_projeto_id, v_natureza, v_area_id)
         || jsonb_build_object('fechamento', kontrol_private.financeiro_compras());
end $function$;

-- ---- 6. Textos que citavam os botões antigos -------------------------------------------------
-- Produto controlado: as regras são as da 0190; muda só o nome do botão na mensagem.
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
    raise exception '% Não pode ser compra direta: em "Registrar compra feita", escolha "Pela fundação", com a instituição FUNPAR.', v_base using errcode = '22023';
  end if;
  if new.status = 'encaminhado_instituicao' and coalesce(new.instituicao_destino, '') !~* 'funpar' then
    raise exception '% Em "Registrar compra feita", a instituição tem que ser a FUNPAR.', v_base using errcode = '22023';
  end if;
  return new;
end $function$;

-- Avisos de cada passagem: corpo da 0190; muda o texto do "aprovado para compra"
-- e o de "a caminho".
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
      perform kontrol_private.notificar_pedido('aprovacao_pendente', 'Compra liberada: fazer a compra e registrar no pedido',
        format('%s %s Faça a compra (direto com o fornecedor ou pela instituição) e registre no pedido, em "Registrar compra feita".', v_pedido,
               case when v_antigo = 'aguardando_conferencia' then 'As três aprovações foram dadas e o financeiro conferiu a cotação.' else '' end),
        v_id, v_admin_resp, null, v_chave, 'admin');
      perform kontrol_private.notificar_pedido('sistema', 'Seu pedido interno foi aprovado para compra',
        format('%s A compra foi aprovada.', v_pedido), v_id, v_solicitante, null, v_chave || ':solicitante');

    elsif v_novo in ('compra_fechada', 'encaminhado_instituicao') then
      perform kontrol_private.notificar_pedido('sistema', 'Seu pedido interno está a caminho',
        format('%s %s Quando chegar (ou o serviço for prestado), registre no pedido: o pagamento só sai depois disso.', v_pedido,
               case v_novo when 'compra_fechada' then 'A compra foi feita direto com o fornecedor.' else 'A compra foi encaminhada à instituição.' end),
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

notify pgrst, 'reload schema';

commit;
