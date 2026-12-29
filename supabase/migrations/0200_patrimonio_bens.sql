-- 0200: cadastro patrimonial dos bens (pedido do Antonio, 29/12/2026).
--
-- A unidade física de equipamento (equipamento_unidades) passa a guardar a
-- ficha patrimonial inteira, com os mesmos campos da planilha padrão da equipe
-- e do Patrimônio do Prumo. Nada é duplicado:
--   Código patrimonial .......... codigo_patrimonio (já existia)
--   Bem (descrição) ............. descricao (nova; vazia = nome do equipamento)
--   Proprietário ................ patrimonio_de (já existia, 0168); ATGC e UFPR
--                                 têm uma grafia só, o resto é o nome da outra
--                                 instituição
--   Regime de uso ............... regime_uso (nova)
--   Tipo do bem ................. tipo_bem (nova)
--   Responsável pela guarda ..... responsavel_guarda (nova)
--   Origem dos recursos ......... origem_recursos (nova)
--   Data de aquisição ........... data_aquisicao (já existia)
--   Nota fiscal de aquisição .... nota_fiscal_aquisicao (nova)
--   Projeto ..................... projeto_id (nova)
--   Local de uso ................ local_id (já existia) quando é um local
--                                 cadastrado; senão, local_uso (nova)
--   Início do uso ............... inicio_uso (nova)
--   Valor de referência ......... custo_aquisicao (já existia, sem tela)
--   Garantia até ................ garantia_ate (nova)
--   Vida útil em meses .......... vida_util_meses (nova)
--   Valor residual .............. valor_residual (nova)
--   Evidência ou protocolo ...... evidencia (nova)
--
-- * equipamento_id deixa de ser obrigatório: veículo, móvel e computador são
--   bens, mas não entram no catálogo de equipamentos das análises (custo por
--   dia). O aparelho do laboratório continua ligado ao equipamento.
-- * Os campos obrigatórios da planilha são cobrados na tela e na importação. No
--   banco ficam opcionais porque as unidades já cadastradas ainda não os têm;
--   a tela mostra quais estão incompletas.
-- * Projeto com bem não pode ser apagado (mesma regra de pedidos e planos).
-- * updated_at passa a guardar a data da última mudança do bem (antes ficava
--   com a data do cadastro). A troca com o Prumo usa essa data.
-- * v_patrimonio_bens é a leitura pronta da base, com um nome por campo: é ela
--   que o Prumo consulta com a conta da pessoa. Só leitura.
--
-- Não destrutiva: nenhuma linha some e nenhum valor é apagado. Só muda dado
-- existente em dois casos: "atgc" e "ufpr" em patrimonio_de ganham a grafia em
-- maiúsculas, e vida_util_anos preenchida é copiada em meses.
-- Permissões: as mesmas da 0128 (todos leem; escreve quem edita cadastros).
--
-- Reversão (só antes de haver bens sem equipamento; exporte a base antes):
--   drop view public.v_patrimonio_bens;
--   drop trigger trg_bem_alterado on public.equipamento_unidades;
--   drop function kontrol_private.marcar_alteracao_bem();
--   recriar kontrol_private.bloquear_exclusao_projeto_com_vinculo() da 0129;
--   alter table public.equipamento_unidades
--     drop column descricao, drop column tipo_bem, drop column regime_uso,
--     drop column responsavel_guarda, drop column origem_recursos,
--     drop column nota_fiscal_aquisicao, drop column projeto_id,
--     drop column local_uso, drop column inicio_uso, drop column garantia_ate,
--     drop column vida_util_meses, drop column valor_residual,
--     drop column evidencia, alter column equipamento_id set not null;

begin;

set local lock_timeout = '5s';
set local statement_timeout = '120s';

do $$
begin
  if to_regclass('public.equipamento_unidades') is null
     or to_regprocedure('kontrol_private.bloquear_exclusao_projeto_com_vinculo()') is null
     or not exists (
       select 1 from information_schema.columns
        where table_schema = 'public' and table_name = 'equipamento_unidades' and column_name = 'patrimonio_de'
     ) then
    raise exception '0200: requer as migrations 0129 e 0168';
  end if;
end $$;

-- ---- 1. Ficha patrimonial na unidade ----------------------------------------
alter table public.equipamento_unidades
  alter column equipamento_id drop not null,
  add column descricao text,
  add column tipo_bem text,
  add column regime_uso text,
  add column responsavel_guarda text,
  add column origem_recursos text,
  add column nota_fiscal_aquisicao text,
  add column projeto_id bigint references public.projetos(id),
  add column local_uso text,
  add column inicio_uso date,
  add column garantia_ate date,
  add column vida_util_meses integer,
  add column valor_residual numeric(12, 2),
  add column evidencia text;

create index equipamento_unidades_projeto_id_idx on public.equipamento_unidades (projeto_id);

update public.equipamento_unidades
   set patrimonio_de = upper(btrim(patrimonio_de))
 where upper(btrim(patrimonio_de)) in ('ATGC', 'UFPR')
   and patrimonio_de <> upper(btrim(patrimonio_de));

update public.equipamento_unidades
   set vida_util_meses = least(greatest(round(vida_util_anos * 12), 1), 1200)::integer
 where vida_util_anos > 0;

alter table public.equipamento_unidades
  add constraint equipamento_unidades_bem_0200_check check (
    equipamento_id is not null or nullif(btrim(descricao), '') is not null
  ),
  add constraint equipamento_unidades_regime_0200_check check (
    regime_uso is null or regime_uso in ('proprio_atgc', 'comodato', 'terceiro', 'outro')
  ),
  add constraint equipamento_unidades_textos_0200_check check (
    coalesce(char_length(descricao), 0) <= 300
    and coalesce(char_length(tipo_bem), 0) <= 120
    and coalesce(char_length(responsavel_guarda), 0) <= 200
    and coalesce(char_length(origem_recursos), 0) <= 200
    and coalesce(char_length(nota_fiscal_aquisicao), 0) <= 120
    and coalesce(char_length(local_uso), 0) <= 200
    and coalesce(char_length(evidencia), 0) <= 500
  ),
  add constraint equipamento_unidades_vida_util_0200_check check (
    vida_util_meses is null or vida_util_meses between 1 and 1200
  ),
  add constraint equipamento_unidades_residual_0200_check check (
    valor_residual is null
    or (valor_residual >= 0 and (custo_aquisicao is null or valor_residual <= custo_aquisicao))
  ),
  add constraint equipamento_unidades_datas_0200_check check (
    (inicio_uso is null or data_aquisicao is null or data_aquisicao <= inicio_uso)
    and (garantia_ate is null or data_aquisicao is null or garantia_ate >= data_aquisicao)
  );

comment on column public.equipamento_unidades.descricao is
  '0200: nome do bem na base patrimonial. Vazio = nome do equipamento ligado.';
comment on column public.equipamento_unidades.patrimonio_de is
  'Proprietário do bem: ATGC, UFPR ou o nome da outra instituição (0168; padronizado na 0200).';
comment on column public.equipamento_unidades.regime_uso is
  '0200: proprio_atgc, comodato, terceiro ou outro (as mesmas opções do Prumo).';
comment on column public.equipamento_unidades.tipo_bem is
  '0200: tipo do bem (equipamento de laboratório, informática, veículo, mobiliário...).';
comment on column public.equipamento_unidades.responsavel_guarda is
  '0200: pessoa responsável pela guarda do bem.';
comment on column public.equipamento_unidades.origem_recursos is
  '0200: de onde veio o dinheiro da aquisição.';
comment on column public.equipamento_unidades.nota_fiscal_aquisicao is
  '0200: número da nota fiscal de aquisição.';
comment on column public.equipamento_unidades.projeto_id is
  '0200: projeto em que o bem é usado.';
comment on column public.equipamento_unidades.local_uso is
  '0200: local de uso escrito, quando não é um dos Locais cadastrados (nesse caso vale local_id).';
comment on column public.equipamento_unidades.inicio_uso is
  '0200: data em que o uso começou.';
comment on column public.equipamento_unidades.custo_aquisicao is
  'Valor de referência do bem, em R$ (0052; na tela desde a 0200).';
comment on column public.equipamento_unidades.garantia_ate is
  '0200: último dia da garantia.';
comment on column public.equipamento_unidades.vida_util_meses is
  '0200: vida útil em meses. Substitui vida_util_anos, que ficou sem uso.';
comment on column public.equipamento_unidades.valor_residual is
  '0200: valor esperado do bem no fim da vida útil, em R$.';
comment on column public.equipamento_unidades.evidencia is
  '0200: documento ou protocolo que comprova o registro do bem.';

-- ---- 2. Projeto com bem não pode ser apagado --------------------------------
-- Mesmo corpo da 0129, com os bens patrimoniais.
create or replace function kontrol_private.bloquear_exclusao_projeto_com_vinculo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.orcamentos where projeto_id = old.id)
    or exists (select 1 from public.orcamento_projetos where projeto_id = old.id)
    or exists (select 1 from public.demandas_propostas where projeto_id = old.id)
    or exists (select 1 from public.planejamento where projeto_id = old.id)
    or exists (select 1 from public.pedidos_compra where projeto_id = old.id)
    or exists (select 1 from public.pedidos_internos where projeto_id = old.id)
    or exists (select 1 from public.equipamento_unidades where projeto_id = old.id)
    or exists (select 1 from public.equipamento_reservas where projeto_id = old.id) then
    raise exception 'Não é possível excluir: o projeto tem orçamentos, planos, pedidos, bens ou reservas. Mude o status para Concluído ou Cancelado.'
      using errcode = '23503';
  end if;
  return old;
end $$;

-- ---- 3. Data da última mudança do bem ----------------------------------------
-- Criado depois das atualizações acima, que não são mudança feita por alguém.
create function kontrol_private.marcar_alteracao_bem()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new is distinct from old then
    new.updated_at := clock_timestamp();
  end if;
  return new;
end $$;

revoke all on function kontrol_private.marcar_alteracao_bem() from public, anon, authenticated;

create trigger trg_bem_alterado
  before update on public.equipamento_unidades
  for each row execute function kontrol_private.marcar_alteracao_bem();

-- ---- 4. Leitura pronta da base (Prumo) --------------------------------------
-- security_invoker: cada conta lê só o que já pode ler no Kontrol.
create view public.v_patrimonio_bens with (security_invoker = true) as
select
  u.id,
  u.codigo_patrimonio,
  coalesce(nullif(btrim(u.descricao), ''), e.nome) as bem,
  u.patrimonio_de as proprietario,
  case
    when nullif(btrim(u.patrimonio_de), '') is null then null
    when upper(btrim(u.patrimonio_de)) = 'ATGC' then 'atgc'
    when upper(btrim(u.patrimonio_de)) = 'UFPR' then 'ufpr'
    else 'outra'
  end as proprietario_tipo,
  u.regime_uso,
  u.tipo_bem,
  u.responsavel_guarda,
  u.origem_recursos,
  u.data_aquisicao,
  u.nota_fiscal_aquisicao,
  u.projeto_id,
  p.nome as projeto,
  u.local_id,
  coalesce(l.nome, u.local_uso) as local_uso,
  u.inicio_uso,
  u.custo_aquisicao as valor_referencia,
  u.garantia_ate,
  u.vida_util_meses,
  u.valor_residual,
  u.evidencia,
  u.equipamento_id,
  u.numero_serie,
  u.fabricante,
  u.modelo,
  u.status_operacional,
  u.ativo,
  u.observacoes,
  u.updated_at as atualizado_em,
  (
    nullif(btrim(u.codigo_patrimonio), '') is not null
    and coalesce(nullif(btrim(u.descricao), ''), e.nome) is not null
    and nullif(btrim(u.patrimonio_de), '') is not null
    and u.projeto_id is not null
    and coalesce(l.nome, nullif(btrim(u.local_uso), '')) is not null
    and u.inicio_uso is not null
    and nullif(btrim(u.evidencia), '') is not null
  ) as cadastro_completo
from public.equipamento_unidades u
left join public.equipamentos e on e.id = u.equipamento_id
left join public.projetos p on p.id = u.projeto_id
left join public.locais l on l.id = u.local_id;

comment on view public.v_patrimonio_bens is
  '0200: base patrimonial pronta para leitura (planilha padrão). É a leitura usada na integração com o Prumo. Só leitura.';

revoke all on public.v_patrimonio_bens from public, anon, authenticated;
grant select on public.v_patrimonio_bens to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
