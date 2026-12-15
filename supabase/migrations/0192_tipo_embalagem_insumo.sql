-- 0192 — Tipo de embalagem do insumo no lugar do "frasco" fixo.
--
-- Relatório de Ajustes do App Kontrol (homologação de 14/12/2026, preparado
-- pela Rafaela), enviado por Antonio em 15/12/2026, item "Tipo de embalagem":
--   no Novo pedido aparecia "Disponível: 6 frasco(s) de 200 Un" e "Unidade:
--   frasco" para um pacote de microtubos; o mesmo "frasco" ia para o Estoque e
--   para a coluna "Unid." do termo de referência. O pedido: o cadastro do
--   insumo diz como a embalagem é chamada (pacote, caixa, kit, frasco,
--   unidade...) e o app usa esse nome.
--
-- Como estava: desde a 0123, todo insumo contado em embalagens fechadas é
-- chamado de "frasco" pelo banco (unidade do saldo, unidade da reserva no
-- planejamento, recusa da chegada com fração e texto do histórico da compra).
--
-- Como fica:
--   1. insumos.tipo_embalagem (texto, aceita vazio): uma chave de lista fechada
--      (frasco, pacote, caixa, kit, unidade, galao, saco, rolo, tubo, ampola,
--      fardo, cartela, lata). A mesma lista está em
--      src/lib/estoque/tipo-embalagem.ts.
--   2. public.rotulo_tipo_embalagem(texto): o nome para a tela, com o plural
--      entre parênteses ("pacote(s)", "galão(ões)"). Sem tipo no cadastro
--      devolve o neutro "embalagem(ns)", que nunca está errado.
--   3. v_estoque_saldo: unidade_saldo passa de "frasco(s) de 200 Un" para
--      "pacote(s) de 200 Un" (ou "embalagem(ns) de 200 Un" sem tipo). As 20
--      colunas continuam as mesmas, na mesma ordem; tipo_embalagem entra no
--      fim. As contas de saldo não mudam.
--   4. v_planejamento_compromissos_estoque: unidade_quantidade segue a mesma
--      troca. Colunas e contas iguais.
--   5. kontrol_private.lote_do_recebimento: a recusa de chegada com fração de
--      embalagem fala o nome da embalagem. A regra não muda.
--   6. kontrol_private.receber_item_compra_formal: a recusa de conteúdo zero e
--      o texto do histórico da compra falam o nome da embalagem. A regra não
--      muda.
--
-- Nenhum insumo recebe tipo aqui: quem sabe se é pacote ou caixa é o
-- laboratório, que preenche no cadastro ou pela planilha. Até lá a tela diz
-- "embalagem".
--
-- Não destrutiva: acrescenta uma coluna que aceita vazio, uma função de texto
-- e troca textos em duas views e duas funções. Não muda dado, RLS, trigger,
-- permissão nem regra de saldo. As views continuam com security_invoker.
--
-- Rollback: recriar v_estoque_saldo (0144), v_planejamento_compromissos_estoque
--   (0127), kontrol_private.lote_do_recebimento (0123) e
--   kontrol_private.receber_item_compra_formal (0127) a partir das definições
--   guardadas no backup do deploy; depois
--   drop function public.rotulo_tipo_embalagem(text);
--   alter table public.insumos drop constraint insumos_tipo_embalagem_check;
--   alter table public.insumos drop column tipo_embalagem;  -- só depois de exportar o que foi preenchido
--   A coluna tipo_embalagem de v_estoque_saldo só sai recriando a view (drop
--   view em cascata levaria v_estoque_saldo_tipo e v_previsao_suprimentos):
--   deixá-la é inofensivo.

begin;

set local lock_timeout = '5s';
set local statement_timeout = '120s';

do $$
begin
  if to_regprocedure('kontrol_private.pode_fechar_compra()') is null then
    raise exception '0192: requer a migration 0191';
  end if;
  if to_regprocedure('kontrol_private.lote_do_recebimento(bigint, numeric, text, numeric, numeric)') is null
     or to_regprocedure('kontrol_private.receber_item_compra_formal(bigint, bigint, numeric, date, text, text, numeric, bigint)') is null then
    raise exception '0192: funções de recebimento da 0123/0127 não encontradas';
  end if;
end $$;

-- ---- 1. A coluna no cadastro do insumo -------------------------------------------------------

alter table public.insumos add column if not exists tipo_embalagem text;

alter table public.insumos drop constraint if exists insumos_tipo_embalagem_check;
alter table public.insumos add constraint insumos_tipo_embalagem_check check (
  tipo_embalagem is null
  or tipo_embalagem in ('frasco', 'pacote', 'caixa', 'kit', 'unidade', 'galao', 'saco',
                        'rolo', 'tubo', 'ampola', 'fardo', 'cartela', 'lata')
);

comment on column public.insumos.tipo_embalagem is
  '0192: como a embalagem fechada do insumo é chamada (frasco, pacote, caixa, kit, unidade, galao, saco, rolo, tubo, ampola, fardo, cartela, lata). Vazio = "embalagem". Vai para o pedido, o estoque e a coluna Unid. do termo de referência.';

-- ---- 2. O nome para a tela -------------------------------------------------------------------
-- Os mesmos textos de nomeEmbalagemVariavel (src/lib/estoque/tipo-embalagem.ts).

create or replace function public.rotulo_tipo_embalagem(p_tipo text)
returns text
language sql
immutable
set search_path = ''
as $function$
  select case p_tipo
    when 'frasco' then 'frasco(s)'
    when 'pacote' then 'pacote(s)'
    when 'caixa' then 'caixa(s)'
    when 'kit' then 'kit(s)'
    when 'unidade' then 'unidade(s)'
    when 'galao' then 'galão(ões)'
    when 'saco' then 'saco(s)'
    when 'rolo' then 'rolo(s)'
    when 'tubo' then 'tubo(s)'
    when 'ampola' then 'ampola(s)'
    when 'fardo' then 'fardo(s)'
    when 'cartela' then 'cartela(s)'
    when 'lata' then 'lata(s)'
    else 'embalagem(ns)'
  end
$function$;

comment on function public.rotulo_tipo_embalagem(text) is
  '0192: nome da embalagem do insumo para a tela ("pacote(s)", "galão(ões)"); sem tipo, "embalagem(ns)".';

-- As views são security_invoker: quem lê o saldo executa a função.
revoke all on function public.rotulo_tipo_embalagem(text) from public, anon;
grant execute on function public.rotulo_tipo_embalagem(text) to authenticated, service_role;

-- ---- 3. Saldo do estoque ---------------------------------------------------------------------
-- Definição em produção (0144, conferida em 15/12/2026 no backup do dia), com
-- duas mudanças: o texto de unidade_saldo e a coluna tipo_embalagem no fim.

create or replace view public.v_estoque_saldo
with (security_invoker = true) as
 SELECT anterior.insumo_id,
    anterior.tipo_insumo_id,
    anterior.tipo_insumo,
    anterior.classe_tipo_insumo,
    anterior.nome_item,
    anterior.especificacao,
    anterior.unidade,
    anterior.em_maos,
    anterior.em_quarentena,
    anterior.bloqueado,
    anterior.vencido,
    anterior.reservado,
    anterior.disponivel,
    anterior.ponto_reposicao,
    anterior.estoque_seguranca,
    anterior.lead_time_dias,
    anterior.categoria_compra,
    anterior.modelo_quantidade,
    anterior.unidade_saldo,
    i.ativo,
    i.tipo_embalagem
   FROM ( WITH lotes_utilizaveis AS (
                 SELECT l.id
                   FROM lotes_estoque l
                  WHERE l.modelo_quantidade = 'LEGADO'::text AND (l.status = ANY (ARRAY['aceito'::text, 'em_uso'::text])) AND (menor_validade(l.validade, l.validade_apos_abertura) IS NULL OR menor_validade(l.validade, l.validade_apos_abertura) >= CURRENT_DATE) OR l.modelo_quantidade = 'EMBALAGEM_FECHADA'::text AND l.status = 'aceito'::text AND (l.validade IS NULL OR l.validade >= CURRENT_DATE)
                ), reservas AS (
                 SELECT r.insumo_id,
                    COALESCE(sum(r.quantidade - COALESCE(r.quantidade_consumida, 0::numeric)), 0::numeric) AS reservado
                   FROM reservas_estoque r
                     JOIN lotes_utilizaveis lu ON lu.id = r.lote_id
                  WHERE (r.status = ANY (ARRAY['reservado'::text, 'parcial'::text])) AND r.lote_id IS NOT NULL
                  GROUP BY r.insumo_id
                ), saldos AS (
                 SELECT i_1.id AS insumo_id,
                    i_1.tipo_insumo_id,
                    ti.nome AS tipo_insumo,
                    ti.classe AS classe_tipo_insumo,
                    i_1.nome_item,
                    i_1.especificacao,
                    i_1.unidade,
                    COALESCE(sum(l.quantidade_atual) FILTER (WHERE l.modelo_quantidade = 'LEGADO'::text AND (l.status = ANY (ARRAY['aceito'::text, 'em_uso'::text])) OR l.modelo_quantidade = 'EMBALAGEM_FECHADA'::text AND l.status = 'aceito'::text), 0::numeric) AS em_maos,
                    COALESCE(sum(l.quantidade_atual) FILTER (WHERE l.status = 'quarentena'::text), 0::numeric) AS em_quarentena,
                    COALESCE(sum(l.quantidade_atual) FILTER (WHERE l.status = 'bloqueado'::text), 0::numeric) AS bloqueado,
                    COALESCE(sum(l.quantidade_atual) FILTER (WHERE l.modelo_quantidade = 'LEGADO'::text AND (l.status = ANY (ARRAY['aceito'::text, 'em_uso'::text])) AND menor_validade(l.validade, l.validade_apos_abertura) < CURRENT_DATE OR l.modelo_quantidade = 'EMBALAGEM_FECHADA'::text AND l.status = 'aceito'::text AND l.validade < CURRENT_DATE), 0::numeric) AS vencido,
                    COALESCE(r.reservado, 0::numeric) AS reservado,
                    COALESCE(sum(l.quantidade_atual) FILTER (WHERE l.modelo_quantidade = 'LEGADO'::text AND (l.status = ANY (ARRAY['aceito'::text, 'em_uso'::text])) AND (menor_validade(l.validade, l.validade_apos_abertura) IS NULL OR menor_validade(l.validade, l.validade_apos_abertura) >= CURRENT_DATE) OR l.modelo_quantidade = 'EMBALAGEM_FECHADA'::text AND l.status = 'aceito'::text AND (l.validade IS NULL OR l.validade >= CURRENT_DATE)), 0::numeric) AS disponivel_bruto,
                    i_1.ponto_reposicao,
                    i_1.estoque_seguranca,
                    i_1.lead_time_dias,
                    i_1.categoria_compra,
                        CASE
                            WHEN bool_or(l.modelo_quantidade <> 'EMBALAGEM_FECHADA'::text AND l.quantidade_atual > 0::numeric) THEN 'LEGADO'::text
                            WHEN i_1.quantidade_embalagem > 0::numeric AND NULLIF(btrim(i_1.unidade), ''::text) IS NOT NULL THEN 'EMBALAGEM_FECHADA'::text
                            ELSE 'LEGADO'::text
                        END AS modelo_quantidade,
                    i_1.quantidade_embalagem,
                    i_1.tipo_embalagem
                   FROM insumos i_1
                     LEFT JOIN tipo_insumos ti ON ti.id = i_1.tipo_insumo_id
                     LEFT JOIN lotes_estoque l ON l.insumo_id = i_1.id
                     LEFT JOIN reservas r ON r.insumo_id = i_1.id
                  GROUP BY i_1.id, ti.id, r.reservado
                )
         SELECT saldos.insumo_id,
            saldos.tipo_insumo_id,
            saldos.tipo_insumo,
            saldos.classe_tipo_insumo,
            saldos.nome_item,
            saldos.especificacao,
            saldos.unidade,
            saldos.em_maos,
            saldos.em_quarentena,
            saldos.bloqueado,
            saldos.vencido,
            saldos.reservado,
            GREATEST(0::numeric, saldos.disponivel_bruto - saldos.reservado) AS disponivel,
            saldos.ponto_reposicao,
            saldos.estoque_seguranca,
            saldos.lead_time_dias,
            saldos.categoria_compra,
            saldos.modelo_quantidade,
                CASE
                    WHEN saldos.modelo_quantidade = 'EMBALAGEM_FECHADA'::text THEN (((public.rotulo_tipo_embalagem(saldos.tipo_embalagem) || ' de '::text) || to_char(saldos.quantidade_embalagem, 'FM999999990.######'::text)) || ' '::text) || btrim(saldos.unidade)
                    ELSE saldos.unidade
                END AS unidade_saldo
           FROM saldos) anterior
     JOIN insumos i ON i.id = anterior.insumo_id;

-- ---- 4. Compromissos do planejamento ---------------------------------------------------------
-- Definição da 0127, com o nome da embalagem do insumo no lugar de "frasco(s)".

create or replace view public.v_planejamento_compromissos_estoque
with (security_invoker = true) as
 SELECT p.id AS planejamento_id,
    p.nome AS planejamento_nome,
    p.projeto_id,
    pr.nome AS projeto_nome,
    p.data_inicio_prevista,
    p.data_fim_prevista,
    p.data_alvo,
    p.prioridade,
    p.status_operacional,
    r.insumo_id,
    i.especificacao,
    i.unidade,
    r.lote_id,
    sum(r.quantidade - COALESCE(r.quantidade_consumida, 0::numeric)) AS quantidade_comprometida,
        CASE
            WHEN le.modelo_quantidade = 'EMBALAGEM_FECHADA'::text
              THEN public.rotulo_tipo_embalagem(i.tipo_embalagem) || ' de ' || to_char(le.conteudo_embalagem_snapshot, 'FM999999990.######') || ' ' || btrim(COALESCE(le.unidade_fisica_snapshot, i.unidade))
            ELSE i.unidade
        END AS unidade_quantidade
   FROM reservas_estoque r
     JOIN planejamento p ON p.id = r.planejamento_id
     LEFT JOIN projetos pr ON pr.id = p.projeto_id
     LEFT JOIN insumos i ON i.id = r.insumo_id
     LEFT JOIN lotes_estoque le ON le.id = r.lote_id
  WHERE r.status = ANY (ARRAY['reservado'::text, 'parcial'::text])
  GROUP BY p.id, p.nome, p.projeto_id, pr.nome, p.data_inicio_prevista, p.data_fim_prevista, p.data_alvo, p.prioridade, p.status_operacional, r.insumo_id, i.especificacao, i.unidade, i.tipo_embalagem, r.lote_id, le.modelo_quantidade, le.conteudo_embalagem_snapshot, le.unidade_fisica_snapshot;

-- ---- 5. Recusa de chegada com fração de embalagem -------------------------------------------
-- Corpo em produção (0123), com uma mudança: a mensagem da recusa.

create or replace function kontrol_private.lote_do_recebimento(p_insumo_id bigint, p_quantidade numeric, p_quantidade_em text, p_conteudo numeric, p_custo numeric)
 returns jsonb
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_insumo public.insumos%rowtype;
  v_modelo text := kontrol_private.modelo_quantidade_insumo(p_insumo_id);
  v_conteudo numeric;
  v_frascos numeric;
begin
  select * into v_insumo from public.insumos where id = p_insumo_id;
  v_conteudo := coalesce(nullif(p_conteudo, 0), nullif(v_insumo.quantidade_embalagem, 0));

  if v_modelo = 'EMBALAGEM_FECHADA' and v_conteudo is not null then
    v_frascos := case when p_quantidade_em = 'unidade' then p_quantidade / v_conteudo else p_quantidade end;
    if v_frascos <> trunc(v_frascos) then
      raise exception 'Este insumo é contado em % de % %. Receba um número inteiro.',
        public.rotulo_tipo_embalagem(v_insumo.tipo_embalagem),
        to_char(v_conteudo, 'FM999999990.######'), coalesce(v_insumo.unidade, '')
        using errcode = '22023';
    end if;
    return jsonb_build_object(
      'modelo', 'EMBALAGEM_FECHADA',
      'quantidade', v_frascos,
      'custo_unitario', case
        when p_custo is null then null
        when p_quantidade_em = 'unidade' then p_custo * v_conteudo
        else p_custo
      end,
      'unidade_fisica', btrim(v_insumo.unidade),
      'conteudo', v_conteudo,
      'unidade_consumo', btrim(coalesce(nullif(v_insumo.unidade_consumo, ''), v_insumo.unidade)),
      'fator', coalesce(nullif(v_insumo.fator_conversao, 0), 1)
    );
  end if;

  -- Insumo ainda por volume (lote antigo com saldo) ou sem dados de embalagem.
  return jsonb_build_object(
    'modelo', 'LEGADO',
    'quantidade', case
      when p_quantidade_em = 'embalagem' and v_conteudo is not null then p_quantidade * v_conteudo
      else p_quantidade
    end,
    'custo_unitario', case
      when p_custo is null then null
      when p_quantidade_em = 'embalagem' and v_conteudo is not null then p_custo / v_conteudo
      else p_custo
    end
  );
end $function$;

-- ---- 6. Chegada pela compra: textos ----------------------------------------------------------
-- Corpo em produção (0127), com três mudanças: a recusa de conteúdo zero, o
-- tipo de embalagem lido junto do item e o texto do histórico da compra.

create or replace function kontrol_private.receber_item_compra_formal(p_pedido_id bigint, p_item_id bigint, p_quantidade numeric, p_validade date, p_codigo text, p_responsavel text, p_conteudo_embalagem numeric, p_local_id bigint)
 returns bigint
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_item record;
  v_quantidade numeric;
  v_total_recebido numeric;
  v_lote jsonb;
  v_lote_id bigint;
  v_pedido_interno_id bigint;
  v_tudo_recebido boolean;
  v_compra_concluida boolean;
  v_conteudo numeric;
begin
  perform kontrol_private.exigir_permissao('compras.receber');
  if p_conteudo_embalagem is not null and p_conteudo_embalagem <= 0 then
    raise exception 'O conteúdo da embalagem deve ser maior que zero.' using errcode = '22023';
  end if;
  if p_local_id is not null and not exists (select 1 from locais where id = p_local_id) then
    raise exception 'Local de armazenamento não encontrado.' using errcode = '22023';
  end if;
  select
    pi.id, pi.pedido_id, pi.insumo_id, pi.quantidade,
    coalesce(pi.quantidade_recebida, case when pi.lote_id is not null then pi.quantidade else 0 end) as quantidade_recebida,
    pi.custo_unitario_estimado, pi.pedido_interno_item_id, pi.quantidade_em, pi.conteudo_embalagem,
    p.status as pedido_status, p.projeto, f.nome as fornecedor, i.categoria_compra, i.tipo_embalagem
  into v_item
  from pedidos_compra_itens pi
  join pedidos_compra p on p.id = pi.pedido_id
  join insumos i on i.id = pi.insumo_id
  left join fornecedores f on f.id = p.fornecedor_id
  where pi.id = p_item_id and pi.pedido_id = p_pedido_id
  for update of pi, p;
  if not found then
    raise exception 'Item do pedido de compra nao encontrado.' using errcode = 'P0002';
  end if;
  if v_item.quantidade_recebida >= v_item.quantidade then
    raise exception 'Item ja foi recebido integralmente.' using errcode = '22023';
  end if;
  if v_item.pedido_status not in ('aprovado','enviado','em_transito') then
    raise exception 'Status do pedido nao permite recebimento.' using errcode = '22023';
  end if;
  v_quantidade := coalesce(p_quantidade, v_item.quantidade - v_item.quantidade_recebida);
  if v_quantidade <= 0 then
    raise exception 'Quantidade recebida deve ser maior que zero.' using errcode = '22023';
  end if;
  v_total_recebido := v_item.quantidade_recebida + v_quantidade;
  if v_total_recebido > v_item.quantidade then
    raise exception 'Quantidade recebida excede o saldo pendente do item.' using errcode = '22023';
  end if;
  if v_item.categoria_compra = 'critico' and p_validade is null then
    raise exception 'Validade e obrigatoria para receber insumo critico.' using errcode = '22023';
  end if;

  -- Conteúdo diferente na chegada vale só para esta entrega (lote e livro); o
  -- item da compra continua com o conteúdo pedido. O custo segue por embalagem.
  v_conteudo := coalesce(p_conteudo_embalagem, v_item.conteudo_embalagem);
  v_lote := kontrol_private.lote_do_recebimento(
    v_item.insumo_id, v_quantidade, v_item.quantidade_em, v_conteudo,
    v_item.custo_unitario_estimado
  );
  v_lote_id := kontrol_private.criar_lote_recebido(
    v_item.insumo_id, v_lote, p_codigo, p_validade, v_item.fornecedor, v_item.projeto, p_responsavel
  );
  if p_local_id is not null then
    update lotes_estoque set local_id = p_local_id where id = v_lote_id;
  end if;
  insert into estoque_movimentacoes(insumo_id, tipo, quantidade, custo_unitario, motivo, referencia, lote_id)
  values (
    v_item.insumo_id, 'entrada', (v_lote->>'quantidade')::numeric, (v_lote->>'custo_unitario')::numeric,
    'compra/recebimento', 'pedido_compra ' || p_pedido_id || '; item ' || p_item_id, v_lote_id
  );
  insert into pedidos_compra_item_recebimentos(
    pedido_compra_id, pedido_compra_item_id, pedido_interno_item_id, lote_id, insumo_id,
    quantidade, custo_unitario, codigo_lote, fornecedor, validade, responsavel,
    conteudo_embalagem, local_id
  ) values (
    p_pedido_id, p_item_id, v_item.pedido_interno_item_id, v_lote_id, v_item.insumo_id,
    v_quantidade, v_item.custo_unitario_estimado, nullif(btrim(p_codigo), ''),
    v_item.fornecedor, p_validade, p_responsavel,
    v_conteudo, p_local_id
  );
  update pedidos_compra_itens
     set lote_id = case when v_total_recebido >= v_item.quantidade then v_lote_id else lote_id end,
         quantidade_recebida = v_total_recebido,
         divergencia_recebimento = case
           when v_total_recebido <> v_item.quantidade
             then 'Pedido: ' || v_item.quantidade || '; recebido acumulado: ' || v_total_recebido
           else null
         end
   where id = p_item_id and pedido_id = p_pedido_id;
  if v_item.pedido_interno_item_id is not null then
    update pedidos_internos_itens
       set insumo_id = v_item.insumo_id,
           lote_id = v_lote_id,
           quantidade_recebida = v_total_recebido,
           divergencia_recebimento = case
             when v_total_recebido <> quantidade
               then 'Pedido: ' || quantidade || '; recebido acumulado: ' || v_total_recebido
             else null
           end,
           recebido_em = case when v_total_recebido >= quantidade then now() else null end,
           recebido_por = case when v_total_recebido >= quantidade then p_responsavel else null end
     where id = v_item.pedido_interno_item_id
     returning pedido_interno_id into v_pedido_interno_id;
    insert into pedidos_internos_item_recebimentos(
      pedido_interno_id, pedido_interno_item_id, pedido_compra_item_id, lote_id, insumo_id,
      quantidade, custo_unitario, codigo_lote, fornecedor, validade, responsavel, observacao
    ) values (
      v_pedido_interno_id, v_item.pedido_interno_item_id, p_item_id, v_lote_id, v_item.insumo_id,
      v_quantidade, v_item.custo_unitario_estimado, nullif(btrim(p_codigo), ''), v_item.fornecedor,
      p_validade, p_responsavel, 'Recebimento pela compra formal #' || p_pedido_id
    );
    select not exists (
      select 1 from pedidos_internos_itens
      where pedido_interno_id = v_pedido_interno_id
        and tipo = 'material' and recebido_em is null
    ) into v_tudo_recebido;
    update pedidos_internos
       set recebido_em = case when v_tudo_recebido then coalesce(recebido_em, now()) else null end,
           recebido_por = case when v_tudo_recebido then p_responsavel else null end
     where id = v_pedido_interno_id;
  end if;
  select not exists (
    select 1 from pedidos_compra_itens
    where pedido_id = p_pedido_id
      and coalesce(quantidade_recebida, case when lote_id is not null then quantidade else 0 end) < quantidade
  ) into v_compra_concluida;
  if v_compra_concluida then
    update pedidos_compra set status = 'recebido' where id = p_pedido_id;
  end if;
  insert into eventos_status(entidade, entidade_id, de_status, para_status, usuario, observacao)
  values (
    'pedido_compra', p_pedido_id, v_item.pedido_status,
    case when v_compra_concluida then 'recebido' else v_item.pedido_status end,
    p_responsavel,
    'Recebimento ' || case when v_compra_concluida then 'concluído' else 'parcial' end ||
      ': item #' || p_item_id || ', quantidade ' || v_quantidade ||
      case when v_item.quantidade_em = 'embalagem' then ' ' || public.rotulo_tipo_embalagem(v_item.tipo_embalagem) else '' end ||
      case when p_conteudo_embalagem is not null and p_conteudo_embalagem is distinct from v_item.conteudo_embalagem
        then ' de ' || to_char(p_conteudo_embalagem, 'FM999999990.######') || ' (conteúdo informado na chegada)'
        else '' end ||
      ', acumulado ' || v_total_recebido || ' de ' || v_item.quantidade || '.'
  );
  return v_lote_id;
end $function$;

notify pgrst, 'reload schema';

commit;
