create extension if not exists postgis with schema extensions;

create type public.papel as enum ('cliente', 'motorista', 'operacao', 'admin');
create type public.servico as enum ('dia_seguinte', 'mesmo_dia', 'agendada');
create type public.status_pedido as enum (
  'criado', 'aguardando_coleta', 'coletado', 'no_hub', 'em_rota',
  'entregue', 'ocorrencia', 'devolvido', 'cancelado'
);
create type public.situacao_motorista as enum ('pendente', 'aprovado', 'bloqueado');
create type public.tipo_veiculo as enum ('moto', 'carro', 'utilitario');
create type public.status_rota as enum ('planejada', 'aceita', 'em_andamento', 'concluida');
create type public.resultado_parada as enum ('pendente', 'entregue', 'ocorrencia');
create type public.tipo_ocorrencia as enum ('ausente', 'endereco_errado', 'recusa', 'avaria', 'outro');
create type public.status_coleta as enum ('agendada', 'em_andamento', 'concluida', 'cancelada');
create type public.situacao_pagamento as enum ('aberta', 'enviada', 'paga', 'cancelada');

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  razao_social text not null,
  nome_fantasia text,
  cnpj text not null unique check (cnpj ~ '^\d{14}$'),
  email_financeiro text,
  telefone text,
  coleta_cep text not null check (coleta_cep ~ '^\d{8}$'),
  coleta_logradouro text not null,
  coleta_numero text not null,
  coleta_complemento text,
  coleta_bairro text,
  coleta_cidade text not null default 'São Paulo',
  coleta_uf char(2) not null default 'SP',
  coleta_geo extensions.geography(point, 4326),
  plano text not null default 'sob_demanda' check (plano in ('sob_demanda', 'volume')),
  webhook_url text,
  webhook_segredo text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.motoristas (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null unique references auth.users (id) on delete cascade,
  nome text not null,
  cpf text not null unique check (cpf ~ '^\d{11}$'),
  telefone text not null,
  cnh_numero text,
  cnh_validade date,
  veiculo_tipo public.tipo_veiculo not null,
  veiculo_placa text,
  chave_pix text,
  situacao public.situacao_motorista not null default 'pendente',
  aprovado_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.motorista_documentos (
  id uuid primary key default gen_random_uuid(),
  motorista_id uuid not null references public.motoristas (id) on delete cascade,
  tipo text not null check (tipo in ('cnh', 'crlv', 'comprovante_endereco', 'selfie', 'outro')),
  arquivo_path text not null,
  enviado_em timestamptz not null default now()
);

create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text,
  papel public.papel not null default 'cliente',
  cliente_id uuid references public.clientes (id) on delete set null,
  criado_em timestamptz not null default now()
);

create table public.api_chaves (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  nome text not null default 'Chave principal',
  prefixo text not null,
  hash text not null unique,
  ambiente text not null default 'producao' check (ambiente in ('teste', 'producao')),
  criado_em timestamptz not null default now(),
  usado_em timestamptz,
  revogada_em timestamptz
);

create table public.tabela_precos (
  id uuid primary key default gen_random_uuid(),
  servico public.servico not null default 'dia_seguinte',
  regiao text not null,
  cep_inicio int not null,
  cep_fim int not null,
  peso_min_kg numeric(8, 3) not null default 0,
  peso_max_kg numeric(8, 3) not null,
  valor_centavos int not null check (valor_centavos >= 0),
  repasse_centavos int not null default 0 check (repasse_centavos >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check (cep_fim >= cep_inicio),
  check (peso_max_kg > peso_min_kg)
);
create index tabela_precos_busca on public.tabela_precos (servico, cep_inicio, cep_fim) where ativo;

create table public.pedidos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id),
  codigo_rastreio text not null unique,
  referencia_cliente text,
  servico public.servico not null default 'dia_seguinte',
  status public.status_pedido not null default 'criado',
  destinatario_nome text not null,
  destinatario_telefone text,
  destinatario_email text,
  cep text not null check (cep ~ '^\d{8}$'),
  logradouro text not null,
  numero text not null,
  complemento text,
  bairro text,
  cidade text not null default 'São Paulo',
  uf char(2) not null default 'SP',
  geo extensions.geography(point, 4326),
  peso_total_kg numeric(8, 3) not null default 0,
  valor_centavos int,
  repasse_centavos int,
  observacao text,
  criado_por uuid references auth.users (id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  entregue_em timestamptz
);
create index pedidos_cliente on public.pedidos (cliente_id, criado_em desc);
create index pedidos_status on public.pedidos (status);
create unique index pedidos_ref_cliente on public.pedidos (cliente_id, referencia_cliente) where referencia_cliente is not null;

create table public.volumes (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.pedidos (id) on delete cascade,
  codigo_barras text not null unique,
  peso_kg numeric(8, 3) not null check (peso_kg > 0),
  altura_cm numeric(6, 1),
  largura_cm numeric(6, 1),
  comprimento_cm numeric(6, 1)
);
create index volumes_pedido on public.volumes (pedido_id);

create table public.eventos (
  id bigint generated always as identity primary key,
  pedido_id uuid not null references public.pedidos (id) on delete cascade,
  status public.status_pedido not null,
  ocorrido_em timestamptz not null default now(),
  geo extensions.geography(point, 4326),
  registrado_por uuid references auth.users (id),
  observacao text
);
create index eventos_pedido on public.eventos (pedido_id, ocorrido_em);

create table public.coletas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id),
  data date not null,
  janela_inicio time,
  janela_fim time,
  motorista_id uuid references public.motoristas (id),
  status public.status_coleta not null default 'agendada',
  volumes_coletados int not null default 0,
  observacao text,
  criado_em timestamptz not null default now()
);
create index coletas_data on public.coletas (data);

create table public.rotas (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  motorista_id uuid references public.motoristas (id),
  status public.status_rota not null default 'planejada',
  km_previsto numeric(8, 2),
  duracao_prevista_min int,
  criado_por uuid references auth.users (id),
  criado_em timestamptz not null default now(),
  aceita_em timestamptz,
  concluida_em timestamptz
);
create index rotas_motorista on public.rotas (motorista_id, data);

create table public.paradas (
  id uuid primary key default gen_random_uuid(),
  rota_id uuid not null references public.rotas (id) on delete cascade,
  pedido_id uuid not null references public.pedidos (id),
  ordem int not null,
  hora_prevista timestamptz,
  hora_real timestamptz,
  resultado public.resultado_parada not null default 'pendente',
  unique (rota_id, ordem)
);
create index paradas_pedido on public.paradas (pedido_id);

create table public.comprovantes (
  id uuid primary key default gen_random_uuid(),
  parada_id uuid not null unique references public.paradas (id) on delete cascade,
  recebedor_nome text not null,
  recebedor_documento text,
  foto_path text,
  assinatura_path text,
  geo extensions.geography(point, 4326),
  registrado_em timestamptz not null default now()
);

create table public.ocorrencias (
  id uuid primary key default gen_random_uuid(),
  parada_id uuid not null references public.paradas (id) on delete cascade,
  tipo public.tipo_ocorrencia not null,
  observacao text,
  foto_path text,
  nova_tentativa date,
  registrado_em timestamptz not null default now()
);

create table public.faturas (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.clientes (id),
  periodo_inicio date not null,
  periodo_fim date not null,
  pedidos int not null default 0,
  valor_centavos int not null default 0,
  situacao public.situacao_pagamento not null default 'aberta',
  pix_copia_cola text,
  pago_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.repasses (
  id uuid primary key default gen_random_uuid(),
  motorista_id uuid not null references public.motoristas (id),
  periodo_inicio date not null,
  periodo_fim date not null,
  entregas int not null default 0,
  valor_centavos int not null default 0,
  situacao public.situacao_pagamento not null default 'aberta',
  pago_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.webhook_envios (
  id bigint generated always as identity primary key,
  cliente_id uuid not null references public.clientes (id) on delete cascade,
  pedido_id uuid references public.pedidos (id) on delete cascade,
  evento text not null,
  corpo jsonb not null,
  tentativas int not null default 0,
  ultimo_status int,
  proxima_tentativa timestamptz not null default now(),
  entregue_em timestamptz,
  criado_em timestamptz not null default now()
);
create index webhook_pendentes on public.webhook_envios (proxima_tentativa) where entregue_em is null;;
