// Monta o plano do dia: busca distâncias reais pelas ruas (OSRM/OpenStreetMap), roda o otimizador e prepara o que vai para o banco.
import { otimizar, matrizReta, CAPACIDADE, type Matriz, type Pedido, type Veiculo } from './otimizador';

export type PedidoR = { id: string; codigo_rastreio: string; cliente_id: string; destinatario_nome: string; logradouro: string; numero: string; bairro: string | null; cep: string; status: string; geo_status: string; lat: number | null; lng: number | null; peso_kg: number; volumes: number };
export type ClienteR = { id: string; nome: string; endereco: string; cep: string; geo_status: string; lat: number | null; lng: number | null };
export type MotoristaR = { id: string; nome: string; telefone: string; veiculo_tipo: string; placa: string | null; base_geo_status: string; lat: number | null; lng: number | null; com_rota_liberada: boolean };
export type ParadaR = { id: string; ordem: number; tipo: 'coleta' | 'entrega'; pedido_id: string | null; cliente_id: string; hora_prevista: string; saida_prevista: string; distancia_m: number; resultado: string; hora_real: string | null; observacao_parada: string | null; codigo_rastreio: string | null; destinatario_nome: string | null; endereco: string; lat: number; lng: number; peso_kg: number | null };
export type RotaR = { id: string; motorista_id: string; status: string; liberada_em: string | null; cor: number; hora_saida: string; veiculo_tipo: string; km_previsto: number; duracao_prevista_min: number; peso_kg: number; volumes: number; entregas: number; repasse_previsto_centavos: number; geometria: [number, number][] | null; aceita_em: string | null; iniciada_em: string | null; concluida_em: string | null; posicao_em: string | null; posicao_lat: number | null; posicao_lng: number | null; paradas: ParadaR[] };
export type Dados = { pedidos: PedidoR[]; clientes: ClienteR[]; motoristas: MotoristaR[]; rotas: RotaR[] };
export type Escolha = { motoristaId: string; capacidadeKg: number; capacidadeVolumes: number };

const OSRM = 'https://router.project-osrm.org';
const espera = (ms: number) => new Promise(r => setTimeout(r, ms));

// Matriz de tempos e distâncias pelas ruas, em blocos de até 100 pontos (limite do servidor público). Sem resposta: linha reta.
export async function matrizRuas(pontos: [number, number][], aviso: (t: string) => void): Promise<{ m: Matriz; fonte: 'ruas' | 'reta' }> {
  const n = pontos.length;
  if (n < 2) return { m: matrizReta(pontos), fonte: 'reta' };
  try {
    const B = 50;
    const dur = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const dist = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    const blocos = Math.ceil(n / B);
    for (let a = 0; a < blocos; a++) for (let b = 0; b < blocos; b++) {
      const ia = [...Array(Math.min(B, n - a * B)).keys()].map(i => i + a * B);
      const ib = a === b ? [] : [...Array(Math.min(B, n - b * B)).keys()].map(i => i + b * B);
      const todos = [...ia, ...ib];
      const coords = todos.map(i => `${pontos[i][1].toFixed(6)},${pontos[i][0].toFixed(6)}`).join(';');
      const destinos = a === b ? ia.map((_, k) => k) : ib.map((_, k) => ia.length + k);
      aviso(`Calculando distâncias pelas ruas (${a * blocos + b + 1} de ${blocos * blocos})…`);
      const url = `${OSRM}/table/v1/driving/${coords}?annotations=duration,distance&sources=${ia.map((_, k) => k).join(';')}&destinations=${destinos.join(';')}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      const j = await r.json();
      if (j.code !== 'Ok') throw new Error(j.code);
      ia.forEach((i, si) => destinos.forEach((dk, di) => { const jdx = todos[dk]; dur[i][jdx] = j.durations[si][di] ?? 0; dist[i][jdx] = j.distances[si][di] ?? 0; }));
      if (blocos > 1) await espera(1100);
    }
    return { m: { dur, dist }, fonte: 'ruas' };
  } catch {
    return { m: matrizReta(pontos), fonte: 'reta' };
  }
}

// Traçado da rota pelas ruas para o mapa (reserva: linhas retas entre as paradas)
export async function tracado(pts: [number, number][]): Promise<[number, number][]> {
  if (pts.length < 2) return pts;
  try {
    const partes: [number, number][] = [];
    for (let i = 0; i < pts.length - 1; i += 89) {
      const trecho = pts.slice(i, i + 90);
      const r = await fetch(`${OSRM}/route/v1/driving/${trecho.map(p => `${p[1].toFixed(6)},${p[0].toFixed(6)}`).join(';')}?overview=simplified&geometries=geojson`, { signal: AbortSignal.timeout(20000) });
      const j = await r.json();
      if (j.code !== 'Ok') throw new Error(j.code);
      partes.push(...(j.routes[0].geometry.coordinates as [number, number][]).map(([lng, lat]) => [Math.round(lat * 1e5) / 1e5, Math.round(lng * 1e5) / 1e5] as [number, number]));
      await espera(1100);
    }
    return partes;
  } catch {
    return pts;
  }
}

export type PlanoSalvar = {
  motorista_id: string; veiculo_tipo: string; km_previsto: number; duracao_prevista_min: number; peso_kg: number; volumes: number; geometria: [number, number][];
  paradas: { tipo: 'coleta' | 'entrega'; pedido_id: string | null; cliente_id: string; ordem: number; hora_prevista: string; saida_prevista: string; distancia_m: number }[];
};

// Planeja: `fixos` (opcional) prende cada pedido a um motorista, para refazer só a ordem depois de mover uma parada.
export async function planejar(o: {
  dados: Dados; escolhas: Escolha[]; saida: Date; pedidos: PedidoR[]; fixos?: Map<string, string>; aviso: (t: string) => void;
}): Promise<{ rotas: PlanoSalvar[]; semRota: { pedido: string; motivo: string }[]; fonte: 'ruas' | 'reta' }> {
  const { dados, escolhas, saida, aviso } = o;
  const pontos: [number, number][] = [];
  const coletas: Record<string, number> = {};
  const clientes = new Map(dados.clientes.map(c => [c.id, c]));
  const semRota: { pedido: string; motivo: string }[] = [];

  const pedidos = o.pedidos.filter(p => {
    if (p.lat == null || p.lng == null) { semRota.push({ pedido: p.id, motivo: 'Endereço sem localização' }); return false; }
    const c = clientes.get(p.cliente_id);
    if (!c || c.lat == null || c.lng == null) { semRota.push({ pedido: p.id, motivo: 'Endereço de coleta do cliente sem localização' }); return false; }
    return true;
  });
  for (const p of pedidos) if (coletas[p.cliente_id] === undefined) { const c = clientes.get(p.cliente_id)!; coletas[p.cliente_id] = pontos.length; pontos.push([c.lat!, c.lng!]); }
  const veiculos: Veiculo[] = escolhas.map(e => {
    const m = dados.motoristas.find(x => x.id === e.motoristaId)!;
    let inicio: number | null = null;
    if (m.lat != null && m.lng != null) { inicio = pontos.length; pontos.push([m.lat, m.lng]); }
    return { id: m.id, tipo: m.veiculo_tipo, capacidadeKg: e.capacidadeKg, capacidadeVolumes: e.capacidadeVolumes, inicio };
  });
  const ps: Pedido[] = pedidos.map(p => { const ponto = pontos.length; pontos.push([p.lat!, p.lng!]); return { id: p.id, cliente: p.cliente_id, ponto, pesoKg: Number(p.peso_kg) || 0.1, volumes: p.volumes || 1 }; });

  const { m, fonte } = await matrizRuas(pontos, aviso);
  aviso('Otimizando as rotas…');
  await espera(30);

  const resultado = o.fixos
    ? (() => {
        // cada motorista com os pedidos que já são dele: só a ordem muda
        const rotas = [], sr = [];
        for (const v of veiculos) {
          const meus = ps.filter(p => o.fixos!.get(p.id) === v.id);
          if (!meus.length) continue;
          const r = otimizar({ matriz: m, veiculos: [v], pedidos: meus, coletas, saidaMs: saida.getTime() });
          rotas.push(...r.rotas); sr.push(...r.semRota);
        }
        return { rotas, semRota: sr };
      })()
    : otimizar({ matriz: m, veiculos, pedidos: ps, coletas, saidaMs: saida.getTime() });
  semRota.push(...resultado.semRota);

  const salvar: PlanoSalvar[] = [];
  for (const r of resultado.rotas) {
    const v = veiculos.find(x => x.id === r.veiculo)!;
    aviso(`Traçando a rota ${salvar.length + 1} de ${resultado.rotas.length} no mapa…`);
    const caminho = [...(v.inicio !== null ? [pontos[v.inicio]] : []), ...r.paradas.map(p => pontos[p.ponto])];
    salvar.push({
      motorista_id: r.veiculo, veiculo_tipo: v.tipo, km_previsto: r.kmPrevisto, duracao_prevista_min: r.duracaoMin, peso_kg: Math.round(r.pesoKg * 100) / 100, volumes: r.volumes,
      geometria: fonte === 'ruas' ? await tracado(caminho) : caminho,
      paradas: r.paradas.map((p, i) => ({
        tipo: p.tipo, pedido_id: p.pedido ?? null, cliente_id: p.cliente, ordem: i + 1,
        hora_prevista: new Date(p.chegadaMs).toISOString(), saida_prevista: new Date(p.saidaMs).toISOString(), distancia_m: Math.round(p.distM),
      })),
    });
  }
  return { rotas: salvar, semRota, fonte };
}

export type Diaria = { veiculo_tipo: string; nome: string; fator: number; capacidade_kg: number; capacidade_volumes: number };
export const capacidadePadrao = (tipo: string, diarias?: Diaria[]) => {
  const d = diarias?.find(x => x.veiculo_tipo === tipo);
  return d ? { kg: Number(d.capacidade_kg), volumes: d.capacidade_volumes } : (CAPACIDADE[tipo] ?? CAPACIDADE.carro);
};
export const CORES = ['#2D9CFF', '#7B5CFF', '#E4572E', '#17A398', '#D4A017', '#C2185B', '#3D5A80', '#6A994E', '#8D6E63', '#00897B'];
