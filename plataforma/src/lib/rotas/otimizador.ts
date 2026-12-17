// Otimizador de rotas da Orkestria: coleta no cliente e saída direta para as entregas.
// Puro TypeScript, sem dependências: roda na Edge Function e nos testes locais.
//
// Passos: 1) reparte os pedidos entre os veículos respeitando peso e volumes (agrupamento por regret);
// 2) ordena cada rota: saída -> coletas -> entregas (vizinho mais próximo + 2-opt + or-opt);
// 3) troca pedidos entre rotas enquanto o tempo total cair; 4) calcula hora prevista de cada parada.

export type Matriz = { dur: number[][]; dist: number[][] }; // segundos e metros entre pontos (índices)

export type Veiculo = {
  id: string; tipo: string;
  capacidadeKg: number; capacidadeVolumes: number;
  inicio: number | null; // índice do ponto de saída (base do motorista) ou null = começa na primeira coleta
};
export type Pedido = { id: string; cliente: string; ponto: number; pesoKg: number; volumes: number };
export type Entrada = {
  matriz: Matriz; veiculos: Veiculo[]; pedidos: Pedido[];
  coletas: Record<string, number>; // cliente -> índice do ponto de coleta
  saidaMs: number; jornadaMin?: number;
};
export type Parada = { tipo: 'coleta' | 'entrega'; ponto: number; cliente: string; pedido?: string; chegadaMs: number; saidaMs: number; distM: number };
export type RotaPlanejada = { veiculo: string; paradas: Parada[]; kmPrevisto: number; duracaoMin: number; pesoKg: number; volumes: number; passouJornada: boolean };
export type Plano = { rotas: RotaPlanejada[]; semRota: { pedido: string; motivo: string }[] };

// Capacidade padrão (a torre usa a da tabela de diárias) e velocidade relativa no trânsito
export const CAPACIDADE: Record<string, { kg: number; volumes: number; fatorTempo: number }> = {
  moto: { kg: 30, volumes: 25, fatorTempo: 0.85 },
  carro: { kg: 200, volumes: 60, fatorTempo: 1 },
  utilitario: { kg: 600, volumes: 120, fatorTempo: 1 },
  van: { kg: 1500, volumes: 250, fatorTempo: 1.05 },
  vuc: { kg: 3000, volumes: 400, fatorTempo: 1.1 },
  tres_quartos: { kg: 4000, volumes: 500, fatorTempo: 1.1 },
  toco: { kg: 6000, volumes: 600, fatorTempo: 1.15 },
  truck: { kg: 12000, volumes: 900, fatorTempo: 1.2 },
  carreta: { kg: 25000, volumes: 1500, fatorTempo: 1.3 },
};
const fatorTempo = (tipo: string) => CAPACIDADE[tipo]?.fatorTempo ?? 1;
const SERVICO_COLETA_S = 10 * 60, SERVICO_COLETA_VOL_S = 30, SERVICO_ENTREGA_S = 4 * 60;

type Rota = { v: Veiculo; pedidos: Pedido[]; seq: number[] /* pontos das entregas na ordem */; coletas: string[] };

export function otimizar(e: Entrada): Plano {
  const { matriz, veiculos } = e;
  const T = (a: number, b: number) => (a === b ? 0 : matriz.dur[a][b]);
  const semRota: Plano['semRota'] = [];

  // Pedido maior que qualquer veículo nunca cabe
  const maiorKg = Math.max(0, ...veiculos.map(v => v.capacidadeKg)), maiorVol = Math.max(0, ...veiculos.map(v => v.capacidadeVolumes));
  const pedidos = e.pedidos.filter(p => {
    if (p.pesoKg > maiorKg || p.volumes > maiorVol) { semRota.push({ pedido: p.id, motivo: 'Maior que a capacidade dos veículos escolhidos' }); return false; }
    if (e.coletas[p.cliente] === undefined) { semRota.push({ pedido: p.id, motivo: 'Endereço de coleta do cliente sem localização' }); return false; }
    return true;
  });
  if (!veiculos.length) return { rotas: [], semRota: [...semRota, ...pedidos.map(p => ({ pedido: p.id, motivo: 'Nenhum motorista escolhido' }))] };

  // ---------- 1. Repartição: sementes afastadas entre si, depois atribuição por regret com capacidade ----------
  const k = Math.min(veiculos.length, Math.max(1, pedidos.length));
  const sementes: number[] = [];
  if (pedidos.length) {
    const coletaMedia = Object.values(e.coletas)[0];
    sementes.push(pedidos.reduce((m, p) => (T(coletaMedia, p.ponto) > T(coletaMedia, m.ponto) ? p : m)).ponto);
    while (sementes.length < k) {
      let melhor = pedidos[0].ponto, md = -1;
      for (const p of pedidos) { const d = Math.min(...sementes.map(s => T(s, p.ponto) + T(p.ponto, s))); if (d > md) { md = d; melhor = p.ponto; } }
      sementes.push(melhor);
    }
  }
  const vs = [...veiculos].sort((a, b) => b.capacidadeKg - a.capacidadeKg).slice(0, k);
  let grupos: Pedido[][] = [];
  for (let iter = 0; iter < 6; iter++) {
    grupos = vs.map(() => []);
    const carga = vs.map(() => ({ kg: 0, vol: 0 }));
    const custo = (p: Pedido, i: number) => T(sementes[i], p.ponto) + T(p.ponto, sementes[i]);
    const ordem = pedidos.map(p => {
      const cs = vs.map((_, i) => custo(p, i)).sort((a, b) => a - b);
      return { p, regret: (cs[1] ?? cs[0]) - cs[0] };
    }).sort((a, b) => b.regret - a.regret);
    for (const { p } of ordem) {
      const op = vs.map((v, i) => ({ i, c: custo(p, i), ok: carga[i].kg + p.pesoKg <= v.capacidadeKg && carga[i].vol + p.volumes <= v.capacidadeVolumes }))
        .filter(x => x.ok).sort((a, b) => a.c - b.c);
      if (!op.length) continue;
      const i = op[0].i; grupos[i].push(p); carga[i].kg += p.pesoKg; carga[i].vol += p.volumes;
    }
    // nova semente = pedido do grupo mais central
    let mudou = false;
    grupos.forEach((g, i) => {
      if (!g.length) return;
      let melhor = sementes[i], mc = Infinity;
      for (const a of g) { let c = 0; for (const b of g) c += T(a.ponto, b.ponto); if (c < mc) { mc = c; melhor = a.ponto; } }
      if (melhor !== sementes[i]) { sementes[i] = melhor; mudou = true; }
    });
    if (!mudou) break;
  }
  const atribuidos = new Set(grupos.flat());
  pedidos.forEach(p => { if (!atribuidos.has(p)) semRota.push({ pedido: p.id, motivo: 'Não coube nos veículos escolhidos (peso ou volumes)' }); });

  // ---------- 2. Sequência dentro da rota ----------
  const rotas: Rota[] = vs.map((v, i) => ({ v, pedidos: grupos[i], seq: [], coletas: [] }));

  const ordenar = (r: Rota) => {
    r.coletas = [...new Set(r.pedidos.map(p => p.cliente))];
    // coletas por vizinho mais próximo a partir da saída
    let atual = r.v.inicio;
    const pend = [...r.coletas]; r.coletas = [];
    while (pend.length) {
      pend.sort((a, b) => (atual === null ? 0 : T(atual, e.coletas[a]) - T(atual, e.coletas[b])));
      const c = pend.shift()!; r.coletas.push(c); atual = e.coletas[c];
    }
    // entregas por vizinho mais próximo a partir da última coleta
    const pts = r.pedidos.map(p => p.ponto);
    const seq: number[] = [];
    const resto = [...pts];
    let de = atual ?? (resto[0] ?? 0);
    while (resto.length) {
      let bi = 0; for (let i = 1; i < resto.length; i++) if (T(de, resto[i]) < T(de, resto[bi])) bi = i;
      de = resto[bi]; seq.push(de); resto.splice(bi, 1);
    }
    r.seq = melhorar(seq, atual);
  };

  // 2-opt e or-opt num caminho aberto que começa em `ini`
  const custoCaminho = (seq: number[], ini: number | null) => { let c = 0, a = ini; for (const p of seq) { if (a !== null) c += T(a, p); a = p; } return c; };
  const melhorar = (seq: number[], ini: number | null) => {
    let s = [...seq], melhorou = true, rodadas = 0;
    while (melhorou && rodadas++ < 50) {
      melhorou = false;
      for (let i = 0; i < s.length - 1; i++) for (let j = i + 1; j < s.length; j++) {
        const n = [...s.slice(0, i), ...s.slice(i, j + 1).reverse(), ...s.slice(j + 1)];
        if (custoCaminho(n, ini) + 1 < custoCaminho(s, ini)) { s = n; melhorou = true; }
      }
      for (let tam = 1; tam <= 3; tam++) for (let i = 0; i + tam <= s.length; i++) {
        const bloco = s.slice(i, i + tam), sem = [...s.slice(0, i), ...s.slice(i + tam)];
        for (let j = 0; j <= sem.length; j++) {
          if (j === i) continue;
          const n = [...sem.slice(0, j), ...bloco, ...sem.slice(j)];
          if (custoCaminho(n, ini) + 1 < custoCaminho(s, ini)) { s = n; melhorou = true; break; }
        }
      }
    }
    return s;
  };

  const tempoRota = (r: Rota) => {
    if (!r.pedidos.length) return 0;
    const fator = fatorTempo(r.v.tipo);
    let t = 0, a = r.v.inicio;
    for (const c of r.coletas) {
      const p = e.coletas[c]; if (a !== null) t += T(a, p) * fator;
      t += SERVICO_COLETA_S + r.pedidos.filter(x => x.cliente === c).reduce((s, x) => s + x.volumes, 0) * SERVICO_COLETA_VOL_S; a = p;
    }
    t += custoCaminho(r.seq, a) * fator + r.seq.length * SERVICO_ENTREGA_S;
    return t;
  };

  rotas.forEach(ordenar);

  // ---------- 3. Troca de pedidos entre rotas (custo incremental: tirar daqui, inserir no melhor ponto de lá) ----------
  const pesoDe = (r: Rota) => r.pedidos.reduce((s, x) => s + x.pesoKg, 0);
  const volDe = (r: Rota) => r.pedidos.reduce((s, x) => s + x.volumes, 0);
  const ultimaColeta = (r: Rota) => (r.coletas.length ? e.coletas[r.coletas[r.coletas.length - 1]] : r.v.inicio);
  for (let passada = 0; passada < 6; passada++) {
    let trocou = false;
    for (const ra of rotas) {
      for (const p of [...ra.pedidos]) {
        const i = ra.seq.indexOf(p.ponto);
        if (i < 0) continue;
        const ant = i === 0 ? ultimaColeta(ra) : ra.seq[i - 1], prox = ra.seq[i + 1];
        let ganho = (ant !== null ? T(ant, p.ponto) : 0) + (prox !== undefined ? T(p.ponto, prox) - (ant !== null ? T(ant, prox) : 0) : 0) + SERVICO_ENTREGA_S;
        if (!ra.pedidos.some(x => x !== p && x.cliente === p.cliente)) ganho += SERVICO_COLETA_S; // a coleta some junto
        let melhor: { rb: Rota; pos: number; custo: number } | null = null;
        for (const rb of rotas) {
          if (rb === ra || pesoDe(rb) + p.pesoKg > rb.v.capacidadeKg || volDe(rb) + p.volumes > rb.v.capacidadeVolumes) continue;
          let extra = SERVICO_ENTREGA_S;
          const temColeta = rb.coletas.includes(p.cliente);
          const ini = ultimaColeta(rb);
          if (!temColeta) extra += SERVICO_COLETA_S + (ini !== null ? T(ini, e.coletas[p.cliente]) : 0) + (rb.seq.length ? T(e.coletas[p.cliente], rb.seq[0]) - (ini !== null ? T(ini, rb.seq[0]) : 0) : 0);
          const partida = temColeta ? ini : e.coletas[p.cliente];
          for (let pos = 0; pos <= rb.seq.length; pos++) {
            const a2 = pos === 0 ? partida : rb.seq[pos - 1], b2 = rb.seq[pos];
            const c = extra + (a2 !== null ? T(a2, p.ponto) : 0) + (b2 !== undefined ? T(p.ponto, b2) - (a2 !== null && pos > 0 ? T(a2, b2) : 0) : 0);
            if (!melhor || c < melhor.custo) melhor = { rb, pos, custo: c };
          }
        }
        if (melhor && melhor.custo < ganho - 60) {
          ra.pedidos = ra.pedidos.filter(x => x !== p); ra.seq.splice(i, 1);
          ra.coletas = [...new Set(ra.pedidos.map(x => x.cliente))].filter(c => ra.coletas.includes(c));
          melhor.rb.pedidos.push(p); melhor.rb.seq.splice(melhor.pos, 0, p.ponto);
          if (!melhor.rb.coletas.includes(p.cliente)) melhor.rb.coletas.push(p.cliente);
          trocou = true;
        }
      }
    }
    rotas.forEach(ordenar);
    if (!trocou) break;
  }

  // ---------- 4. Jornada: corta as últimas entregas de quem passaria do limite e tenta encaixá-las em outra rota ----------
  const jornadaS = (e.jornadaMin ?? 540) * 60;
  const cortados: Pedido[] = [];
  for (const r of rotas) {
    while (r.seq.length && tempoRota(r) > jornadaS) {
      const pt = r.seq.pop()!; const p = r.pedidos.find(x => x.ponto === pt)!;
      r.pedidos = r.pedidos.filter(x => x !== p); cortados.push(p);
      if (!r.pedidos.some(x => x.cliente === p.cliente)) r.coletas = r.coletas.filter(c => c !== p.cliente);
    }
  }
  for (const p of cortados) {
    let melhor: { r: Rota; t: number } | null = null;
    for (const r of rotas) {
      if (pesoDe(r) + p.pesoKg > r.v.capacidadeKg || volDe(r) + p.volumes > r.v.capacidadeVolumes) continue;
      const teste: Rota = { ...r, pedidos: [...r.pedidos, p] }; ordenar(teste);
      const t = tempoRota(teste);
      if (t <= jornadaS && (!melhor || t - tempoRota(r) < melhor.t)) melhor = { r, t: t - tempoRota(r) };
    }
    if (melhor) { melhor.r.pedidos.push(p); ordenar(melhor.r); }
    else semRota.push({ pedido: p.id, motivo: `Passaria da jornada de ${Math.round(jornadaS / 3600)} h` });
  }

  // ---------- 5. Horários ----------
  const planejadas: RotaPlanejada[] = rotas.filter(r => r.pedidos.length).map(r => {
    const fator = fatorTempo(r.v.tipo);
    const paradas: Parada[] = [];
    let t = e.saidaMs, a = r.v.inicio, km = 0;
    const porCliente = (c: string) => r.pedidos.filter(p => p.cliente === c).reduce((s, p) => s + p.volumes, 0);
    for (const c of r.coletas) {
      const p = e.coletas[c];
      const d = a === null ? 0 : matriz.dist[a][p]; km += d;
      if (a !== null) t += T(a, p) * fator * 1000;
      const chegada = t; t += (SERVICO_COLETA_S + porCliente(c) * SERVICO_COLETA_VOL_S) * 1000;
      paradas.push({ tipo: 'coleta', ponto: p, cliente: c, chegadaMs: chegada, saidaMs: t, distM: d }); a = p;
    }
    const restantes = [...r.pedidos];
    for (const pt of r.seq) {
      const i = restantes.findIndex(x => x.ponto === pt); const ped = restantes.splice(i, 1)[0];
      const d = a === null ? 0 : (a === pt ? 0 : matriz.dist[a][pt]); km += d;
      if (a !== null) t += T(a, pt) * fator * 1000;
      const chegada = t; t += SERVICO_ENTREGA_S * 1000;
      paradas.push({ tipo: 'entrega', ponto: pt, cliente: ped.cliente, pedido: ped.id, chegadaMs: chegada, saidaMs: t, distM: d }); a = pt;
    }
    const duracaoMin = Math.round((t - e.saidaMs) / 60000);
    return {
      veiculo: r.v.id, paradas, kmPrevisto: Math.round(km / 100) / 10, duracaoMin,
      pesoKg: r.pedidos.reduce((s, p) => s + p.pesoKg, 0), volumes: r.pedidos.reduce((s, p) => s + p.volumes, 0),
      passouJornada: duracaoMin * 60 > jornadaS,
    };
  });
  return { rotas: planejadas, semRota };
}

// Distância em linha reta (reserva quando o serviço de ruas não responde): +35% para virar distância de rua, 20 km/h na cidade.
export function matrizReta(pontos: [number, number][]): Matriz {
  const R = 6371000, rad = Math.PI / 180;
  const dist = pontos.map(([la1, lo1]) => pontos.map(([la2, lo2]) => {
    const dLa = (la2 - la1) * rad, dLo = (lo2 - lo1) * rad;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin(dLo / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h)) * 1.35;
  }));
  return { dist, dur: dist.map(l => l.map(d => d / (20 / 3.6))) };
}
