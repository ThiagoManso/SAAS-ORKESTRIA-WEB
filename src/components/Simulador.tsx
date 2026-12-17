import { useMemo, useState } from 'react';
import { Info, Building2 } from 'lucide-react';
import { LINKS } from '../config';

// Regras da simulação. Para mudar valores, edite só este bloco.
// O motorista de IVECO recebe BASE até KM_INCLUSOS; acima disso, KM_ADICIONAL por km.
// Os outros veículos multiplicam base e km adicional pelo fator.
// Simulação só para o motorista. Empresas contratantes falam direto com vendas.
export const REGRAS = { BASE: 500, KM_INCLUSOS: 100, KM_ADICIONAL: 3.5 };

const VEICULOS = [
  { id: 'moto', n: 'Moto', f: 0.3, c: 35, p: 6.3 },
  { id: 'carro', n: 'Carro de passeio', f: 0.45, c: 12, p: 6.3 },
  { id: 'fiorino', n: 'Fiorino / utilitário leve', f: 0.6, c: 10, p: 6.3 },
  { id: 'iveco', n: 'IVECO Daily / van', f: 1, c: 8, p: 6.1 },
  { id: 'vuc', n: 'VUC', f: 1.37, c: 6, p: 6.1 },
  { id: '34', n: 'Caminhão 3/4', f: 1.55, c: 5, p: 6.1 },
  { id: 'toco', n: 'Toco', f: 1.8, c: 4, p: 6.1 },
  { id: 'truck', n: 'Truck', f: 2.2, c: 3, p: 6.1 },
  { id: 'carreta', n: 'Carreta', f: 3, c: 2.2, p: 6.1 },
];

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const n0 = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const num = (v: string, d = 0) => { const x = parseFloat(v.replace(',', '.')); return Number.isFinite(x) ? x : d; };

export default function Simulador() {
  const [veic, setVeic] = useState('iveco');
  const [km, setKm] = useState('180');
  const [dias, setDias] = useState('22');
  const v = VEICULOS.find(x => x.id === veic)!;
  const [cons, setCons] = useState(String(v.c));
  const [comb, setComb] = useState(String(v.p).replace('.', ','));
  const [outros, setOutros] = useState('0');

  const trocaVeic = (id: string) => {
    const nv = VEICULOS.find(x => x.id === id)!;
    setVeic(id); setCons(String(nv.c)); setComb(String(nv.p).replace('.', ','));
  };

  const r = useMemo(() => {
    const k = Math.max(0, num(km)), d = Math.max(1, num(dias, 22));
    const ex = Math.max(0, k - REGRAS.KM_INCLUSOS);
    const base = REGRAS.BASE * v.f, kmx = REGRAS.KM_ADICIONAL * v.f;
    const mot = base + ex * kmx;
    const gasto = (k / Math.max(0.1, num(cons, v.c))) * num(comb) + num(outros);
    return { k, d, ex, base, kmx, mot, gasto, liq: mot - gasto };
  }, [km, dias, cons, comb, outros, v]);

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="grid content-start gap-4 rounded-2xl border border-line bg-paper/60 p-6 md:p-8">
          <label className="field">Tipo de veículo
            <select value={veic} onChange={e => trocaVeic(e.target.value)}>
              {VEICULOS.map(x => <option key={x.id} value={x.id}>{x.n}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="field">Km rodados no dia<input inputMode="numeric" value={km} onChange={e => setKm(e.target.value)} /></label>
            <label className="field">Dias no mês<input inputMode="numeric" value={dias} onChange={e => setDias(e.target.value)} /></label>
          </div>
              <div className="grid grid-cols-2 gap-4">
                <label className="field">Consumo (km/l)<input inputMode="decimal" value={cons} onChange={e => setCons(e.target.value)} /></label>
                <label className="field">Combustível (R$/l)<input inputMode="decimal" value={comb} onChange={e => setComb(e.target.value)} /></label>
              </div>
              <label className="field">Outros custos no dia (pedágio, alimentação…)<input inputMode="decimal" value={outros} onChange={e => setOutros(e.target.value)} /></label>
              <p className="text-sm text-ink-soft">Consumo e preço do combustível vêm com uma média para o veículo. Troque pelos seus números.</p>
        </div>

        <div className="flex flex-col gap-5 rounded-2xl bg-ink p-6 text-paper md:p-8" aria-live="polite">
          <div>
            <p className="text-[#B7C2D3]">Seu ganho líquido estimado no dia</p>
            <p className="mt-1 font-display text-5xl font-bold tracking-tight !text-white md:text-6xl">{brl(r.liq)}</p>
            <p className="mt-2 text-[#B7C2D3]">{brl(r.liq * r.d)} em {n0(r.d)} dias</p>
          </div>
          <dl className="grid gap-3 sm:grid-cols-3">
            {[['Diária bruta', brl(r.mot)], ['Combustível e custos', '− ' + brl(r.gasto)], ['Por km rodado', r.k ? brl(r.liq / r.k) : '–']].map(([a, b]) => (
              <div key={a} className="rounded-xl bg-white/8 p-4 ring-1 ring-white/10">
                <dt className="text-sm text-[#B7C2D3]">{a}</dt>
                <dd className="mt-1 font-display text-xl font-semibold text-white">{b}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-[#B7C2D3]">
            {`${v.n}: ${brl(r.base)} até ${n0(REGRAS.KM_INCLUSOS)} km${r.ex ? ` + ${n0(r.ex)} km × ${brl(r.kmx)}` : ''}, menos combustível e custos que você informou.`}
          </p>
          <div className="mt-auto flex flex-wrap gap-3">
            <a href={LINKS.motorista} className="btn-signal">Quero dirigir com a Orkestria</a>
          </div>
        </div>
      </div>

      <div role="note" className="flex gap-3 rounded-2xl border border-signal/70 bg-signal/15 p-5 text-sm leading-relaxed text-ink">
        <Info size={20} className="mt-0.5 shrink-0" aria-hidden />
        <p>
          <strong>Isto é uma simulação.</strong> Os valores mostrados são estimativas para referência e não são proposta comercial, oferta de
          trabalho, nem garantia de ganho ou de preço. O valor real só é definido depois que a Orkestria OS e o motorista parceiro fecham o acordo por
          escrito, considerando rota, região, volume, tipo de carga, prazos, documentação e demais condições da operação. Combustível e custos
          são estimativas informadas por quem simula.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line p-5">
        <p className="flex items-center gap-3 text-ink-soft"><Building2 size={20} className="shrink-0 text-route" aria-hidden />É uma empresa e quer contratar veículos com motorista? Fale com a gente e montamos a proposta para a sua operação.</p>
        <a href="#cotacao" className="btn-line">Falar com vendas</a>
      </div>
    </div>
  );
}
