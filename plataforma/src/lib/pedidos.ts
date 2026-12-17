import { supabase, soDigitos } from './supabase';
import type { PedidoEtiqueta, Remetente } from './etiquetas';

export const STATUS: Record<string, { t: string; cor: string }> = {
  criado: { t: 'Criado', cor: 'bg-ink/8 text-ink' },
  aguardando_coleta: { t: 'Aguardando coleta', cor: 'bg-amber-100 text-amber-900' },
  coletado: { t: 'Coletado', cor: 'bg-route/15 text-ink' },
  no_hub: { t: 'No hub', cor: 'bg-route/15 text-ink' },
  em_rota: { t: 'Em rota', cor: 'bg-ia/15 text-ink' },
  entregue: { t: 'Entregue', cor: 'bg-emerald-100 text-emerald-900' },
  ocorrencia: { t: 'Ocorrência', cor: 'bg-red-100 text-red-900' },
  devolvido: { t: 'Devolvido', cor: 'bg-red-100 text-red-900' },
  cancelado: { t: 'Cancelado', cor: 'bg-ink/8 text-ink-soft' },
};

export type NovoPedido = {
  referencia_cliente?: string;
  destinatario_nome: string;
  destinatario_telefone?: string;
  destinatario_email?: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro?: string;
  observacao?: string;
  peso_kg: number;
  volumes: number;
  valor_nota?: number | null; // em reais; usado no ad valorem e no GRIS
};

const limpo = (v?: string) => (v && v.trim() ? v.trim() : null);

// Cria pedidos e volumes. O peso total é dividido igualmente entre os volumes.
export async function criarPedidos(clienteId: string, lista: NovoPedido[]) {
  const linhas = lista.map(p => ({
    cliente_id: clienteId,
    referencia_cliente: limpo(p.referencia_cliente),
    destinatario_nome: p.destinatario_nome.trim(),
    destinatario_telefone: limpo(soDigitos(p.destinatario_telefone ?? '')),
    destinatario_email: limpo(p.destinatario_email),
    cep: soDigitos(p.cep),
    logradouro: p.logradouro.trim(),
    numero: p.numero.trim(),
    complemento: limpo(p.complemento),
    bairro: limpo(p.bairro),
    observacao: limpo(p.observacao),
    valor_nota_centavos: p.valor_nota && p.valor_nota > 0 ? Math.round(p.valor_nota * 100) : null,
  }));
  const { data, error } = await supabase.from('pedidos').insert(linhas).select('id, codigo_rastreio');
  if (error || !data) throw new Error(traduzirErro(error?.message));

  const volumes = data.flatMap((ped, i) => {
    const n = Math.max(1, Math.floor(lista[i].volumes || 1));
    const peso = Math.round((lista[i].peso_kg / n) * 1000) / 1000;
    return Array.from({ length: n }, () => ({ pedido_id: ped.id, peso_kg: peso }));
  });
  const v = await supabase.from('volumes').insert(volumes);
  if (v.error) throw new Error(traduzirErro(v.error.message));
  return data as { id: string; codigo_rastreio: string }[];
}

export function traduzirErro(msg?: string) {
  if (!msg) return 'Não foi possível salvar. Tente de novo.';
  if (msg.includes('fora da área')) return 'Há CEP fora da área de cobertura (capital de SP).';
  if (msg.includes('pedidos_ref_cliente')) return 'Já existe pedido com essa referência.';
  if (msg.includes('peso_kg')) return 'O peso precisa ser maior que zero.';
  return 'Não foi possível salvar. Confira os dados e tente de novo.';
}

// Busca pedidos com volumes e o remetente para gerar etiquetas.
export async function dadosEtiquetas(ids: string[]): Promise<{ pedidos: PedidoEtiqueta[]; remetente: Remetente }> {
  const { data } = await supabase.from('pedidos')
    .select('codigo_rastreio, referencia_cliente, destinatario_nome, destinatario_telefone, cep, logradouro, numero, complemento, bairro, cidade, uf, servico, cliente_id, volumes(codigo_barras, peso_kg)')
    .in('id', ids)
    .order('criado_em');
  const pedidos = (data ?? []) as unknown as (PedidoEtiqueta & { cliente_id: string })[];
  const { data: c } = await supabase.from('clientes')
    .select('razao_social, nome_fantasia, coleta_cep, coleta_logradouro, coleta_numero, coleta_bairro')
    .eq('id', pedidos[0]?.cliente_id).maybeSingle();
  return {
    pedidos: pedidos.map(p => ({ ...p, volumes: [...p.volumes].sort((a, b) => a.codigo_barras.localeCompare(b.codigo_barras)) })),
    remetente: {
      nome: c?.nome_fantasia || c?.razao_social || '',
      cep: c?.coleta_cep ?? '', logradouro: c?.coleta_logradouro ?? '', numero: c?.coleta_numero ?? '', bairro: c?.coleta_bairro ?? null,
    },
  };
}
