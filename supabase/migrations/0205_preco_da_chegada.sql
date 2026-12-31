-- 0205: A chegada da compra atualiza o preço do cadastro do insumo.
--
-- Pedido do Antonio (31/12/2026): quando a compra chega, o preço dela passa a ser o
-- do cadastro, que é o usado nos orçamentos.
--
-- Até aqui a chegada usava o preço estimado do pedido, que vem do próprio cadastro, e
-- não pedia o da nota. Agora:
--   * receber_item_com_preco e registrar_recebimento_por_leitura_com_preco fazem a
--     mesma chegada de sempre (chamam as funções que já existem, sem mudar nenhuma) e
--     recebem o preço da nota, na medida em que o item foi comprado;
--   * o preço vale para o lote, para o livro da chegada, para a movimentação e para o
--     cadastro: custo por unidade, custo da embalagem do cadastro e data de aquisição.
--     Embalagem com conteúdo diferente entra pelo preço por unidade;
--   * sem preço informado, ou sem o conteúdo da embalagem, o cadastro não muda;
--   * o livro da chegada guarda o preço do cadastro antes e depois. Desfazer a chegada
--     devolve o de antes, se ninguém o mudou depois dela;
--   * a compra continua com o preço aprovado, e orçamento já feito não muda sozinho.
--
-- Rollback (os preços já atualizados ficam; o livro mostra o de antes):
--   drop trigger trg_devolver_preco_do_cadastro on public.pedidos_compra_item_recebimentos;
--   drop function public.receber_item_com_preco(bigint, bigint, uuid, numeric, date, text, text, numeric, bigint, numeric);
--   drop function public.registrar_recebimento_por_leitura_com_preco(bigint, bigint, bigint, integer, date, bigint, text, uuid, numeric);
--   drop function kontrol_private.aplicar_preco_da_chegada(bigint, numeric), kontrol_private.devolver_preco_do_cadastro(),
--     kontrol_private.mesmo_preco_do_cadastro(jsonb, jsonb);
--   alter table public.pedidos_compra_item_recebimentos
--     drop column preco_cadastro_anterior, drop column preco_cadastro_novo;  -- exporte antes

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
begin
  if to_regprocedure('public.receber_item_pedido_compra(bigint,bigint,uuid,numeric,date,text,text,numeric,bigint)') is null
     or to_regprocedure('public.registrar_recebimento_por_leitura(bigint,bigint,bigint,integer,date,bigint,text,uuid)') is null
     or to_regclass('public.proposta_signatarios') is null then
    raise exception '0205: requer as migrations 0127, 0143 e 0204';
  end if;
end $$;

-- ---- 1. O livro da chegada guarda o preço do cadastro antes e depois --------------------
alter table public.pedidos_compra_item_recebimentos
  add column if not exists preco_cadastro_anterior jsonb,
  add column if not exists preco_cadastro_novo jsonb;
comment on column public.pedidos_compra_item_recebimentos.preco_cadastro_anterior is
  'Preço do cadastro do insumo antes desta chegada (custo_unitario, custo_total_embalagem, data_aquisicao). Vazio: a chegada não mexeu no cadastro. 0205.';
comment on column public.pedidos_compra_item_recebimentos.preco_cadastro_novo is
  'Preço que esta chegada gravou no cadastro do insumo. 0205.';

-- ---- 2. Preço da nota no lote, no livro e no cadastro -----------------------------------
create or replace function kontrol_private.aplicar_preco_da_chegada(p_lote_id bigint, p_preco numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rec public.pedidos_compra_item_recebimentos%rowtype;
  v_lote public.lotes_estoque%rowtype;
  v_insumo public.insumos%rowtype;
  v_em text;
  v_conteudo numeric;
  v_custo_lote numeric;
  v_unitario numeric;
  v_anterior jsonb;
  v_novo jsonb;
begin
  select * into v_rec from public.pedidos_compra_item_recebimentos where lote_id = p_lote_id for update;
  if not found then
    raise exception 'Chegada não encontrada para gravar o preço.' using errcode = 'P0002';
  end if;

  -- a mesma chegada enviada de novo: o cadastro não é mexido outra vez
  if v_rec.preco_cadastro_novo is not null then
    if v_rec.custo_unitario is distinct from p_preco then
      raise exception 'operacao_id ja utilizado com payload diferente.' using errcode = '23505';
    end if;
    return jsonb_build_object('cadastro_atualizado', true,
      'anterior', v_rec.preco_cadastro_anterior, 'novo', v_rec.preco_cadastro_novo);
  end if;

  select * into v_lote from public.lotes_estoque where id = p_lote_id for update;
  select * into v_insumo from public.insumos where id = v_rec.insumo_id for update;
  select i.quantidade_em into v_em from public.pedidos_compra_itens i where i.id = v_rec.pedido_compra_item_id;

  -- O lote de embalagens fechadas guarda o custo por embalagem; o de volume, por unidade.
  v_conteudo := coalesce(nullif(v_lote.conteudo_embalagem_snapshot, 0), nullif(v_rec.conteudo_embalagem, 0),
                         nullif(v_insumo.quantidade_embalagem, 0));
  v_unitario := case when v_em = 'embalagem' then trim_scale(p_preco / v_conteudo) else p_preco end;
  v_custo_lote := case
    when v_lote.modelo_quantidade = 'EMBALAGEM_FECHADA' and v_em <> 'embalagem' then p_preco * v_conteudo
    when v_lote.modelo_quantidade = 'EMBALAGEM_FECHADA' then p_preco
    else coalesce(v_unitario, p_preco)
  end;

  update public.lotes_estoque set custo_unitario = v_custo_lote where id = p_lote_id;
  update public.estoque_movimentacoes set custo_unitario = v_custo_lote
   where lote_id = p_lote_id and tipo = 'entrada' and motivo = 'compra/recebimento';
  update public.pedidos_internos_item_recebimentos set custo_unitario = p_preco where lote_id = p_lote_id;

  if v_unitario is null then
    update public.pedidos_compra_item_recebimentos set custo_unitario = p_preco where id = v_rec.id;
    return jsonb_build_object('cadastro_atualizado', false, 'motivo', 'sem_conteudo');
  end if;

  v_anterior := jsonb_build_object('custo_unitario', v_insumo.custo_unitario,
    'custo_total_embalagem', v_insumo.custo_total_embalagem, 'data_aquisicao', v_insumo.data_aquisicao);
  update public.insumos
     set custo_unitario = v_unitario,
         custo_total_embalagem = case when quantidade_embalagem > 0
           then trim_scale(round(v_unitario * quantidade_embalagem, 6)) else custo_total_embalagem end,
         data_aquisicao = kontrol_private.hoje_brasilia()
   where id = v_insumo.id
  returning jsonb_build_object('custo_unitario', custo_unitario,
    'custo_total_embalagem', custo_total_embalagem, 'data_aquisicao', data_aquisicao) into v_novo;
  update public.pedidos_compra_item_recebimentos
     set custo_unitario = p_preco, preco_cadastro_anterior = v_anterior, preco_cadastro_novo = v_novo
   where id = v_rec.id;

  return jsonb_build_object('cadastro_atualizado', true, 'anterior', v_anterior, 'novo', v_novo);
end $$;
revoke all on function kontrol_private.aplicar_preco_da_chegada(bigint, numeric) from public, anon, authenticated, service_role;

-- ---- 3. Desfazer a chegada devolve o preço de antes -------------------------------------
-- Salvar o cadastro sem mudar nada refaz a divisão e troca só a última casa: não conta como mudança.
create or replace function kontrol_private.mesmo_preco_do_cadastro(p_a jsonb, p_b jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select round((p_a->>'custo_unitario')::numeric, 6) is not distinct from round((p_b->>'custo_unitario')::numeric, 6)
     and round((p_a->>'custo_total_embalagem')::numeric, 6) is not distinct from round((p_b->>'custo_total_embalagem')::numeric, 6)
$$;
revoke all on function kontrol_private.mesmo_preco_do_cadastro(jsonb, jsonb) from public, anon, authenticated, service_role;

create or replace function kontrol_private.devolver_preco_do_cadastro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seguinte public.pedidos_compra_item_recebimentos%rowtype;
begin
  -- Já houve outra chegada com preço: o cadastro segue com o dela. O "antes" dela passa
  -- a ser o desta, para o preço desfeito não voltar se ela também for desfeita.
  select * into v_seguinte
    from public.pedidos_compra_item_recebimentos r
   where r.insumo_id = new.insumo_id and r.id > new.id
     and r.estornado_em is null and r.preco_cadastro_novo is not null
   order by r.id
   limit 1;
  if found then
    update public.pedidos_compra_item_recebimentos r
       set preco_cadastro_anterior = new.preco_cadastro_anterior
     where r.id = v_seguinte.id
       and kontrol_private.mesmo_preco_do_cadastro(r.preco_cadastro_anterior, new.preco_cadastro_novo);
    return null;
  end if;

  -- só devolve se o cadastro ainda estiver com o preço que esta chegada gravou
  update public.insumos i
     set custo_unitario = (new.preco_cadastro_anterior->>'custo_unitario')::numeric,
         custo_total_embalagem = (new.preco_cadastro_anterior->>'custo_total_embalagem')::numeric,
         data_aquisicao = (new.preco_cadastro_anterior->>'data_aquisicao')::date
   where i.id = new.insumo_id
     and kontrol_private.mesmo_preco_do_cadastro(
       jsonb_build_object('custo_unitario', i.custo_unitario, 'custo_total_embalagem', i.custo_total_embalagem),
       new.preco_cadastro_novo);
  return null;
end $$;
revoke all on function kontrol_private.devolver_preco_do_cadastro() from public, anon, authenticated, service_role;

drop trigger if exists trg_devolver_preco_do_cadastro on public.pedidos_compra_item_recebimentos;
create trigger trg_devolver_preco_do_cadastro
  after update of estornado_em on public.pedidos_compra_item_recebimentos
  for each row
  when (old.estornado_em is null and new.estornado_em is not null and new.preco_cadastro_novo is not null)
  execute function kontrol_private.devolver_preco_do_cadastro();

-- ---- 4. A chegada de sempre, com o preço da nota ----------------------------------------
create or replace function public.receber_item_com_preco(
  p_pedido_id bigint,
  p_item_id bigint,
  p_operacao_id uuid,
  p_quantidade numeric default null,
  p_validade date default null,
  p_codigo text default null,
  p_responsavel text default null,
  p_conteudo_embalagem numeric default null,
  p_local_id bigint default null,
  p_preco numeric default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lote_id bigint;
begin
  perform kontrol_private.exigir_permissao('compras.receber');
  if p_preco <= 0 then
    raise exception 'O preço deve ser maior que zero. Se não souber, deixe em branco.' using errcode = '22023';
  end if;
  v_lote_id := public.receber_item_pedido_compra(
    p_pedido_id, p_item_id, p_operacao_id, p_quantidade, p_validade, p_codigo, p_responsavel,
    p_conteudo_embalagem, p_local_id
  );
  return jsonb_build_object('lote_id', v_lote_id) || case
    when p_preco is null then jsonb_build_object('cadastro_atualizado', false, 'motivo', 'sem_preco')
    else kontrol_private.aplicar_preco_da_chegada(v_lote_id, p_preco)
  end;
end $$;
revoke all on function public.receber_item_com_preco(bigint, bigint, uuid, numeric, date, text, text, numeric, bigint, numeric)
  from public, anon;
grant execute on function public.receber_item_com_preco(bigint, bigint, uuid, numeric, date, text, text, numeric, bigint, numeric)
  to authenticated, service_role;

create or replace function public.registrar_recebimento_por_leitura_com_preco(
  p_insumo_id bigint,
  p_pedido_id bigint,
  p_item_id bigint,
  p_quantidade_embalagens integer,
  p_validade date,
  p_local_id bigint,
  p_codigo text,
  p_operacao_id uuid,
  p_preco numeric default null
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_leitura jsonb;
begin
  perform kontrol_private.exigir_permissao('compras.receber');
  if p_preco <= 0 then
    raise exception 'O preço deve ser maior que zero. Se não souber, deixe em branco.' using errcode = '22023';
  end if;
  v_leitura := public.registrar_recebimento_por_leitura(
    p_insumo_id, p_pedido_id, p_item_id, p_quantidade_embalagens, p_validade, p_local_id, p_codigo, p_operacao_id
  );
  return v_leitura || jsonb_build_object('preco', case
    when p_preco is null then jsonb_build_object('cadastro_atualizado', false, 'motivo', 'sem_preco')
    else kontrol_private.aplicar_preco_da_chegada((v_leitura->>'lote_id')::bigint, p_preco)
  end);
end $$;
revoke all on function public.registrar_recebimento_por_leitura_com_preco(bigint, bigint, bigint, integer, date, bigint, text, uuid, numeric)
  from public, anon;
grant execute on function public.registrar_recebimento_por_leitura_com_preco(bigint, bigint, bigint, integer, date, bigint, text, uuid, numeric)
  to authenticated, service_role;

commit;
