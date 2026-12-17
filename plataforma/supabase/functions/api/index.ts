// Orkestria OS — API pública v1
// Base: https://orkestria-plataforma.vercel.app/api/v1   (repassa para esta Edge Function)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { gerarEtiquetasPdf } from './etiqueta.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const BASE_PUBLICA = 'https://orkestria-plataforma.vercel.app';
const MAX_LOTE = 100;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-api-key, content-type, idempotency-key',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

class ErroApi extends Error {
  constructor(public status: number, public codigo: string, mensagem: string, public detalhes?: unknown) { super(mensagem); }
}

const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const so = (v: unknown) => String(v ?? '').replace(/\D/g, '');
const txt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const cepCoberto = (c: string) => { const n = Number(c); return c.length === 8 && ((n >= 1000000 && n <= 5999999) || (n >= 8000000 && n <= 8499999)); };

async function sha256(s: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

type Conta = { cliente_id: string; teste: boolean };

async function autenticar(req: Request): Promise<Conta> {
  const bruto = req.headers.get('x-api-key') ?? (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!bruto.startsWith('ork_')) throw new ErroApi(401, 'nao_autenticado', 'Envie sua chave no cabeçalho Authorization: Bearer ork_live_... ou ork_test_...');
  const { data } = await db.from('api_chaves').select('id, cliente_id, ambiente, revogada_em, clientes(ativo)').eq('hash', await sha256(bruto)).maybeSingle();
  // deno-lint-ignore no-explicit-any
  const ch = data as any;
  if (!ch || ch.revogada_em) throw new ErroApi(401, 'chave_invalida', 'Chave inválida ou revogada.');
  if (ch.clientes && ch.clientes.ativo === false) throw new ErroApi(403, 'conta_inativa', 'Conta inativa. Fale com a Orkestria.');
  db.from('api_chaves').update({ usado_em: new Date().toISOString() }).eq('id', ch.id).then(() => {});
  return { cliente_id: ch.cliente_id, teste: ch.ambiente === 'teste' };
}

async function corpo(req: Request) {
  try { return await req.json(); } catch { throw new ErroApi(400, 'json_invalido', 'O corpo da requisição precisa ser JSON válido.'); }
}

// ---------- Pedido: validação e criação ----------
type EntradaPedido = {
  referencia?: string; servico?: string; observacao?: string; valor_nota?: number;
  destinatario?: { nome?: string; telefone?: string; email?: string };
  endereco?: { cep?: string; rua?: string; numero?: string; complemento?: string; bairro?: string };
  volumes?: { peso_kg?: number; altura_cm?: number; largura_cm?: number; comprimento_cm?: number }[];
};

async function buscarCep(cep: string) {
  try {
    const r = await fetch(`https://viacep.com.br/ws/${cep}/json/`, { signal: AbortSignal.timeout(4000) });
    const j = await r.json();
    return j.erro ? null : { rua: j.logradouro as string, bairro: j.bairro as string };
  } catch { return null; }
}

async function validar(e: EntradaPedido) {
  const erros: string[] = [];
  const cep = so(e.endereco?.cep);
  if (!txt(e.destinatario?.nome)) erros.push('destinatario.nome é obrigatório');
  if (cep.length !== 8) erros.push('endereco.cep precisa ter 8 dígitos');
  else if (!cepCoberto(cep)) erros.push('endereco.cep fora da área de cobertura (capital de SP)');
  if (!txt(e.endereco?.numero)) erros.push('endereco.numero é obrigatório');
  if (e.servico && e.servico !== 'dia_seguinte') erros.push('servico disponível: dia_seguinte');
  if (e.valor_nota !== undefined && e.valor_nota !== null && !(Number(e.valor_nota) >= 0)) erros.push('valor_nota precisa ser um número em reais, maior ou igual a zero');
  if (!Array.isArray(e.volumes) || e.volumes.length === 0) erros.push('volumes precisa ter ao menos 1 item');
  else if (e.volumes.length > 50) erros.push('máximo de 50 volumes por pedido');
  else e.volumes.forEach((v, i) => { if (!(Number(v.peso_kg) > 0)) erros.push(`volumes[${i}].peso_kg precisa ser maior que zero`); });
  let rua = txt(e.endereco?.rua), bairro = txt(e.endereco?.bairro);
  if (!erros.length && (!rua || !bairro)) {
    const end = await buscarCep(cep);
    rua = rua || txt(end?.rua); bairro = bairro || txt(end?.bairro);
    if (!rua) erros.push('endereco.rua é obrigatória (não encontramos pelo CEP)');
  }
  return { erros, cep, rua, bairro };
}

async function criarPedido(conta: Conta, e: EntradaPedido) {
  const v = await validar(e);
  if (v.erros.length) throw new ErroApi(422, 'dados_invalidos', 'Há campos inválidos no pedido.', v.erros);
  const { data: ped, error } = await db.from('pedidos').insert({
    cliente_id: conta.cliente_id, teste: conta.teste,
    referencia_cliente: txt(e.referencia), servico: 'dia_seguinte',
    destinatario_nome: txt(e.destinatario?.nome), destinatario_telefone: txt(so(e.destinatario?.telefone)),
    destinatario_email: txt(e.destinatario?.email), cep: v.cep, logradouro: v.rua, numero: txt(e.endereco?.numero),
    complemento: txt(e.endereco?.complemento), bairro: v.bairro, observacao: txt(e.observacao),
    valor_nota_centavos: e.valor_nota != null && Number(e.valor_nota) > 0 ? Math.round(Number(e.valor_nota) * 100) : null,
  }).select('id').single();
  if (error) {
    if (error.message.includes('pedidos_ref_cliente')) throw new ErroApi(409, 'referencia_duplicada', `Já existe pedido com a referência "${e.referencia}".`);
    throw new ErroApi(400, 'nao_criado', 'Não foi possível criar o pedido.');
  }
  const { error: ev } = await db.from('volumes').insert(e.volumes!.map(x => ({
    pedido_id: ped.id, peso_kg: Number(x.peso_kg),
    altura_cm: x.altura_cm ?? null, largura_cm: x.largura_cm ?? null, comprimento_cm: x.comprimento_cm ?? null,
  })));
  if (ev) { await db.from('pedidos').delete().eq('id', ped.id); throw new ErroApi(400, 'nao_criado', 'Não foi possível registrar os volumes.'); }
  return await lerPedido(conta, ped.id);
}

const CAMPOS = 'id, codigo_rastreio, referencia_cliente, servico, status, teste, destinatario_nome, destinatario_telefone, destinatario_email, cep, logradouro, numero, complemento, bairro, cidade, uf, peso_total_kg, valor_centavos, frete_centavos, ad_valorem_centavos, gris_centavos, icms_centavos, valor_nota_centavos, prazo_dias, regiao, observacao, criado_em, atualizado_em, entregue_em, volumes(codigo_barras, peso_kg)';

// deno-lint-ignore no-explicit-any
function formatar(p: any, eventos?: any[]) {
  return {
    id: p.id, codigo_rastreio: p.codigo_rastreio, referencia: p.referencia_cliente, status: p.status, servico: p.servico, teste: p.teste,
    valor_centavos: p.valor_centavos, peso_total_kg: Number(p.peso_total_kg),
    preco: { frete_centavos: p.frete_centavos, ad_valorem_centavos: p.ad_valorem_centavos, gris_centavos: p.gris_centavos, icms_centavos: p.icms_centavos, valor_nota_centavos: p.valor_nota_centavos },
    regiao: p.regiao, prazo_dias: p.prazo_dias,
    destinatario: { nome: p.destinatario_nome, telefone: p.destinatario_telefone, email: p.destinatario_email },
    endereco: { cep: p.cep, rua: p.logradouro, numero: p.numero, complemento: p.complemento, bairro: p.bairro, cidade: p.cidade, uf: p.uf },
    // deno-lint-ignore no-explicit-any
    volumes: (p.volumes ?? []).map((v: any) => ({ codigo_barras: v.codigo_barras, peso_kg: Number(v.peso_kg) })).sort((a: any, b: any) => a.codigo_barras.localeCompare(b.codigo_barras)),
    rastreio_url: `${BASE_PUBLICA}/r/${p.codigo_rastreio}`,
    etiqueta_url: `${BASE_PUBLICA}/api/v1/pedidos/${p.id}/etiqueta`,
    criado_em: p.criado_em, atualizado_em: p.atualizado_em, entregue_em: p.entregue_em,
    ...(eventos ? { eventos: eventos.map(x => ({ status: x.status, ocorrido_em: x.ocorrido_em, observacao: x.observacao })) } : {}),
  };
}

async function acharPedido(conta: Conta, idOuCodigo: string) {
  const col = /^[0-9a-f-]{36}$/i.test(idOuCodigo) ? 'id' : 'codigo_rastreio';
  const { data } = await db.from('pedidos').select(CAMPOS).eq(col, col === 'id' ? idOuCodigo : idOuCodigo.toUpperCase()).eq('cliente_id', conta.cliente_id).maybeSingle();
  if (!data) throw new ErroApi(404, 'nao_encontrado', 'Pedido não encontrado.');
  return data;
}

async function lerPedido(conta: Conta, id: string, comEventos = false) {
  const p = await acharPedido(conta, id);
  if (!comEventos) return formatar(p);
  const { data: ev } = await db.from('eventos').select('status, ocorrido_em, observacao').eq('pedido_id', p.id).order('ocorrido_em');
  return formatar(p, ev ?? []);
}

// ---------- Rotas ----------
async function rotear(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const caminho = url.pathname.replace(/^.*?\/api(?=\/v1)/, '').replace(/\/+$/, '');
  const partes = caminho.split('/').filter(Boolean); // ['v1', ...]
  const m = req.method;
  if (partes[0] !== 'v1') throw new ErroApi(404, 'rota_inexistente', 'Use o prefixo /v1. Documentação: ' + BASE_PUBLICA + '/desenvolvedores');

  // Público
  if (m === 'GET' && partes[1] === 'rastreio' && partes[2]) {
    const { data } = await db.rpc('rastrear', { p_codigo: partes[2] });
    if (!data) throw new ErroApi(404, 'nao_encontrado', 'Código de rastreio não encontrado.');
    return json(data);
  }
  if (m === 'GET' && partes.length === 1) return json({ api: 'Orkestria OS', versao: 'v1', documentacao: `${BASE_PUBLICA}/desenvolvedores` });

  const conta = await autenticar(req);

  if (m === 'POST' && partes[1] === 'cotacoes' && partes.length === 2) {
    const b = await corpo(req);
    const { data } = await db.rpc('cotar', { p_cep: so(b.cep), p_peso_kg: Number(b.peso_kg), p_servico: 'dia_seguinte', p_valor_nota: b.valor_nota != null ? Number(b.valor_nota) : null });
    return json(data);
  }

  if (partes[1] === 'pedidos') {
    if (m === 'POST' && partes.length === 2) return json(await criarPedido(conta, await corpo(req)), 201);

    if (m === 'POST' && partes[2] === 'lote' && partes.length === 3) {
      const b = await corpo(req);
      if (!Array.isArray(b.pedidos) || !b.pedidos.length) throw new ErroApi(422, 'dados_invalidos', 'Envie { "pedidos": [ ... ] }.');
      if (b.pedidos.length > MAX_LOTE) throw new ErroApi(422, 'lote_grande', `Máximo de ${MAX_LOTE} pedidos por lote.`);
      const resultados = [];
      for (const [i, e] of b.pedidos.entries()) {
        try { resultados.push({ indice: i, ok: true, pedido: await criarPedido(conta, e) }); }
        catch (err) {
          const x = err instanceof ErroApi ? err : new ErroApi(500, 'erro_interno', 'Falha inesperada.');
          resultados.push({ indice: i, ok: false, erro: { codigo: x.codigo, mensagem: x.message, detalhes: x.detalhes } });
        }
      }
      const criados = resultados.filter(r => r.ok).length;
      return json({ criados, com_erro: resultados.length - criados, resultados }, criados ? 201 : 422);
    }

    if (m === 'GET' && partes.length === 2) {
      const limite = Math.min(Number(url.searchParams.get('limite')) || 50, 200);
      let q = db.from('pedidos').select(CAMPOS).eq('cliente_id', conta.cliente_id).eq('teste', conta.teste).order('criado_em', { ascending: false }).limit(limite);
      const st = url.searchParams.get('status'); if (st) q = q.eq('status', st);
      const desde = url.searchParams.get('desde'); if (desde) q = q.gte('criado_em', desde);
      const ref = url.searchParams.get('referencia'); if (ref) q = q.eq('referencia_cliente', ref);
      const { data } = await q;
      return json({ pedidos: (data ?? []).map(p => formatar(p)) });
    }

    if (partes[2]) {
      if (m === 'GET' && partes.length === 3) return json(await lerPedido(conta, partes[2], true));

      if (m === 'POST' && partes[3] === 'cancelar') {
        const p = await acharPedido(conta, partes[2]);
        if (!['criado', 'aguardando_coleta'].includes(p.status)) throw new ErroApi(409, 'nao_cancelavel', `Pedido com status "${p.status}" não pode mais ser cancelado.`);
        await db.from('pedidos').update({ status: 'cancelado' }).eq('id', p.id);
        return json(await lerPedido(conta, p.id, true));
      }

      if (m === 'GET' && partes[3] === 'etiqueta') {
        // deno-lint-ignore no-explicit-any
        const p: any = await acharPedido(conta, partes[2]);
        const { data: c } = await db.from('clientes').select('razao_social, nome_fantasia, coleta_cep, coleta_logradouro, coleta_numero, coleta_bairro').eq('id', conta.cliente_id).single();
        const pdf = await gerarEtiquetasPdf([{ ...p, volumes: [...p.volumes].sort((a: { codigo_barras: string }, b: { codigo_barras: string }) => a.codigo_barras.localeCompare(b.codigo_barras)) }],
          { nome: c!.nome_fantasia || c!.razao_social, cep: c!.coleta_cep, logradouro: c!.coleta_logradouro, numero: c!.coleta_numero, bairro: c!.coleta_bairro },
          `${BASE_PUBLICA}/r`);
        return new Response(pdf, { headers: { ...CORS, 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="etiqueta-${p.codigo_rastreio}.pdf"` } });
      }
    }
  }

  if (m === 'POST' && partes[1] === 'coletas' && partes.length === 2) {
    const b = await corpo(req);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.data ?? '')) throw new ErroApi(422, 'dados_invalidos', 'Informe "data" no formato AAAA-MM-DD.');
    let q = db.from('pedidos').select('id').eq('cliente_id', conta.cliente_id).eq('teste', conta.teste).eq('status', 'criado');
    if (Array.isArray(b.pedidos) && b.pedidos.length) q = q.in('id', b.pedidos);
    const { data: pend } = await q;
    const ids = (pend ?? []).map(p => p.id);
    if (conta.teste) return json({ teste: true, data: b.data, pedidos: ids.length, mensagem: 'Coleta simulada: no ambiente de teste nenhum motorista é acionado.' }, 201);
    const { data: col, error } = await db.from('coletas').insert({
      cliente_id: conta.cliente_id, data: b.data, janela_inicio: b.janela_inicio ?? null, janela_fim: b.janela_fim ?? null, observacao: txt(b.observacao),
    }).select('id, data, janela_inicio, janela_fim, status').single();
    if (error) throw new ErroApi(400, 'nao_criado', 'Não foi possível agendar a coleta.');
    if (ids.length) await db.from('pedidos').update({ status: 'aguardando_coleta' }).in('id', ids);
    return json({ ...col, pedidos: ids.length }, 201);
  }

  throw new ErroApi(404, 'rota_inexistente', `Rota ${m} ${caminho} não existe. Documentação: ${BASE_PUBLICA}/desenvolvedores`);
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    return await rotear(req);
  } catch (err) {
    if (err instanceof ErroApi) return json({ erro: { codigo: err.codigo, mensagem: err.message, ...(err.detalhes ? { detalhes: err.detalhes } : {}) } }, err.status);
    console.error(err);
    return json({ erro: { codigo: 'erro_interno', mensagem: 'Erro inesperado. Tente de novo em instantes.' } }, 500);
  }
});
