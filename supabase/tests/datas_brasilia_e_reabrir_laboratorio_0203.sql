-- Executar apenas em banco descartável, como owner de migrations, com psql -v ON_ERROR_STOP=1.
-- 0203: estoque e compras no dia de Brasília, funções internas fechadas para
-- quem não entrou e reabertura da revisão dos custos de laboratório.
-- O teste escolhe um fuso de sessão em que o dia do banco é diferente do dia de
-- Brasília: assim o problema das 21h aparece a qualquer hora. Tudo é desfeito
-- no ROLLBACK final.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';

-- ---- A. Ninguém mais olha o relógio de Londres
do $$
declare
  v_sobra text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into v_sobra
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'kontrol_private') and p.prokind = 'f'
     and p.prosrc ~* '(\mcurrent_date\M|now\(\)::date|extract\(year from now\(\)\))';
  if v_sobra is not null then
    raise exception '0203: funções com a data do banco: %. Use kontrol_private.hoje_brasilia().', v_sobra;
  end if;
  select string_agg(c.oid::regclass::text, ', ') into v_sobra
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'kontrol_private') and c.relkind in ('v', 'm')
     and pg_get_viewdef(c.oid) ~* '(\mcurrent_date\M|now\(\)\)?::date)';
  if v_sobra is not null then
    raise exception '0203: visões com a data do banco: %', v_sobra;
  end if;
  select string_agg(d.adrelid::regclass::text, ', ') into v_sobra
    from pg_attrdef d join pg_class c on c.oid = d.adrelid join pg_namespace n on n.oid = c.relnamespace
   where n.nspname in ('public', 'kontrol_private') and pg_get_expr(d.adbin, d.adrelid) ~* '\mcurrent_date\M';
  if v_sobra is not null then
    raise exception '0203: datas padrão com a data do banco: %', v_sobra;
  end if;
  -- trocar a visão não pode tirar o security_invoker: sem ele, ela ignora a RLS
  select string_agg(c.oid::regclass::text, ', ') into v_sobra
    from pg_class c
   where c.oid in ('public.v_dashboard_executivo'::regclass, 'public.v_custo_estoque_vigente'::regclass,
                   'public.v_estoque_saldo'::regclass, 'public.v_estoque_disponivel_unidade'::regclass,
                   'public.v_previsao_suprimentos'::regclass, 'public.v_alertas_estoque'::regclass)
     and not coalesce(c.reloptions && array['security_invoker=true', 'security_invoker=on'], false);
  if v_sobra is not null then
    raise exception '0203: visões sem security_invoker: %', v_sobra;
  end if;
end $$;

-- ---- B. Sem entrar no app, só a aprovação do cliente pelo link
do $$
declare
  v_abertas text;
  v_fn text;
begin
  select string_agg(p.oid::regprocedure::text, ', ') into v_abertas
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.prosecdef
     and has_function_privilege('anon', p.oid, 'EXECUTE')
     and p.oid <> 'public.aprovar_orcamento_publico(text, text)'::regprocedure;
  if v_abertas is not null then
    raise exception '0203: funções abertas para quem não entrou: %', v_abertas;
  end if;
  if not has_function_privilege('anon', 'public.aprovar_orcamento_publico(text, text)', 'EXECUTE') then
    raise exception '0203: o cliente deixou de aprovar pelo link';
  end if;
  foreach v_fn in array array['public.current_papel()', 'public.papel_minimo(text)', 'public.fn_exige_papel(text)',
    'public.registrar_modalidade_pedido_interno(bigint, text, text, text, text, text)',
    'public.reabrir_revisao_custos_laboratorio(bigint, text)'] loop
    if not has_function_privilege('authenticated', v_fn, 'EXECUTE') then
      raise exception '0203: quem entrou perdeu %', v_fn;
    end if;
  end loop;
end $$;

-- ---- Preparo
create function pg_temp.como(p_rotulo text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', md5('kontrol-0203-' || p_rotulo)::uuid::text, true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', md5('kontrol-0203-' || p_rotulo)::uuid,
                      'email', 'ts-0203-' || p_rotulo || '@example.invalid', 'role', 'authenticated')::text, true);
end $$;

do $$
declare
  v_rotulo text;
begin
  foreach v_rotulo in array array['admin', 'coordenador', 'solicitante'] loop
    insert into auth.users(instance_id, id, aud, role, email, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', md5('kontrol-0203-' || v_rotulo)::uuid, 'authenticated',
            'authenticated', 'ts-0203-' || v_rotulo || '@example.invalid', now(), now());
    -- criar o usuário já disparou fn_novo_perfil: o gatilho continua funcionando sem a permissão pública
    if not exists (select 1 from public.perfis where id = md5('kontrol-0203-' || v_rotulo)::uuid) then
      raise exception '0203: usuário novo ficou sem perfil';
    end if;
    update public.perfis
       set papel = case v_rotulo when 'solicitante' then 'laboratorio' else v_rotulo end,
           suspenso = false, senha_provisoria = false, permissoes = '{}'::jsonb
     where id = md5('kontrol-0203-' || v_rotulo)::uuid;
  end loop;
end $$;

-- ---- C. O dia do banco já virou, o de Brasília não (ou o contrário)
do $$
begin
  perform set_config('timezone', 'Pacific/Kiritimati', true);
  if current_date = (now() at time zone 'America/Sao_Paulo')::date then
    perform set_config('timezone', 'Etc/GMT+12', true);
  end if;
  if current_date = (now() at time zone 'America/Sao_Paulo')::date then
    raise exception '0203: o teste não achou um fuso com o dia diferente do de Brasília';
  end if;
end $$;

do $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_insumo bigint;
  v_lote bigint;
  v_vencido bigint;
  v_ped bigint;
  v_demanda bigint;
  v_data date;
begin
  insert into public.insumos (especificacao, unidade, unidade_consumo, quantidade_embalagem, fator_conversao, custo_unitario)
  values ('TS-0203 Tampao', 'mL', 'mL', 100, 1, 5) returning id into v_insumo;
  -- vence hoje em Brasília: ainda serve hoje
  insert into public.lotes_estoque (insumo_id, codigo_lote, quantidade_inicial, quantidade_atual, status, validade,
    modelo_quantidade, unidade_fisica_snapshot, conteudo_embalagem_snapshot, unidade_consumo_snapshot, fator_conversao_snapshot)
  values (v_insumo, 'TS-0203-HOJE', 3, 3, 'aceito', v_hoje, 'EMBALAGEM_FECHADA', 'mL', 100, 'mL', 1)
  returning id, data_entrada into v_lote, v_data;
  if v_data <> v_hoje then
    raise exception '0203: a entrada do lote saiu com % e hoje é %', v_data, v_hoje;
  end if;
  insert into public.lotes_estoque (insumo_id, codigo_lote, quantidade_inicial, quantidade_atual, status, validade,
    modelo_quantidade, unidade_fisica_snapshot, conteudo_embalagem_snapshot, unidade_consumo_snapshot, fator_conversao_snapshot)
  values (v_insumo, 'TS-0203-ONTEM', 2, 2, 'aceito', v_hoje - 1, 'EMBALAGEM_FECHADA', 'mL', 100, 'mL', 1)
  returning id into v_vencido;

  if (select (disponivel, vencido) from public.v_estoque_saldo where insumo_id = v_insumo) is distinct from (3::numeric, 2::numeric) then
    raise exception '0203: saldo errado (%)', (select (disponivel, vencido) from public.v_estoque_saldo where insumo_id = v_insumo);
  end if;
  if exists (select 1 from public.v_alertas_estoque where lote_id = v_lote and tipo = 'vencido')
     or not exists (select 1 from public.v_alertas_estoque where lote_id = v_vencido and tipo = 'vencido') then
    raise exception '0203: o aviso de vencido não segue o dia de Brasília';
  end if;

  perform pg_temp.como('admin');
  perform public.abrir_embalagem(v_lote, 3, gen_random_uuid(), 'TS-0203');
  begin
    perform public.abrir_embalagem(v_vencido, 2, gen_random_uuid(), 'TS-0203');
    raise exception '0203: abriu embalagem vencida ontem';
  exception when others then
    if sqlerrm <> 'Lote vencido.' then raise; end if;
  end;
  perform public.registrar_entrada_manual_embalagens(v_insumo, 1, gen_random_uuid(), v_hoje, 500, 'TS-0203-ENTRA', null, 'ts');
  begin
    perform public.registrar_entrada_manual_embalagens(v_insumo, 1, gen_random_uuid(), v_hoje - 1, 500, 'TS-0203-NAO', null, 'ts');
    raise exception '0203: aceitou entrada vencida ontem';
  exception when others then
    if sqlerrm like '0203:%' or sqlerrm not like '%já passou%' then raise; end if;
  end;

  insert into public.pedidos_compra (status, solicitante) values ('solicitado', 'ts-0203')
  returning id, data_solicitacao into v_ped, v_data;
  if v_data <> v_hoje then
    raise exception '0203: a compra nasceu com a data %', v_data;
  end if;
  insert into public.pedidos_compra_itens (pedido_id, insumo_id, quantidade, custo_unitario_estimado) values (v_ped, v_insumo, 1, 500);
  perform public.transicionar_pedido_compra(v_ped, 'aprovado', 'ok', v_hoje + 10);
  if (select data_aprovacao from public.pedidos_compra where id = v_ped) is distinct from v_hoje then
    raise exception '0203: a compra foi aprovada em % e hoje é %', (select data_aprovacao from public.pedidos_compra where id = v_ped), v_hoje;
  end if;

  insert into public.demandas_propostas (titulo, cliente_nome, status) values ('TS-0203 data', 'Cliente TS-0203', 'nova')
  returning data_solicitacao into v_data;
  if v_data <> v_hoje then
    raise exception '0203: o orçamento nasceu com a data %', v_data;
  end if;
end $$;

-- ---- D. A reserva de equipamento conta o dia de Brasília, não o de Londres
do $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_plano bigint;
  v_equip bigint;
  v_unidade bigint;
begin
  insert into public.analises (codigo, nome) values ('TS0203', 'TS-0203 análise');
  insert into public.equipamentos (nome) values ('TS-0203 termociclador') returning id into v_equip;
  insert into public.equipamento_unidades (equipamento_id) values (v_equip) returning id into v_unidade;
  insert into public.equipamento_analise (codigo_analise, equipamento_id) values ('TS0203', v_equip);
  insert into public.planejamento (nome, data_inicio_prevista, data_fim_prevista)
  values ('TS-0203 plano', v_hoje + 5, v_hoje + 6) returning id into v_plano;
  insert into public.planejamento_itens (planejamento_id, codigo_analise, n_amostras) values (v_plano, 'TS0203', 1);
  perform pg_temp.como('admin');
  -- termina às 22h da véspera do fim: em Londres já é o último dia do plano
  begin
    perform public.reservar_equipamento_planejamento(v_unidade, v_plano,
      ((v_hoje + 5) + time '08:00') at time zone 'America/Sao_Paulo',
      ((v_hoje + 5) + time '22:00') at time zone 'America/Sao_Paulo', null, null);
    raise exception '0203: a reserva que acaba na véspera foi aceita';
  exception when others then
    if sqlerrm like '0203:%' or sqlerrm not like '%cobrir todo o periodo%' then raise; end if;
  end;
  -- começa às 22h do primeiro dia: em Londres já é o dia seguinte
  perform public.reservar_equipamento_planejamento(v_unidade, v_plano,
    ((v_hoje + 5) + time '22:00') at time zone 'America/Sao_Paulo',
    ((v_hoje + 6) + time '18:00') at time zone 'America/Sao_Paulo', null, null);
end $$;

-- ---- E. Reabrir a revisão dos custos de laboratório
-- Orçamento de antes das propostas: hoje o banco não deixa criar, então nasce com a trava desligada.
alter table public.orcamentos disable trigger trg_orcamentos_exigem_demanda;
with antigo as (insert into public.orcamentos (cliente_nome, tipo) values ('Cliente TS-0203 antigo', 'analises') returning id)
select set_config('ts0203.avulso', id::text, true) from antigo;
set constraints all immediate;
alter table public.orcamentos enable trigger trg_orcamentos_exigem_demanda;

create function pg_temp.laboratorio(p_rotulo text, p_status_versao text default null) returns bigint language plpgsql as $$
declare
  v_demanda bigint;
  v_orc bigint;
begin
  insert into public.demandas_propostas (titulo, cliente_nome, status)
  values ('TS-0203 ' || p_rotulo, 'Cliente TS-0203', 'orcada') returning id into v_demanda;
  insert into public.orcamentos (demanda_id, cliente_nome, tipo) values (v_demanda, 'Cliente TS-0203', 'analises') returning id into v_orc;
  insert into public.orcamento_itens (orcamento_id, codigo_analise, n_amostras, custo_unitario, preco_unitario)
  values (v_orc, 'TS0203', 10, 50, 50);
  perform pg_temp.como('coordenador');
  perform public.transicionar_orcamento(v_orc, 'enviado', 'revisão');
  update public.orcamentos set status_operacional = 'revisado' where id = v_orc;
  if p_status_versao is not null then
    insert into public.orcamento_final_versoes (demanda_id, versao, numero, status, validade_dias, valido_ate, total_final, snapshot)
    values (v_demanda, 1, 'TS-0203-' || p_rotulo || '-v1', p_status_versao, 30, kontrol_private.hoje_brasilia() + 30, 500, '{"total": 500}'::jsonb);
  end if;
  perform set_config('ts0203.demanda_' || p_rotulo, v_demanda::text, true);
  return v_orc;
end $$;

create function pg_temp.recusa(p_orc bigint, p_trecho text) returns void language plpgsql as $$
begin
  perform public.reabrir_revisao_custos_laboratorio(p_orc, 'teste');
  raise exception '0203: deveria recusar com "%"', p_trecho;
exception when others then
  if sqlerrm like '0203:%' or position(p_trecho in sqlerrm) = 0 then
    raise exception '0203: esperava "%" e veio "%"', p_trecho, sqlerrm;
  end if;
end $$;

do $$
declare
  v_orc bigint := pg_temp.laboratorio('emitida', 'enviado');
  v_aprovada bigint := pg_temp.laboratorio('aprovada', 'aprovado');
  v_cancelado bigint := pg_temp.laboratorio('cancelado');
  v_avulso bigint := current_setting('ts0203.avulso')::bigint;
  v_antes jsonb;
  r jsonb;
begin
  -- travado enquanto revisado
  begin
    update public.orcamento_itens set n_amostras = 20 where orcamento_id = v_orc;
    raise exception '0203: editou custo revisado';
  exception when others then
    if sqlerrm like '0203:%' or sqlerrm not like '%travadas%' then raise; end if;
  end;

  perform pg_temp.como('solicitante');
  begin
    perform public.reabrir_revisao_custos_laboratorio(v_orc, 'sem permissão');
    raise exception '0203: reabriu sem a permissão de emitir';
  exception when insufficient_privilege then null;
  end;

  perform pg_temp.como('coordenador');
  v_antes := (select to_jsonb(v) from public.orcamento_final_versoes v where v.numero = 'TS-0203-emitida-v1');
  r := public.reabrir_revisao_custos_laboratorio(v_orc, '  Cliente pediu mais amostras ');
  if r->>'status_origem' <> 'enviado' or r->>'status_operacional' <> 'preenchido' or (r->>'reformulacao')::boolean then
    raise exception '0203: retorno inesperado %', r;
  end if;
  if (select (status, status_operacional) from public.orcamentos where id = v_orc) is distinct from ('rascunho'::text, 'preenchido'::text) then
    raise exception '0203: o orçamento não voltou para edição';
  end if;
  update public.orcamento_itens set n_amostras = 20 where orcamento_id = v_orc;
  if v_antes is distinct from (select to_jsonb(v) from public.orcamento_final_versoes v where v.numero = 'TS-0203-emitida-v1') then
    raise exception '0203: a proposta emitida mudou';
  end if;
  if not exists (select 1 from public.eventos_status where entidade = 'orcamento' and entidade_id = v_orc
                   and de_status = 'enviado' and para_status = 'rascunho' and usuario = 'ts-0203-coordenador@example.invalid'
                   and observacao = 'Revisão dos custos de laboratório reaberta: Cliente pediu mais amostras') then
    raise exception '0203: a reabertura não ficou no histórico';
  end if;
  perform pg_temp.recusa(v_orc, 'já estão em edição');
  -- e pode ser revisado outra vez
  perform public.transicionar_orcamento(v_orc, 'enviado', 'nova revisão');

  perform pg_temp.recusa(v_aprovada, 'está aprovada');
  if (select status from public.orcamentos where id = v_aprovada) <> 'enviado' then
    raise exception '0203: a recusa mexeu no orçamento aprovado';
  end if;
  -- com a reformulação já aberta nos custos de projeto, o laboratório reabre junto
  insert into public.orcamento_projetos (demanda_id, titulo, reformulacao_de_versao_id)
  select demanda_id, 'TS-0203 projeto', id from public.orcamento_final_versoes where numero = 'TS-0203-aprovada-v1';
  r := public.reabrir_revisao_custos_laboratorio(v_aprovada);
  if not (r->>'reformulacao')::boolean or r->>'versao_aprovada' <> 'TS-0203-aprovada-v1' then
    raise exception '0203: a reformulação não foi reconhecida: %', r;
  end if;

  perform public.transicionar_orcamento(v_cancelado, 'cancelado', 'x');
  perform pg_temp.recusa(v_cancelado, 'cancelado não volta');

  -- orçamento antigo, sem proposta ligada, mesmo aprovado
  perform public.transicionar_orcamento(v_avulso, 'enviado', 'x');
  perform public.transicionar_orcamento(v_avulso, 'aprovado', 'x');
  perform pg_temp.recusa(v_avulso, 'não tem proposta ligada');
  perform pg_temp.recusa(-1, 'não encontrado');
end $$;

rollback;
