-- 0201: Apagar o histórico de compras, tudo ou um período (pedido do Antonio, 29/12/2026).
--
-- "Eu quero [...] um botão, um ícone para a gente apagar o histórico de
-- compras. E aí esse apagar pode ser tudo, pode ser um período." O histórico
-- cresceu com muitos testes. Quando a compra já entrou no estoque, sai só o
-- registro da compra e o material fica ("está certo assim", 29/12/2026).
--
-- * Só o Administrador vê, apaga e baixa a cópia.
-- * O que sai junto é o processo inteiro: o pedido, a compra ligada e a compra
--   que nasceu de uma pendência dela, com itens, orçamentos, aprovações,
--   documentos, mensagens, chegadas e avisos.
-- * Lotes, saldo, movimentações e custos do estoque não mudam. O lote só deixa
--   de apontar para a compra de onde veio.
-- * O que está em andamento é recusado, a não ser que a tela peça com todas as
--   letras (p_incluir_andamento).
-- * Antes de apagar, tudo é copiado para compras_limpezas, na mesma transação:
--   sem cópia, nada sai. Os arquivos dos documentos continuam no Storage, e a
--   cópia guarda o caminho deles. A auditoria também guarda cada linha apagada.
-- * Quem pediu não recebe aviso (seria um e-mail por pedido apagado).
--
-- Só cria objetos novos; nenhum dado existente muda ao aplicar.
-- Rollback:
--   drop function public.apagar_historico_compras(bigint[], bigint[], boolean, date, date, text),
--     public.previa_historico_compras(), kontrol_private.processos_de_compra(),
--     kontrol_private.exigir_admin_historico_compras();
--   drop table public.compras_limpezas;  -- leva embora as cópias: exporte antes

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
begin
  if to_regprocedure('public.current_papel()') is null
     or to_regprocedure('public.excluir_pedido_interno(bigint,text)') is null
     or to_regclass('public.pedidos_internos_cotacoes') is null
     or to_regclass('public.previsao_equipamentos') is null then
    raise exception '0201: requer as migrations 0171, 0174 e 0186';
  end if;
end $$;

-- ---- 1. Registro das limpezas, com a cópia do que saiu ---------------------------------
create table public.compras_limpezas (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  usuario_id uuid,
  usuario text,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  -- nulos: o histórico inteiro
  periodo_de date,
  periodo_ate date,
  incluiu_andamento boolean not null default false,
  -- contagens e a lista dos lotes que ficaram no estoque
  resumo jsonb not null,
  -- as linhas apagadas, tabela por tabela, e os nomes de projeto, fornecedor e insumo
  copia jsonb not null
);

comment on table public.compras_limpezas is
  'Uma linha por limpeza do histórico de compras, com a cópia do que foi apagado. Gravada só por apagar_historico_compras(). 0201.';

alter table public.compras_limpezas enable row level security;
revoke all on public.compras_limpezas from public, anon, authenticated, service_role;
grant select on public.compras_limpezas to authenticated;
create policy compras_limpezas_admin_le on public.compras_limpezas
  for select to authenticated using ((select public.current_papel()) = 'admin');

-- ---- 2. Quem pode ----------------------------------------------------------------------
create function kontrol_private.exigir_admin_historico_compras()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or public.current_papel() is distinct from 'admin' then
    raise exception 'Só o administrador apaga o histórico de compras.' using errcode = '42501';
  end if;
end $function$;

-- ---- 3. Processo de compra: pedido, compra ligada e compras de pendência ----------------
-- Cada linha é um pedido ou uma compra; a mesma chave marca o que só pode sair junto.
create function kontrol_private.processos_de_compra()
returns table (chave text, tipo text, registro_id bigint)
language sql
stable
security definer
set search_path = ''
as $function$
  with recursive nos as (
    select 'pedido'::text as tipo, pi.id from public.pedidos_internos pi
    union all
    select 'compra', pc.id from public.pedidos_compra pc
  ), ligacoes as (
    select 'pedido'::text as tipo_a, pi.id as id_a, 'compra'::text as tipo_b, pi.pedido_compra_id as id_b
      from public.pedidos_internos pi where pi.pedido_compra_id is not null
    union
    select 'compra', pc.id, 'compra', pc.compra_origem_id
      from public.pedidos_compra pc where pc.compra_origem_id is not null
    union
    select 'compra', ci.pedido_id, 'compra', ci.compra_pendencia_id
      from public.pedidos_compra_itens ci where ci.compra_pendencia_id is not null
    union
    select 'compra', ci.pedido_id, 'pedido', ii.pedido_interno_id
      from public.pedidos_compra_itens ci
      join public.pedidos_internos_itens ii on ii.id = ci.pedido_interno_item_id
    union
    select 'compra', ci.pedido_id, 'pedido', r.pedido_interno_id
      from public.pedidos_internos_item_recebimentos r
      join public.pedidos_compra_itens ci on ci.id = r.pedido_compra_item_id
  ), arestas as (
    select tipo_a, id_a, tipo_b, id_b from ligacoes
    union
    select tipo_b, id_b, tipo_a, id_a from ligacoes
  ), alcance as (
    select n.tipo, n.id, n.tipo as raiz_tipo, n.id as raiz_id from nos n
    union
    select a.tipo_b, a.id_b, c.raiz_tipo, c.raiz_id
      from alcance c join arestas a on a.tipo_a = c.tipo and a.id_a = c.id
  )
  -- a chave é o pedido mais antigo do processo; sem pedido, a compra mais antiga
  select coalesce('pedido-' || min(c.raiz_id) filter (where c.raiz_tipo = 'pedido'),
                  'compra-' || min(c.raiz_id)),
         c.tipo, c.id
    from alcance c
   group by c.tipo, c.id
$function$;

-- ---- 4. Prévia: o que existe para apagar ------------------------------------------------
create function public.previa_historico_compras()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  perform kontrol_private.exigir_admin_historico_compras();
  return (
    with processos as materialized (
      select * from kontrol_private.processos_de_compra()
    ), pedidos as (
      select p.chave,
             min((pi.criado_em at time zone 'America/Sao_Paulo')::date) as data,
             bool_and(pi.status in ('compra_concluida', 'cancelado')) as encerrado,
             jsonb_agg(jsonb_build_object('id', pi.id, 'titulo', pi.titulo, 'status', pi.status) order by pi.id) as lista,
             (array_agg(pi.solicitante order by pi.id))[1] as solicitante,
             (array_agg(pj.nome order by pi.id))[1] as projeto,
             sum((select count(*) from public.pedidos_internos_anexos a where a.pedido_interno_id = pi.id)) as documentos
        from processos p
        join public.pedidos_internos pi on p.tipo = 'pedido' and pi.id = p.registro_id
        left join public.projetos pj on pj.id = pi.projeto_id
       group by p.chave
    ), compras as (
      select p.chave,
             min(pc.data_solicitacao) as data,
             bool_and(pc.status in ('recebido', 'cancelado')) as encerrado,
             jsonb_agg(jsonb_build_object('id', pc.id, 'status', pc.status, 'fornecedor', f.nome) order by pc.id) as lista,
             (array_agg(pc.solicitante order by pc.id))[1] as solicitante,
             (array_agg(coalesce(pj.nome, pc.projeto) order by pc.id))[1] as projeto
        from processos p
        join public.pedidos_compra pc on p.tipo = 'compra' and pc.id = p.registro_id
        left join public.fornecedores f on f.id = pc.fornecedor_id
        left join public.projetos pj on pj.id = pc.projeto_id
       group by p.chave
    ), chegadas as (
      select x.chave, count(distinct x.lote_id) as lotes
        from (
          select p.chave, r.lote_id
            from processos p
            join public.pedidos_internos_item_recebimentos r on p.tipo = 'pedido' and r.pedido_interno_id = p.registro_id
           where r.estornado_em is null
          union all
          select p.chave, r.lote_id
            from processos p
            join public.pedidos_compra_item_recebimentos r on p.tipo = 'compra' and r.pedido_compra_id = p.registro_id
           where r.estornado_em is null
        ) x
       group by x.chave
    )
    select coalesce(jsonb_agg(jsonb_build_object(
             'chave', k.chave,
             'data', coalesce(pe.data, co.data),
             'encerrado', coalesce(pe.encerrado, true) and coalesce(co.encerrado, true),
             'pedidos', coalesce(pe.lista, '[]'::jsonb),
             'compras', coalesce(co.lista, '[]'::jsonb),
             'solicitante', coalesce(pe.solicitante, co.solicitante),
             'projeto', coalesce(pe.projeto, co.projeto),
             'documentos', coalesce(pe.documentos, 0),
             'lotes', coalesce(ch.lotes, 0)
           ) order by coalesce(pe.data, co.data) desc, k.chave), '[]'::jsonb)
      from (select distinct chave from processos) k
      left join pedidos pe on pe.chave = k.chave
      left join compras co on co.chave = k.chave
      left join chegadas ch on ch.chave = k.chave
  );
end $function$;

comment on function public.previa_historico_compras() is
  '0201: os processos de compra (pedido, compra ligada e compras de pendência) que podem ser apagados. Só Administrador; não muda nada.';

-- ---- 5. Apagar: copia e tira do Kontrol exatamente o que a tela mostrou -----------------
create function public.apagar_historico_compras(
  p_pedidos bigint[],
  p_compras bigint[],
  p_incluir_andamento boolean default false,
  p_de date default null,
  p_ate date default null,
  p_motivo text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_pedidos bigint[] := array(select distinct x from unnest(coalesce(p_pedidos, '{}')) x where x is not null order by x);
  v_compras bigint[] := array(select distinct x from unnest(coalesce(p_compras, '{}')) x where x is not null order by x);
  v_email text;
  v_motivo text := left(nullif(btrim(coalesce(p_motivo, '')), ''), 300);
  v_n bigint;
  v_andamento bigint;
  v_lotes bigint[];
  v_copia jsonb;
  v_resumo jsonb;
  v_id bigint;
begin
  perform kontrol_private.exigir_admin_historico_compras();
  begin
    v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  exception when others then
    v_email := null;
  end;
  if cardinality(v_pedidos) + cardinality(v_compras) = 0 then
    raise exception 'Nada escolhido para apagar.' using errcode = '22023';
  end if;

  -- trava as linhas: nada muda entre a conferência e a exclusão
  perform 1 from public.pedidos_internos pi where pi.id = any(v_pedidos) order by pi.id for update;
  get diagnostics v_n = row_count;
  if v_n <> cardinality(v_pedidos) then
    raise exception 'Algum pedido da lista já foi apagado. Atualize a página e confira de novo.' using errcode = '22023';
  end if;
  perform 1 from public.pedidos_compra pc where pc.id = any(v_compras) order by pc.id for update;
  get diagnostics v_n = row_count;
  if v_n <> cardinality(v_compras) then
    raise exception 'Alguma compra da lista já foi apagada. Atualize a página e confira de novo.' using errcode = '22023';
  end if;

  -- processo inteiro ou nada: o que está ligado e não veio na lista mudou depois da prévia
  if exists (
    select 1
      from kontrol_private.processos_de_compra() d
     where d.chave in (
             select e.chave from kontrol_private.processos_de_compra() e
              where (e.tipo = 'pedido' and e.registro_id = any(v_pedidos))
                 or (e.tipo = 'compra' and e.registro_id = any(v_compras)))
       and not ((d.tipo = 'pedido' and d.registro_id = any(v_pedidos))
             or (d.tipo = 'compra' and d.registro_id = any(v_compras)))
  ) then
    raise exception 'Os pedidos ou as compras mudaram desde que a lista foi aberta. Atualize a página e confira de novo.'
      using errcode = '22023';
  end if;

  select (select count(*) from public.pedidos_internos pi
           where pi.id = any(v_pedidos) and pi.status not in ('compra_concluida', 'cancelado'))
       + (select count(*) from public.pedidos_compra pc
           where pc.id = any(v_compras) and pc.status not in ('recebido', 'cancelado'))
    into v_andamento;
  if v_andamento > 0 and not coalesce(p_incluir_andamento, false) then
    raise exception 'Há pedido ou compra em andamento na lista. Para apagar também esses, marque "Incluir o que está em andamento".'
      using errcode = '22023';
  end if;

  -- os lotes que entraram por essas compras: ficam no estoque como estão
  v_lotes := array(
    select r.lote_id from public.pedidos_compra_item_recebimentos r
     where r.pedido_compra_id = any(v_compras) and r.estornado_em is null
    union
    select r.lote_id from public.pedidos_internos_item_recebimentos r
     where r.pedido_interno_id = any(v_pedidos) and r.estornado_em is null
    order by 1);

  -- ---- cópia ----
  v_copia := jsonb_build_object(
    'pedidos_internos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_internos t where t.id = any(v_pedidos)),
    'pedidos_internos_itens', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_internos_itens t where t.pedido_interno_id = any(v_pedidos)),
    'pedidos_internos_aprovacoes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_internos_aprovacoes t where t.pedido_interno_id = any(v_pedidos)),
    'pedidos_internos_anexos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_internos_anexos t where t.pedido_interno_id = any(v_pedidos)),
    'pedidos_internos_comunicacoes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_internos_comunicacoes t where t.pedido_interno_id = any(v_pedidos)),
    'pedidos_internos_cotacoes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_internos_cotacoes t where t.pedido_interno_id = any(v_pedidos)),
    'pedidos_internos_item_recebimentos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_internos_item_recebimentos t where t.pedido_interno_id = any(v_pedidos)),
    'pedidos_compra', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_compra t where t.id = any(v_compras)),
    'pedidos_compra_itens', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_compra_itens t where t.pedido_id = any(v_compras)),
    'pedidos_compra_item_recebimentos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.pedidos_compra_item_recebimentos t where t.pedido_compra_id = any(v_compras)),
    'eventos_status', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.eventos_status t
                        where (t.entidade = 'pedido_interno' and t.entidade_id = any(v_pedidos))
                           or (t.entidade = 'pedido_compra' and t.entidade_id = any(v_compras))),
    'previsao_equipamentos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.previsao_equipamentos t where t.pedido_interno_id = any(v_pedidos))
  );
  -- os nomes ficam na cópia: o cadastro pode mudar ou sair depois
  v_copia := v_copia || jsonb_build_object('nomes', jsonb_build_object(
    'projetos', (select coalesce(jsonb_object_agg(t.id, t.nome), '{}') from public.projetos t
                  where t.id in (select pi.projeto_id from public.pedidos_internos pi where pi.id = any(v_pedidos)
                                 union select pc.projeto_id from public.pedidos_compra pc where pc.id = any(v_compras))),
    'fornecedores', (select coalesce(jsonb_object_agg(t.id, t.nome), '{}') from public.fornecedores t
                      where t.id in (select pc.fornecedor_id from public.pedidos_compra pc where pc.id = any(v_compras))),
    'insumos', (select coalesce(jsonb_object_agg(t.id, t.especificacao), '{}') from public.insumos t
                 where t.id in (select ci.insumo_id from public.pedidos_compra_itens ci where ci.pedido_id = any(v_compras)))
  ));
  v_resumo := jsonb_build_object(
    'pedidos', cardinality(v_pedidos),
    'compras', cardinality(v_compras),
    'em_andamento', v_andamento,
    'documentos', jsonb_array_length(v_copia -> 'pedidos_internos_anexos'),
    'lotes', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'codigo', l.codigo_lote, 'insumo', i.especificacao)
                                        order by i.especificacao, l.id), '[]')
                from public.lotes_estoque l join public.insumos i on i.id = l.insumo_id
               where l.id = any(v_lotes)));

  insert into public.compras_limpezas (usuario_id, usuario, motivo, periodo_de, periodo_ate, incluiu_andamento, resumo, copia)
  values (auth.uid(), v_email, v_motivo, p_de, p_ate, v_andamento > 0, v_resumo, v_copia)
  returning id into v_id;

  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  select 'pedido_interno', pi.id, pi.status, 'excluido', v_email,
         format('Apagado com o histórico de compras (limpeza nº %s): %s.%s', v_id, coalesce(pi.titulo, 'sem título'),
                coalesce(' Motivo: ' || v_motivo, ''))
    from public.pedidos_internos pi where pi.id = any(v_pedidos)
  union all
  select 'pedido_compra', pc.id, pc.status, 'excluido', v_email,
         format('Apagada com o histórico de compras (limpeza nº %s).%s', v_id, coalesce(' Motivo: ' || v_motivo, ''))
    from public.pedidos_compra pc where pc.id = any(v_compras);

  -- equipamento previsto: o que só estava pedido volta a "previsto" (como em
  -- excluir_pedido_interno); o que já foi comprado continua comprado
  update public.previsao_equipamentos
     set situacao = 'previsto'
   where pedido_interno_id = any(v_pedidos) and situacao = 'pedido';

  -- ---- apagar ----
  -- chegadas primeiro: elas seguram o pedido, a compra e o lote (o lote fica)
  delete from public.pedidos_compra_item_recebimentos where pedido_compra_id = any(v_compras);
  delete from public.pedidos_internos_item_recebimentos where pedido_interno_id = any(v_pedidos);
  -- proteger_item_compra recusa apagar item com chegada: limpa os campos, como em excluir_insumo_em_cascata
  update public.pedidos_compra_itens
     set lote_id = null, quantidade_recebida = null, compra_pendencia_id = null
   where pedido_id = any(v_compras)
     and (lote_id is not null or quantidade_recebida is not null or compra_pendencia_id is not null);
  update public.pedidos_compra set compra_origem_id = null
   where id = any(v_compras) and compra_origem_id is not null;
  -- itens, orçamentos, aprovações, documentos e mensagens saem em cascata
  delete from public.pedidos_internos where id = any(v_pedidos);
  delete from public.pedidos_compra where id = any(v_compras);

  -- avisos e etiquetas que levariam a uma página que não existe mais
  delete from public.notificacoes
   where (entidade_tipo = 'pedido_interno' and entidade_id = any(v_pedidos))
      or (entidade_tipo = 'pedido_compra' and entidade_id = any(v_compras));
  delete from public.identificadores
   where (entidade_tipo = 'pedido_interno' and entidade_id = any(v_pedidos))
      or (entidade_tipo = 'pedido_compra' and entidade_id = any(v_compras));

  return v_resumo || jsonb_build_object('limpeza_id', v_id);
end $function$;

comment on function public.apagar_historico_compras(bigint[], bigint[], boolean, date, date, text) is
  '0201: copia para compras_limpezas e apaga os pedidos e as compras informados (processos inteiros). Lotes, saldo e custos do estoque ficam. Só Administrador.';

revoke all on function kontrol_private.exigir_admin_historico_compras() from public, anon, authenticated;
revoke all on function kontrol_private.processos_de_compra() from public, anon, authenticated;
revoke all on function public.previa_historico_compras() from public, anon;
revoke all on function public.apagar_historico_compras(bigint[], bigint[], boolean, date, date, text) from public, anon;
grant execute on function public.previa_historico_compras() to authenticated;
grant execute on function public.apagar_historico_compras(bigint[], bigint[], boolean, date, date, text) to authenticated;

notify pgrst, 'reload schema';

commit;
