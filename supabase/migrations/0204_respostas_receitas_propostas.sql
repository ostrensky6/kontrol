-- 0204: Respostas do Antonio sobre receitas, propostas e telas (30/12/2026).
--
-- Receitas e custos (só muda a linha que ainda tem o valor antigo conferido):
--   * Eletroforese: o gel serve 19 amostras, então o material dele é dividido por
--     19 ("pode dividir por 19"). A luva já estava dividida.
--   * Agarose do gel: 0,6 g em 60 mL (era 6 g), ligada ao cadastro.
--   * Kit DNeasy nas receitas Illumina: uma vez por amostra (era na digestão e de
--     novo na purificação).
--   * Álcool absoluto: 1 L = 1.000 mL no cadastro, e as duas receitas que usam 1 mL
--     passam a ter custo.
--   * Microplaca K4-9615: dois cadastros do mesmo produto viram um. O repetido, sem
--     estoque e sem compra, fica inativo.
--   * Incubação UFPR no overhead: 2%.
-- Propostas:
--   * Quem assina: lista mantida em Orçamentos > Documento da proposta. A escolha de
--     cada proposta fica nos textos dela (textos_proposta.assinante).
--   * Numeração contínua "106/2026", a partir do parâmetro proposta_numero_inicial;
--     as versões seguintes saem "106/2026-v2". O que já foi emitido não muda.
--   * LGPD no texto padrão de confidencialidade.
--   * Apagar orçamento com cópia. O que já foi ao cliente só sai pelas pessoas de
--     kontrol_private.orcamentos_exclusao_autorizados.
-- Telas:
--   * IA "Resumir o projeto" ligada.
--   * Erros do app: aviso não é erro. erros_app.situacao separa.
--
-- Rollback (os valores antigos estão ao lado de cada mudança):
--   drop function public.excluir_orcamento(bigint, text, boolean),
--     public.situacao_exclusao_orcamentos();
--   drop table public.orcamentos_excluidos;   -- leva as cópias: exporte antes
--   drop table public.proposta_signatarios, kontrol_private.orcamentos_exclusao_autorizados;
--   nas duas funções de emissão, trocar de volta a linha de v_numero (seção 3);
--   drop function kontrol_private.numero_da_proposta(bigint, integer);
--   drop table kontrol_private.proposta_numeros;
--   delete from public.parametros where chave = 'proposta_numero_inicial';
--   em kontrol_private.verificar_erros, tirar " and situacao = 'erro'";
--   alter table public.erros_app drop column situacao;

begin;

set local lock_timeout = '5s';
set local statement_timeout = '60s';

do $$
begin
  if to_regprocedure('public.reabrir_revisao_custos_laboratorio(bigint,text)') is null
     or to_regclass('public.ia_funcoes') is null
     or to_regclass('public.orcamento_respostas_cliente') is null then
    raise exception '0204: requer as migrations 0197, 0202 e 0203';
  end if;
end $$;

-- ---- 1. Receitas e custos ----------------------------------------------------------------
-- Gel: 60 mL de TBE, 6 µL de GelRed, 19 µL de corante e 5 µL de ladder para 19 amostras.
update public.insumo_analise
   set quantidade_por_amostra = round(quantidade_por_amostra / 19, 6)
 where nome_etapa = 'Eletroforese'
   and codigo_analise in ('Eletrof_vir_tec', 'Eletrof_vir_hem')
   and (id, insumo_id, quantidade_por_amostra) in (
     (453, 654, 60), (454, 610, 6), (456, 609, 19), (457, 655, 5),
     (459, 654, 60), (460, 610, 6), (462, 609, 19), (463, 655, 5));

-- Agarose: era 6 g sem ligação com o cadastro.
update public.insumo_analise ia
   set quantidade_por_amostra = round(0.6 / 19, 6), insumo_id = 592
 where ia.id in (452, 458)
   and ia.codigo_analise in ('Eletrof_vir_tec', 'Eletrof_vir_hem')
   and ia.insumo_id is null
   and ia.quantidade_por_amostra = 6
   and exists (select 1 from public.insumos i where i.id = 592 and i.ativo and i.unidade = 'g' and i.especificacao ilike 'agarose%');

-- DNeasy: a purificação usa o mesmo kit já contado na digestão (era 1).
update public.insumo_analise ia
   set quantidade_por_amostra = 0
 where ia.id in (3, 65, 141, 179, 216, 257)
   and ia.insumo_id = 560
   and ia.nome_atividade = 'Purificação_bt'
   and ia.quantidade_por_amostra = 1
   and exists (select 1 from public.insumo_analise d
                where d.codigo_analise = ia.codigo_analise and d.insumo_id = 560
                  and d.nome_atividade = 'Digestão_bt' and d.quantidade_por_amostra = 1);

-- Álcool absoluto: comprado em litro, usado em mL (era L e 1).
update public.insumos
   set unidade_consumo = 'mL', fator_conversao = 1000
 where id = 597 and unidade = 'L' and unidade_consumo = 'L' and fator_conversao = 1
   and especificacao ilike '%lcool et%lico absoluto%'
   and not exists (select 1 from public.insumo_analise ia where ia.insumo_id = 597);

update public.insumo_analise ia
   set insumo_id = 597
 where ia.id in (404, 420)
   and ia.insumo_id is null and ia.unidade = 'mL' and ia.quantidade_por_amostra = 1
   and exists (select 1 from public.insumos i where i.id = 597 and i.ativo and i.unidade_consumo = 'mL' and i.fator_conversao = 1000);

-- Microplaca K4-9615: fica o cadastro 575 (código, preço da última compra e estoque).
do $$
declare
  v_repetido public.insumos%rowtype;
begin
  select * into v_repetido from public.insumos where id = 607 and ativo and especificacao like '%K4-9615%';
  if not found
     or not exists (select 1 from public.insumos where id = 575 and ativo and codigo_fabricante = 'K4-9615'
                       and quantidade_embalagem = v_repetido.quantidade_embalagem)
     or exists (select 1 from public.lotes_estoque where insumo_id = 607)
     or exists (select 1 from public.pedidos_compra_itens where insumo_id = 607)
     or exists (select 1 from public.pedidos_internos_itens where insumo_id = 607)
     or exists (select 1 from public.orcamento_projeto_catalogo where insumo_id = 607) then
    return;
  end if;
  update public.insumo_analise set insumo_id = 575 where insumo_id = 607;
  update public.insumos
     set sinonimos = left(concat_ws('; ', nullif(btrim(coalesce(sinonimos, '')), ''), v_repetido.especificacao), 1000)
   where id = 575;
  update public.insumos set ativo = false where id = 607;
end $$;

-- Incubação UFPR no overhead (era 1).
update public.overhead set percentual_compensada = 2
 where id = 21 and item ilike 'Incuba%UFPR%' and percentual_compensada = 1;

-- ---- 2. Quem assina a proposta -----------------------------------------------------------
create table public.proposta_signatarios (
  id bigint generated always as identity primary key,
  nome text not null check (char_length(btrim(nome)) between 3 and 120),
  cargo text check (cargo is null or char_length(cargo) <= 120),
  -- registro profissional, ex.: CRBio 00000/07-D
  registro text check (registro is null or char_length(registro) <= 60),
  ordem integer not null default 100,
  ativo boolean not null default true,
  atualizado_em timestamptz not null default now()
);
create unique index proposta_signatarios_nome_unico on public.proposta_signatarios (lower(btrim(nome)));

comment on table public.proposta_signatarios is
  'Quem pode assinar a proposta, pela ATGC ou pelo GIA. A escolha de cada proposta é copiada para textos_proposta.assinante. 0204.';

alter table public.proposta_signatarios enable row level security;
revoke all on public.proposta_signatarios from public, anon, authenticated, service_role;
grant select, insert, update on public.proposta_signatarios to authenticated;
create policy proposta_signatarios_le on public.proposta_signatarios
  for select to authenticated using (true);
create policy proposta_signatarios_insere on public.proposta_signatarios
  for insert to authenticated with check (kontrol_private.tem_permissao_efetiva('orcamentos.emitir'));
create policy proposta_signatarios_altera on public.proposta_signatarios
  for update to authenticated
  using (kontrol_private.tem_permissao_efetiva('orcamentos.emitir'))
  with check (kontrol_private.tem_permissao_efetiva('orcamentos.emitir'));
create trigger aud_proposta_signatarios
  after insert or update or delete on public.proposta_signatarios
  for each row execute function public.fn_auditoria();

-- As quatro pessoas indicadas. O cargo fica em branco quando não foi informado.
insert into public.proposta_signatarios (nome, cargo, ordem)
select btrim(p.nome), v.cargo, v.ordem
  from (values
    ('a38a781b-e3f9-48c3-b1eb-890ce7286e79'::uuid, 'Responsável pelo laboratório', 10),
    ('37e9481c-10d2-4d49-b890-72cb8ce83a60'::uuid, null, 20),
    ('440aa5bf-1820-4488-9a4b-160d636932b0'::uuid, null, 30),
    ('bb577c1a-d2cd-4202-ad77-3cf32f57c2d0'::uuid, null, 40)
  ) v(id, cargo, ordem)
  join public.perfis p on p.id = v.id
 where char_length(btrim(coalesce(p.nome, ''))) between 3 and 120;

-- ---- 3. Numeração das propostas ----------------------------------------------------------
insert into public.parametros (chave, valor, unidade, descricao)
values ('proposta_numero_inicial', 106, 'nº',
        'A primeira proposta emitida recebe este número. Depois a contagem segue sozinha; aumente só para pular números usados fora do Kontrol.')
on conflict (chave) do nothing;

create table kontrol_private.proposta_numeros (
  numero integer primary key check (numero > 0),
  ano integer not null,
  demanda_id bigint unique references public.demandas_propostas(id) on delete set null,
  criado_em timestamptz not null default now()
);
comment on table kontrol_private.proposta_numeros is
  'Número dado a cada orçamento na primeira emissão. Linha sem orçamento = número que já foi a um cliente e não volta. 0204.';
alter table kontrol_private.proposta_numeros enable row level security;
revoke all on kontrol_private.proposta_numeros from public, anon, authenticated, service_role;

create function kontrol_private.numero_da_proposta(p_demanda_id bigint, p_versao integer)
returns text
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_numero integer;
  v_ano integer;
begin
  -- uma emissão por vez escolhe o número
  perform pg_advisory_xact_lock(hashtextextended('kontrol:proposta_numeros', 0));
  select n.numero, n.ano into v_numero, v_ano
    from kontrol_private.proposta_numeros n where n.demanda_id = p_demanda_id;
  if not found then
    select greatest(
             coalesce((select max(n.numero) from kontrol_private.proposta_numeros n), 0) + 1,
             coalesce((select p.valor from public.parametros p where p.chave = 'proposta_numero_inicial'), 1)::integer,
             1)
      into v_numero;
    v_ano := extract(year from kontrol_private.hoje_brasilia())::integer;
    insert into kontrol_private.proposta_numeros (numero, ano, demanda_id) values (v_numero, v_ano, p_demanda_id);
  end if;
  return v_numero || '/' || v_ano || case when p_versao > 1 then '-v' || p_versao else '' end;
end $function$;
revoke all on function kontrol_private.numero_da_proposta(bigint, integer) from public, anon, authenticated, service_role;

do $$
declare
  v_item record;
  v_definicao text;
begin
  for v_item in
    select * from (values
      ('public.emitir_orcamento_final_transacional(bigint,integer,numeric,numeric,numeric,numeric,numeric,jsonb,jsonb,uuid,text)',
       $a$v_numero := 'OF-' || extract(year from kontrol_private.hoje_brasilia())::int || '-' || lpad(p_demanda_id::text, 4, '0') || '-v' || v_versao;$a$,
       $b$v_numero := kontrol_private.numero_da_proposta(p_demanda_id, v_versao);$b$),
      ('public.duplicar_orcamento_final_transacional(bigint,integer,uuid)',
       $a$v_numero := regexp_replace(v_original.numero, '-v[0-9]+$', '') || '-v' || v_versao;$a$,
       $b$v_numero := kontrol_private.numero_da_proposta(v_original.demanda_id, v_versao);$b$)
    ) t(assinatura, de, para)
  loop
    v_definicao := pg_get_functiondef(to_regprocedure(v_item.assinatura));
    if v_definicao is null or position(v_item.de in v_definicao) = 0 then
      raise exception '0204: % não tem a linha do número esperada', v_item.assinatura;
    end if;
    execute replace(v_definicao, v_item.de, v_item.para);
  end loop;
end $$;

-- ---- 4. LGPD na confidencialidade padrão --------------------------------------------------
update public.proposta_secoes_padrao
   set texto = jsonb_insert(texto, '{content,0,content,1}', jsonb_build_object(
         'type', 'listItem',
         'content', jsonb_build_array(jsonb_build_object(
           'type', 'paragraph',
           'content', jsonb_build_array(jsonb_build_object(
             'type', 'text',
             'text', 'Os dados pessoais são tratados conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018), com imparcialidade e confidencialidade, e usados só para executar os serviços desta proposta.')))))),
       atualizado_em = now()
 where chave = 'confidencialidade'
   and texto #>> '{content,0,type}' = 'bulletList'
   and jsonb_array_length(texto #> '{content,0,content}') > 0
   and texto::text !~* 'LGPD|13\.709|prote..o de dados';

-- ---- 5. Apagar orçamento ------------------------------------------------------------------
create table kontrol_private.orcamentos_exclusao_autorizados (
  usuario_id uuid primary key references public.perfis(id) on delete cascade,
  criado_em timestamptz not null default now()
);
comment on table kontrol_private.orcamentos_exclusao_autorizados is
  'Únicas pessoas que apagam orçamento cuja proposta já foi ao cliente (Antonio, 30/12/2026). Ser administrador não basta. 0204.';
alter table kontrol_private.orcamentos_exclusao_autorizados enable row level security;
revoke all on kontrol_private.orcamentos_exclusao_autorizados from public, anon, authenticated, service_role;

insert into kontrol_private.orcamentos_exclusao_autorizados (usuario_id)
select id from public.perfis
 where id in ('d12aab49-bc1e-4cab-9603-6b2d2b3ae5c7', '5f7b48a5-6768-4a93-8c10-5080c9fb6da5');

create table public.orcamentos_excluidos (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  usuario_id uuid,
  usuario text,
  motivo text check (motivo is null or char_length(motivo) <= 300),
  demanda_id bigint not null,
  titulo text,
  numeros text[] not null default '{}',
  foi_ao_cliente boolean not null,
  -- as linhas apagadas, tabela por tabela
  copia jsonb not null
);
comment on table public.orcamentos_excluidos is
  'Uma linha por orçamento apagado, com a cópia do que saiu. Gravada só por excluir_orcamento(). 0204.';
alter table public.orcamentos_excluidos enable row level security;
revoke all on public.orcamentos_excluidos from public, anon, authenticated, service_role;
grant select on public.orcamentos_excluidos to authenticated;
create policy orcamentos_excluidos_admin_le on public.orcamentos_excluidos
  for select to authenticated using ((select public.current_papel()) = 'admin');

-- Já foi ao cliente: marcada como enviada ou respondida em algum momento, com link
-- criado (mesmo que depois revogado) ou com resposta do cliente.
create function kontrol_private.orcamentos_que_foram_ao_cliente()
returns setof bigint
language sql
stable
security definer
set search_path = ''
as $function$
  select v.demanda_id
    from public.orcamento_final_versoes v
   where v.status in ('enviado', 'alterado_reenviado', 'aprovado', 'recusado', 'rejeitado', 'convertido_projeto')
      or exists (select 1 from public.eventos_status e
                  where e.entidade = 'orcamento_final' and e.entidade_id = v.id
                    and (e.para_status in ('enviado', 'alterado_reenviado', 'aprovado', 'recusado', 'rejeitado', 'convertido_projeto')
                      or e.de_status in ('enviado', 'alterado_reenviado', 'aprovado', 'recusado', 'rejeitado', 'convertido_projeto')))
      or exists (select 1 from public.orcamento_projeto_links l where l.orcamento_final_versao_id = v.id)
      or exists (select 1 from public.orcamento_respostas_cliente r where r.orcamento_final_versao_id = v.id)
  union
  select p.demanda_id
    from public.orcamento_projetos p
    join public.orcamento_projeto_links l on l.orcamento_projeto_id = p.id
   where p.demanda_id is not null
$function$;

create function kontrol_private.nomes_autorizados_a_apagar_enviada()
returns text
language sql
stable
security definer
set search_path = ''
as $function$
  select string_agg(p.nome, ' ou ' order by a.criado_em, p.nome)
    from kontrol_private.orcamentos_exclusao_autorizados a
    join public.perfis p on p.id = a.usuario_id and not p.suspenso
$function$;

-- Para a lista: quais já foram ao cliente e se quem está olhando pode apagar esses.
create function public.situacao_exclusao_orcamentos()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  perform kontrol_private.exigir_permissao('orcamentos.visualizar');
  return jsonb_build_object(
    'pode', kontrol_private.tem_permissao_efetiva('orcamentos.cancelar'),
    'pode_enviados', kontrol_private.tem_permissao_efetiva('orcamentos.cancelar')
      and exists (select 1 from kontrol_private.orcamentos_exclusao_autorizados a where a.usuario_id = auth.uid()),
    'autorizados', kontrol_private.nomes_autorizados_a_apagar_enviada(),
    'enviados', (select coalesce(jsonb_agg(x order by x), '[]'::jsonb) from kontrol_private.orcamentos_que_foram_ao_cliente() x));
end $function$;

create function public.excluir_orcamento(
  p_demanda_id bigint,
  p_motivo text default null,
  -- a tela avisou que a proposta já foi ao cliente e a pessoa confirmou
  p_ciente_enviado boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_demanda public.demandas_propostas%rowtype;
  v_email text;
  v_motivo text := left(nullif(btrim(coalesce(p_motivo, '')), ''), 300);
  v_foi boolean;
  v_versoes bigint[];
  v_projetos bigint[];
  v_orcamentos bigint[];
  v_numeros text[];
  v_plano text;
  v_copia jsonb;
  v_versao bigint;
  v_id bigint;
begin
  perform kontrol_private.exigir_permissao('orcamentos.cancelar');
  begin
    v_email := nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'email';
  exception when others then
    v_email := null;
  end;

  -- trava as linhas: nada muda entre a conferência e a exclusão
  select * into v_demanda from public.demandas_propostas where id = p_demanda_id for update;
  if not found then
    raise exception 'Este orçamento já foi apagado. Atualize a página.' using errcode = 'P0002';
  end if;
  perform 1 from public.orcamento_final_versoes where demanda_id = p_demanda_id order by id for update;
  perform 1 from public.orcamento_projetos where demanda_id = p_demanda_id order by id for update;
  perform 1 from public.orcamentos where demanda_id = p_demanda_id order by id for update;
  v_versoes := array(select id from public.orcamento_final_versoes where demanda_id = p_demanda_id order by id desc);
  v_numeros := array(select numero from public.orcamento_final_versoes where demanda_id = p_demanda_id order by id);
  v_projetos := array(select id from public.orcamento_projetos where demanda_id = p_demanda_id order by id);
  v_orcamentos := array(select id from public.orcamentos where demanda_id = p_demanda_id order by id);

  v_foi := exists (select 1 from kontrol_private.orcamentos_que_foram_ao_cliente() x where x = p_demanda_id);
  if v_foi then
    if not exists (select 1 from kontrol_private.orcamentos_exclusao_autorizados a where a.usuario_id = auth.uid()) then
      raise exception 'A proposta deste orçamento já foi ao cliente: só % pode apagar.',
        coalesce(kontrol_private.nomes_autorizados_a_apagar_enviada(), 'quem a direção autorizar')
        using errcode = '42501';
    end if;
    if not coalesce(p_ciente_enviado, false) then
      raise exception 'A proposta deste orçamento já foi ao cliente. Atualize a página e confirme de novo.' using errcode = '22023';
    end if;
  end if;

  -- material reservado ou trabalho em andamento não pode ficar sem dono
  select string_agg(format('“%s”', pl.nome), ', ' order by pl.id) into v_plano
    from public.planejamento pl
   where (pl.orcamento_final_versao_id = any(v_versoes)
       or pl.orcamento_projeto_id = any(v_projetos)
       or pl.orcamento_id = any(v_orcamentos))
     and pl.status_operacional not in ('concluido', 'cancelado');
  if v_plano is not null then
    raise exception 'Há planejamento ligado a este orçamento: %. Cancele o planejamento antes de apagar.', v_plano
      using errcode = '22023';
  end if;

  -- ---- cópia ----
  v_copia := jsonb_build_object(
    'demandas_propostas', jsonb_build_array(to_jsonb(v_demanda)),
    'demanda_analises', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.demanda_analises t where t.demanda_id = p_demanda_id),
    'demanda_grupos_amostras', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.demanda_grupos_amostras t where t.demanda_id = p_demanda_id),
    'orcamento_final_versoes', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.orcamento_final_versoes t where t.id = any(v_versoes)),
    'orcamento_parametros_aplicados', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.orcamento_parametros_aplicados t
                                        where t.demanda_id = p_demanda_id or t.orcamento_final_versao_id = any(v_versoes)),
    'orcamento_fundos_acompanhamento', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.orcamento_fundos_acompanhamento t where t.orcamento_final_versao_id = any(v_versoes)),
    'orcamento_respostas_cliente', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.orcamento_respostas_cliente t where t.orcamento_final_versao_id = any(v_versoes)),
    'orcamento_projeto_links', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.orcamento_projeto_links t
                                 where t.orcamento_final_versao_id = any(v_versoes) or t.orcamento_projeto_id = any(v_projetos)),
    'orcamento_projetos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.orcamento_projetos t where t.id = any(v_projetos)),
    'orcamento_projeto_analises', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.orcamento_projeto_analises t where t.orcamento_projeto_id = any(v_projetos)),
    'orcamento_projeto_custos', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.orcamento_projeto_custos t where t.orcamento_projeto_id = any(v_projetos)),
    'orcamento_projeto_anexos', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.orcamento_projeto_anexos t where t.orcamento_projeto_id = any(v_projetos)),
    'orcamentos', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.orcamentos t where t.id = any(v_orcamentos)),
    'orcamento_itens', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.orcamento_itens t where t.orcamento_id = any(v_orcamentos)),
    'planejamentos_encerrados', (select coalesce(jsonb_agg(pl.id), '[]') from public.planejamento pl
                                  where pl.orcamento_final_versao_id = any(v_versoes)
                                     or pl.orcamento_projeto_id = any(v_projetos)
                                     or pl.orcamento_id = any(v_orcamentos)),
    'eventos_status', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.eventos_status t
                        where (t.entidade = 'orcamento_final' and t.entidade_id = any(v_versoes))
                           or (t.entidade = 'orcamento_projeto' and t.entidade_id = any(v_projetos))
                           or (t.entidade = 'orcamento' and t.entidade_id = any(v_orcamentos))
                           or (t.entidade = 'demanda' and t.entidade_id = p_demanda_id)));

  insert into public.orcamentos_excluidos (usuario_id, usuario, motivo, demanda_id, titulo, numeros, foi_ao_cliente, copia)
  values (auth.uid(), v_email, v_motivo, p_demanda_id, v_demanda.titulo, v_numeros, v_foi, v_copia)
  returning id into v_id;
  insert into public.eventos_status (entidade, entidade_id, de_status, para_status, usuario, observacao)
  values ('demanda', p_demanda_id, v_demanda.status, 'excluido', v_email,
          format('Orçamento apagado: %s.%s%s', v_demanda.titulo,
                 case when cardinality(v_numeros) > 0 then ' Propostas: ' || array_to_string(v_numeros, ', ') || '.' else '' end,
                 coalesce(' Motivo: ' || v_motivo, '')));

  -- ---- apagar ----
  delete from public.orcamento_projeto_links
   where orcamento_final_versao_id = any(v_versoes) or orcamento_projeto_id = any(v_projetos);
  delete from public.orcamento_fundos_acompanhamento where orcamento_final_versao_id = any(v_versoes);
  -- da mais nova para a mais antiga: a reformulação aponta para a versão que ela substitui
  foreach v_versao in array v_versoes loop
    delete from public.orcamento_final_versoes where id = v_versao;
  end loop;
  delete from public.orcamento_projetos where id = any(v_projetos);
  delete from public.orcamentos where id = any(v_orcamentos);
  -- número que nunca saiu volta para a contagem; o que foi ao cliente fica gasto
  if not v_foi then
    delete from kontrol_private.proposta_numeros where demanda_id = p_demanda_id;
  end if;
  delete from public.demandas_propostas where id = p_demanda_id;

  -- avisos que levariam a uma página que não existe mais
  delete from public.notificacoes
   where (entidade_tipo in ('demanda', 'demanda_proposta') and entidade_id = p_demanda_id)
      or (entidade_tipo = 'orcamento_final' and entidade_id = any(v_versoes))
      or (entidade_tipo = 'orcamento_projeto' and entidade_id = any(v_projetos))
      or (entidade_tipo = 'orcamento' and entidade_id = any(v_orcamentos));

  return jsonb_build_object('copia_id', v_id, 'titulo', v_demanda.titulo, 'numeros', to_jsonb(v_numeros), 'foi_ao_cliente', v_foi);
end $function$;

comment on function public.excluir_orcamento(bigint, text, boolean) is
  '0204: copia para orcamentos_excluidos e apaga o orçamento com custos, propostas e links. O que já foi ao cliente só sai pelas pessoas autorizadas. A memória de cálculo fica, sem o vínculo.';

revoke all on function kontrol_private.orcamentos_que_foram_ao_cliente() from public, anon, authenticated;
revoke all on function kontrol_private.nomes_autorizados_a_apagar_enviada() from public, anon, authenticated;
revoke all on function public.situacao_exclusao_orcamentos() from public, anon;
revoke all on function public.excluir_orcamento(bigint, text, boolean) from public, anon;
grant execute on function public.situacao_exclusao_orcamentos() to authenticated;
grant execute on function public.excluir_orcamento(bigint, text, boolean) to authenticated;

-- ---- 6. IA "Resumir o projeto" -------------------------------------------------------------
update public.ia_funcoes set ligada = true where funcao = 'resumir_projeto' and not ligada;

-- ---- 7. Erros do app: aviso não é erro -----------------------------------------------------
alter table public.erros_app
  add column situacao text not null default 'erro' check (situacao in ('erro', 'aviso', 'resolvido'));
comment on column public.erros_app.situacao is
  'erro: aparece em Erros do app e avisa o administrador. aviso: só registro. resolvido: erro com correção publicada. 0204.';

-- O leitor de reserva leu a planilha: nada falhou para quem importou.
update public.erros_app set situacao = 'aviso'
 where mensagem like 'Importação de cadastros: leitor de reserva usado%';
-- As duas recusas corrigidas nesta versão.
update public.erros_app set situacao = 'resolvido'
 where (codigo = '23505' and mensagem like '%insumos_especificacao_key%')
    or (codigo = '23502' and mensagem like '%percentual_manutencao_anual%');

do $$
declare
  v_def text := pg_get_functiondef('kontrol_private.verificar_erros()'::regprocedure);
  v_de constant text := $a$ocorrido_em > now() - interval '1 hour'$a$;
begin
  if (length(v_def) - length(replace(v_def, v_de, ''))) / length(v_de) <> 2 then
    raise exception '0204: verificar_erros não tem as duas contagens esperadas';
  end if;
  execute replace(v_def, v_de, v_de || $b$ and situacao = 'erro'$b$);
end $$;

notify pgrst, 'reload schema';

commit;
