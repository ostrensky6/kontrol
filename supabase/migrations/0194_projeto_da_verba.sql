-- 0194 — Projeto da verba, escolhido pelo financeiro na aprovação do pedido.
--
-- Relatório de Ajustes do App Kontrol (homologação de 14/12/2026, preparado
-- pela Rafaela), item "Projeto da verba", confirmado por Antonio em 15/12/2026:
-- no quadro do financeiro ("Escolher a fonte de pagamento e aprovar") entra o
-- campo "Projeto da verba". Quem pede indica um projeto, mas quem sabe de qual
-- projeto sai o dinheiro é o financeiro. A aprovação seguinte ("Coordenador do
-- projeto") passa a ser do coordenador do projeto que o financeiro escolheu, e
-- o termo de referência e o custo do projeto seguem o mesmo projeto.
--
-- O que muda:
--   1. pedidos_internos ganha três colunas:
--        projeto_solicitado_id       o projeto que quem pediu indicou, guardado
--                                    só quando o financeiro escolheu outro;
--        projeto_verba_definido_em   quando o financeiro definiu o projeto;
--        projeto_verba_definido_por  quem definiu.
--      O projeto do pedido (projeto_id) continua sendo um só: depois da
--      aprovação do financeiro, é o projeto da verba. Assim tudo o que já lê
--      projeto_id (aprovadores, avisos, termo, compra formal, custo) segue o
--      projeto certo sem outra mudança.
--   2. public.decidir_aprovacao_pedido: na vez do financeiro, lê
--      p_dados->>'projeto_verba_id'. Sem a chave, vale o projeto do pedido
--      (nada muda para quem chama do jeito antigo). Com a chave, confere o
--      projeto (existe, não está concluído nem cancelado, tem coordenador
--      ativo) e troca o projeto no mesmo UPDATE do status, para o aviso da
--      etapa já ir para o coordenador certo. O nome do coordenador guardado
--      no pedido (coordenador_projeto_nome/email, usado no cabeçalho, na
--      lista e no termo) acompanha. O resto da função é o da 0190.
--   3. Gatilho novo pedidos_internos_guardar_projeto_verba: as três colunas só
--      são gravadas pela RPC; e, se quem pediu trocar o projeto no rascunho ou
--      no ajuste, a escolha anterior do financeiro deixa de valer.
--
-- No backup de produção de 15/12/2026: 2 pedidos internos, os dois concluídos;
-- nenhum na vez do financeiro. Não há dado a converter.
--
-- Não destrutiva: só acrescenta colunas (vazias), um índice, um gatilho e
-- recria uma função. Nenhum dado é alterado ou apagado.
--
-- Rollback: recriar public.decidir_aprovacao_pedido com o corpo da 0190
--   (supabase/migrations/0190_cotacao_depois_do_projeto.sql, linhas 525-724) e
--   drop trigger pedidos_internos_guardar_projeto_verba on public.pedidos_internos;
--   drop function kontrol_private.guardar_projeto_verba();
--   As colunas podem ficar (vazias não atrapalham); para tirar:
--   alter table public.pedidos_internos drop column projeto_solicitado_id,
--     drop column projeto_verba_definido_em, drop column projeto_verba_definido_por;
--   (antes, regravar projeto_id a partir de projeto_solicitado_id onde houver.)

begin;

set local lock_timeout = '5s';
set local statement_timeout = '120s';

do $$
begin
  if to_regprocedure('kontrol_private.pode_fechar_compra()') is null then
    raise exception '0194: aplique antes a 0191 (kontrol_private.pode_fechar_compra não existe).';
  end if;
  if to_regprocedure('public.rotulo_tipo_embalagem(text)') is null then
    raise exception '0194: aplique antes a 0192 e a 0193 (public.rotulo_tipo_embalagem não existe).';
  end if;
  if to_regprocedure('public.decidir_aprovacao_pedido(bigint, text, text, jsonb)') is null
     or to_regprocedure('kontrol_private.aprovadores_pedido(bigint, text, bigint)') is null then
    raise exception '0194: a ordem nova das aprovações (0188 a 0190) não está no banco.';
  end if;
end $$;

-- ---- 1. Colunas ------------------------------------------------------------------------------

alter table public.pedidos_internos
  add column if not exists projeto_solicitado_id bigint,
  add column if not exists projeto_verba_definido_em timestamptz,
  add column if not exists projeto_verba_definido_por text;

do $$
begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.pedidos_internos'::regclass
                    and conname = 'pedidos_internos_projeto_solicitado_id_fkey') then
    alter table public.pedidos_internos
      add constraint pedidos_internos_projeto_solicitado_id_fkey
      foreign key (projeto_solicitado_id) references public.projetos(id) on delete set null;
  end if;
end $$;

create index if not exists pedidos_internos_projeto_solicitado_idx
  on public.pedidos_internos (projeto_solicitado_id)
  where projeto_solicitado_id is not null;

comment on column public.pedidos_internos.projeto_solicitado_id is
  '0194: o projeto que quem pediu indicou, guardado só quando o financeiro escolheu outro projeto da verba (projeto_id passa a ser o da verba). Gravado só pela RPC decidir_aprovacao_pedido.';
comment on column public.pedidos_internos.projeto_verba_definido_em is
  '0194: quando o financeiro definiu o projeto da verba, na aprovação financeira. Gravado só pela RPC decidir_aprovacao_pedido.';
comment on column public.pedidos_internos.projeto_verba_definido_por is
  '0194: e-mail de quem definiu o projeto da verba pelo financeiro. Gravado só pela RPC decidir_aprovacao_pedido.';

-- ---- 2. As colunas novas só mudam pela RPC ---------------------------------------------------

create or replace function kontrol_private.guardar_projeto_verba()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- as RPCs (security definer) e as migrations não passam por aqui como "authenticated"
  if current_user <> 'authenticated' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.projeto_solicitado_id := null;
    new.projeto_verba_definido_em := null;
    new.projeto_verba_definido_por := null;
    return new;
  end if;
  if new.projeto_solicitado_id is distinct from old.projeto_solicitado_id
     or new.projeto_verba_definido_em is distinct from old.projeto_verba_definido_em
     or new.projeto_verba_definido_por is distinct from old.projeto_verba_definido_por then
    raise exception 'O projeto da verba é definido pelo financeiro, no botão de aprovação do pedido.'
      using errcode = '42501';
  end if;
  -- quem pediu trocou o projeto (rascunho ou ajuste): vale o novo, e a escolha
  -- anterior do financeiro deixa de valer
  if new.projeto_id is distinct from old.projeto_id then
    new.projeto_solicitado_id := null;
    new.projeto_verba_definido_em := null;
    new.projeto_verba_definido_por := null;
  end if;
  return new;
end $$;

comment on function kontrol_private.guardar_projeto_verba() is
  '0194: projeto_solicitado_id e projeto_verba_definido_* só são gravados pela RPC decidir_aprovacao_pedido; a troca do projeto por quem pediu (rascunho ou ajuste) limpa a escolha anterior do financeiro.';

revoke all on function kontrol_private.guardar_projeto_verba() from public, anon;

drop trigger if exists pedidos_internos_guardar_projeto_verba on public.pedidos_internos;
create trigger pedidos_internos_guardar_projeto_verba
  before insert or update on public.pedidos_internos
  for each row execute function kontrol_private.guardar_projeto_verba();

-- ---- 3. A decisão do financeiro leva o projeto da verba --------------------------------------
-- Corpo da 0190, com os trechos marcados "0194".

create or replace function public.decidir_aprovacao_pedido(
  p_pedido_id bigint,
  p_decisao text,
  p_observacao text default null,
  p_dados jsonb default '{}'::jsonb
) returns jsonb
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
  -- 0194: projeto da verba, escolhido pelo financeiro
  v_verba bigint;
  v_verba_txt text;
  v_verba_nome text;
  v_verba_status text;
  v_solicitado bigint;
  v_solicitado_nome text;
  v_trocou_projeto boolean := false;
  v_falta_coordenador text;
  v_texto_projeto text;
  v_coord_nome text;
  v_coord_email text;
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
    -- 0194: o financeiro indica o projeto da verba (o projeto que paga). Sem a
    -- chave, vale o projeto do pedido. Trocado, o pedido passa a ser desse
    -- projeto: a aprovação seguinte é do coordenador dele, e o termo de
    -- referência e o custo seguem o mesmo projeto.
    v_verba := v_p.projeto_id;
    v_solicitado := coalesce(v_p.projeto_solicitado_id, v_p.projeto_id);
    v_verba_txt := nullif(btrim(coalesce(v_dados ->> 'projeto_verba_id', '')), '');
    if v_verba_txt is not null then
      if v_verba_txt !~ '^[0-9]{1,18}$' then
        raise exception 'Projeto da verba inválido. Atualize a página e escolha o projeto na lista.' using errcode = '22023';
      end if;
      v_verba := v_verba_txt::bigint;
    end if;
    if v_verba is not null then
      select pr.nome, pr.status into v_verba_nome, v_verba_status
        from public.projetos pr where pr.id = v_verba;
      if not found then
        raise exception 'O projeto da verba escolhido não existe mais. Atualize a página e escolha outro.' using errcode = '22023';
      end if;
    end if;
    v_trocou_projeto := v_verba is distinct from v_p.projeto_id;
    if v_trocou_projeto then
      if v_verba_status in ('concluido', 'cancelado') then
        raise exception 'O projeto "%" está % e não recebe pedido novo. Escolha outro projeto da verba.',
          v_verba_nome, case v_verba_status when 'concluido' then 'concluído' else 'cancelado' end
          using errcode = '22023';
      end if;
      -- a mesma regra do envio: sem coordenador ativo, o pedido não segue
      v_falta_coordenador := kontrol_private.aprovadores_pedido(v_verba, null, null) ->> 'falta_coordenador';
      if v_falta_coordenador is not null and not kontrol_private.conduz_compra() then
        raise exception '%', v_falta_coordenador using errcode = '22023';
      end if;
      -- o nome do coordenador que o pedido guarda (cabeçalho, lista e termo) passa a
      -- ser o do projeto da verba; a mesma ordem do app: o usuário coordenador vale
      -- sobre os campos de texto antigos do projeto
      select coalesce(nullif(btrim(pf.nome), ''), nullif(btrim(pf.email), ''),
                      nullif(btrim(pr.coordenador_nome), ''), nullif(btrim(pr.coordenador), ''),
                      nullif(btrim(pr.coordenador_email), '')),
             coalesce(nullif(btrim(pf.email), ''), nullif(btrim(pr.coordenador_email), ''))
        into v_coord_nome, v_coord_email
        from public.projetos pr
        left join public.perfis pf on pf.id = pr.coordenador_id
       where pr.id = v_verba;
    end if;
    -- o projeto que quem pediu indicou só fica guardado quando é outro
    if v_verba is not distinct from v_solicitado then
      v_solicitado := null;
    end if;
    if v_solicitado is not null then
      select pr.nome into v_solicitado_nome from public.projetos pr where pr.id = v_solicitado;
    end if;
    v_texto_projeto := case
      when v_verba is null then null
      when v_solicitado is not null then
        format('Projeto da verba: %s (o pedido foi aberto para %s).', v_verba_nome, coalesce(v_solicitado_nome, '#' || v_solicitado))
      when v_trocou_projeto then format('Projeto da verba: %s (o pedido foi aberto sem projeto).', v_verba_nome)
      else format('Projeto da verba: %s.', v_verba_nome)
    end;

    -- 0190: aprovado pelo financeiro, o pedido vai para o coordenador do projeto
    v_destino := 'aguardando_projeto';
    update public.pedidos_internos
       set status = v_destino,
           -- 0194: no mesmo UPDATE do status, para o aviso da etapa já sair para o coordenador certo
           projeto_id = v_verba,
           projeto_solicitado_id = v_solicitado,
           projeto_verba_definido_em = case when v_verba is not null then now() end,
           projeto_verba_definido_por = case when v_verba is not null then coalesce(v_email, v_uid::text) end,
           -- a foto do que foi aprovado acompanha a troca: o reenvio depois de uma
           -- devolução não recomeça as aprovações por causa dela
           validacao_projeto_id = case when v_trocou_projeto then v_verba else validacao_projeto_id end,
           coordenador_projeto_nome = case when v_trocou_projeto then v_coord_nome else coordenador_projeto_nome end,
           coordenador_projeto_email = case when v_trocou_projeto then v_coord_email else coordenador_projeto_email end,
           fonte_recurso = v_fonte,
           rubrica = coalesce(v_rubrica, rubrica),
           conformidade_admin = coalesce(v_conformidade, conformidade_admin),
           observacao_compras = coalesce(v_obs, observacao_compras),
           analisado_em = now(),
           aprovacao_financeiro_em = now(),
           aprovacao_financeiro_por = coalesce(v_email, v_uid::text)
     where id = p_pedido_id;
    -- 0194: compra formal que já existia (pedido retomado) acompanha o projeto da verba
    if v_trocou_projeto and v_p.pedido_compra_id is not null then
      update public.pedidos_compra
         set projeto_id = v_verba
       where id = v_p.pedido_compra_id and status = 'solicitado' and projeto_id is distinct from v_verba;
    end if;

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
          concat_ws(' ', case when v_fonte is not null then format('Fonte: %s.', v_fonte) end, v_texto_projeto, v_obs),
          v_p.status, v_destino);
  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('pedido_interno', p_pedido_id, v_p.status, v_destino, v_email,
          concat_ws(' ', v_etapa || ': aprovado.', case when v_fonte is not null then format('Fonte: %s.', v_fonte) end,
                    v_texto_projeto, v_obs));

  return jsonb_build_object('pedido_id', p_pedido_id, 'decisao', p_decisao, 'etapa', v_etapa,
                            'status_origem', v_p.status, 'status_destino', v_destino,
                            'pedido_compra_id', v_compra_id,
                            -- 0194: só na aprovação do financeiro
                            'projeto_verba_id', v_verba,
                            'projeto_verba_nome', v_verba_nome,
                            'projeto_verba_trocado', v_trocou_projeto);
end $function$;

comment on function public.decidir_aprovacao_pedido(bigint, text, text, jsonb) is
  '0194: aprova ou devolve o pedido na vez em que ele está: laboratório ou campo, financeiro com a fonte de pagamento e o projeto da verba (que passa a ser o projeto do pedido), coordenador desse projeto (que leva à cotação de quem pediu) e a conferência da cotação pelo financeiro, que exige os 3 orçamentos, cria a compra formal e libera a compra. Na conferência, devolver volta para a cotação.';

revoke all on function public.decidir_aprovacao_pedido(bigint, text, text, jsonb) from public, anon;
grant execute on function public.decidir_aprovacao_pedido(bigint, text, text, jsonb) to authenticated;

notify pgrst, 'reload schema';

commit;
