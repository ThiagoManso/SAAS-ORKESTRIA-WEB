import { useCallback, useEffect, useMemo, useState } from 'react';
import { Save, AlertTriangle } from 'lucide-react';
import { Aviso } from '../../components/Shell';
import { supabase, reais } from '../../lib/supabase';

type Linha = { id: string; regiao: string; cep_inicio: number; cep_fim: number; peso_min_kg: number; peso_max_kg: number; valor_centavos: number; prazo_dias: number; servico: string };
type Param = {
  ad_valorem_pct: number; gris_pct: number; peso_tabela_max_kg: number; kg_adicional_centavos: number; icms_pct: number; icms_a_revisar: boolean;
  diaria_base_centavos: number; diaria_km_inclusos: number; diaria_km_adicional_centavos: number;
};
type Diaria = { veiculo_tipo: string; nome: string; fator: number; capacidade_kg: number; capacidade_volumes: number; cnh_minima: string; ordem: number };

const cep = (n: number) => String(n).padStart(8, '0').replace(/(\d{5})(\d{3})/, '$1-$2');
const kg = (n: number) => Number(n).toLocaleString('pt-BR');
const txtReais = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const centavos = (v: string) => Math.round(Number(v.replace(/\./g, '').replace(',', '.')) * 100);
const num = (v: string) => Number(v.replace(',', '.'));

export default function TorrePrecos() {
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [param, setParam] = useState<Param | null>(null);
  const [diarias, setDiarias] = useState<Diaria[]>([]);
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro'; t: string } | null>(null);

  const carregar = useCallback(async () => {
    const [l, p, d] = await Promise.all([
      supabase.from('tabela_precos').select('id, regiao, cep_inicio, cep_fim, peso_min_kg, peso_max_kg, valor_centavos, prazo_dias, servico').eq('ativo', true).order('cep_inicio').order('peso_min_kg'),
      supabase.from('parametros_operacao').select('*').single(),
      supabase.from('diarias_veiculo').select('*').order('ordem'),
    ]);
    setLinhas((l.data as Linha[]) ?? []); setParam(p.data as Param); setDiarias((d.data as Diaria[]) ?? []);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const aviso = (tom: 'ok' | 'erro', t: string) => { setMsg({ tom, t }); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  return (
    <div className="grid gap-6">
      {msg && <Aviso tom={msg.tom}>{msg.t}</Aviso>}
      {param?.icms_a_revisar && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden />
          ICMS a revisar: ainda não está definido se o ICMS de 12% da tabela do parceiro já está nos preços. Hoje o sistema cobra ICMS de {String(param.icms_pct).replace('.', ',')}%.
        </div>
      )}
      <Frete linhas={linhas} salvo={async t => { await carregar(); aviso('ok', t); }} erro={t => aviso('erro', t)} />
      <Regioes linhas={linhas} salvo={async t => { await carregar(); aviso('ok', t); }} erro={t => aviso('erro', t)} />
      {param && <Taxas param={param} salvo={async t => { await carregar(); aviso('ok', t); }} erro={t => aviso('erro', t)} />}
      {param && <Diarias param={param} diarias={diarias} salvo={async t => { await carregar(); aviso('ok', t); }} erro={t => aviso('erro', t)} />}
    </div>
  );
}

type Props = { salvo: (t: string) => Promise<void>; erro: (t: string) => void };

// ---------- Frete: faixas de peso × regiões ----------
function Frete({ linhas, salvo, erro }: { linhas: Linha[] } & Props) {
  const regioes = useMemo(() => [...new Set(linhas.map(l => l.regiao))].sort(), [linhas]);
  const faixas = useMemo(() => {
    const m = new Map<string, { min: number; max: number }>();
    linhas.forEach(l => m.set(`${l.peso_min_kg}-${l.peso_max_kg}`, { min: Number(l.peso_min_kg), max: Number(l.peso_max_kg) }));
    return [...m.values()].sort((a, b) => a.min - b.min);
  }, [linhas]);
  const valor = (r: string, f: { min: number; max: number }) => linhas.find(l => l.regiao === r && Number(l.peso_min_kg) === f.min && Number(l.peso_max_kg) === f.max)?.valor_centavos;
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const chave = (r: string, f: { min: number; max: number }) => `${r}|${f.min}|${f.max}`;
  const mudados = Object.entries(edit).filter(([k, v]) => { const [r, mn, mx] = k.split('|'); return centavos(v) !== valor(r, { min: Number(mn), max: Number(mx) }); });

  const salvar = async () => {
    setSalvando(true);
    for (const [k, v] of mudados) {
      const [r, mn, mx] = k.split('|'); const c = centavos(v);
      if (!(c > 0)) { setSalvando(false); return erro(`Valor inválido em ${r}, ${kg(Number(mn))} a ${kg(Number(mx))} kg.`); }
      const { error } = await supabase.from('tabela_precos').update({ valor_centavos: c }).eq('regiao', r).eq('peso_min_kg', Number(mn)).eq('peso_max_kg', Number(mx));
      if (error) { setSalvando(false); return erro('Não foi possível salvar a tabela.'); }
    }
    setSalvando(false); setEdit({});
    await salvo(`${mudados.length} preço(s) atualizado(s). Valem para os próximos pedidos e cotações.`);
  };

  return (
    <section className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">Frete por pedido</h3>
          <p className="text-sm text-ink-soft">Valor em R$ pelo peso total do pedido e pela região do CEP de entrega. Igual à tabela enviada aos clientes.</p>
        </div>
        <button className="btn-signal" disabled={!mudados.length || salvando} onClick={salvar}><Save size={16} aria-hidden /> Salvar {mudados.length || ''} alteração(ões)</button>
      </div>
      <div className="mt-4 max-h-[520px] overflow-auto">
        <table className="tbl">
          <thead className="sticky top-0 bg-white"><tr><th>Peso (kg)</th>{regioes.map(r => <th key={r} className="text-right">{r}</th>)}</tr></thead>
          <tbody>
            {faixas.map(f => (
              <tr key={`${f.min}-${f.max}`}>
                <td className="whitespace-nowrap text-sm">{kg(f.min)} a {kg(f.max)}</td>
                {regioes.map(r => {
                  const k = chave(r, f), v = valor(r, f);
                  return (
                    <td key={r} className="text-right">
                      <input className={`input !w-24 !py-1 text-right text-sm ${edit[k] !== undefined && centavos(edit[k]) !== v ? '!border-route' : ''}`} inputMode="decimal"
                        aria-label={`${r}, ${kg(f.min)} a ${kg(f.max)} kg`} value={edit[k] ?? (v != null ? txtReais(v) : '')} onChange={e => setEdit({ ...edit, [k]: e.target.value })} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ---------- Regiões e prazos ----------
function Regioes({ linhas, salvo, erro }: { linhas: Linha[] } & Props) {
  const faixasCep = useMemo(() => {
    const m = new Map<string, { regiao: string; ini: number; fim: number; prazo: number }>();
    linhas.forEach(l => m.set(`${l.cep_inicio}-${l.cep_fim}`, { regiao: l.regiao, ini: l.cep_inicio, fim: l.cep_fim, prazo: l.prazo_dias }));
    return [...m.values()].sort((a, b) => a.ini - b.ini);
  }, [linhas]);
  const mudarPrazo = async (ini: number, fim: number, prazo: number) => {
    if (!(prazo >= 1 && prazo <= 10)) return erro('Prazo entre 1 e 10 dias úteis.');
    const { error } = await supabase.from('tabela_precos').update({ prazo_dias: prazo }).eq('cep_inicio', ini).eq('cep_fim', fim);
    if (error) return erro('Não foi possível salvar o prazo.');
    await salvo(`Prazo de ${cep(ini)} a ${cep(fim)}: ${prazo} dia(s) útil(eis).`);
  };
  return (
    <section className="card p-5">
      <h3 className="text-lg font-semibold">Regiões e prazos</h3>
      <p className="text-sm text-ink-soft">Só são atendidos os CEPs da cidade de São Paulo (01000-000 a 05999-999 e 08000-000 a 08499-999), mesmo onde a faixa da região vai além.</p>
      <table className="tbl mt-3">
        <thead><tr><th>CEP inicial</th><th>CEP final</th><th>Região</th><th>Prazo (dias úteis após a coleta)</th></tr></thead>
        <tbody>
          {faixasCep.map(f => (
            <tr key={f.ini}>
              <td className="font-mono text-sm">{cep(f.ini)}</td><td className="font-mono text-sm">{cep(f.fim)}</td><td>{f.regiao}</td>
              <td><select className="input !w-24 !py-1 text-sm" value={f.prazo} onChange={e => mudarPrazo(f.ini, f.fim, Number(e.target.value))} aria-label={`Prazo de ${cep(f.ini)} a ${cep(f.fim)}`}>
                {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
              </select></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ---------- Taxas ----------
function Taxas({ param, salvo, erro }: { param: Param } & Props) {
  const [f, setF] = useState({
    ad: String(param.ad_valorem_pct).replace('.', ','), gris: String(param.gris_pct).replace('.', ','), max: String(param.peso_tabela_max_kg).replace('.', ','),
    kgad: txtReais(param.kg_adicional_centavos), icms: String(param.icms_pct).replace('.', ','), revisar: param.icms_a_revisar,
  });
  const salvar = async () => {
    const dados = { ad_valorem_pct: num(f.ad), gris_pct: num(f.gris), peso_tabela_max_kg: num(f.max), kg_adicional_centavos: centavos(f.kgad), icms_pct: num(f.icms), icms_a_revisar: f.revisar, atualizado_em: new Date().toISOString() };
    if (Object.values(dados).some(v => typeof v === 'number' && !(v >= 0))) return erro('Confira os números das taxas.');
    const { error } = await supabase.from('parametros_operacao').update(dados).eq('id', true);
    if (error) return erro('Não foi possível salvar as taxas.');
    await salvo('Taxas atualizadas. Valem para os próximos pedidos e cotações.');
  };
  return (
    <section className="card p-5">
      <h3 className="text-lg font-semibold">Taxas sobre o pedido</h3>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        <label className="field">Ad valorem (% da nota)<input inputMode="decimal" value={f.ad} onChange={e => setF({ ...f, ad: e.target.value })} /></label>
        <label className="field">GRIS (% da nota)<input inputMode="decimal" value={f.gris} onChange={e => setF({ ...f, gris: e.target.value })} /></label>
        <label className="field">ICMS (% sobre o total)<input inputMode="decimal" value={f.icms} onChange={e => setF({ ...f, icms: e.target.value })} /></label>
        <label className="field">Peso máximo da tabela (kg)<input inputMode="decimal" value={f.max} onChange={e => setF({ ...f, max: e.target.value })} /></label>
        <label className="field">Acima disso, por kg ou fração (R$)<input inputMode="decimal" value={f.kgad} onChange={e => setF({ ...f, kgad: e.target.value })} /></label>
        <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" className="h-4 w-4 accent-route" checked={f.revisar} onChange={e => setF({ ...f, revisar: e.target.checked })} /> ICMS ainda a revisar</label>
      </div>
      <button className="btn-signal mt-4" onClick={salvar}><Save size={16} aria-hidden /> Salvar taxas</button>
    </section>
  );
}

// ---------- Diária do motorista ----------
function Diarias({ param, diarias, salvo, erro }: { param: Param; diarias: Diaria[] } & Props) {
  const [base, setBase] = useState({ valor: txtReais(param.diaria_base_centavos), km: String(param.diaria_km_inclusos), adicional: txtReais(param.diaria_km_adicional_centavos) });
  const [edit, setEdit] = useState<Record<string, Partial<Record<'fator' | 'kg' | 'vol', string>>>>({});
  const diaria = (fator: number, km: number) => Math.round((param.diaria_base_centavos + Math.max(0, km - param.diaria_km_inclusos) * param.diaria_km_adicional_centavos) * fator);

  const salvar = async () => {
    const p = { diaria_base_centavos: centavos(base.valor), diaria_km_inclusos: Number(base.km), diaria_km_adicional_centavos: centavos(base.adicional) };
    if (!(p.diaria_base_centavos > 0) || !(p.diaria_km_inclusos >= 0) || !(p.diaria_km_adicional_centavos >= 0)) return erro('Confira a base da diária.');
    const r = await supabase.from('parametros_operacao').update(p).eq('id', true);
    if (r.error) return erro('Não foi possível salvar a diária.');
    for (const [tipo, e] of Object.entries(edit)) {
      const d = diarias.find(x => x.veiculo_tipo === tipo)!;
      const novo = { fator: e.fator !== undefined ? num(e.fator) : d.fator, capacidade_kg: e.kg !== undefined ? num(e.kg) : d.capacidade_kg, capacidade_volumes: e.vol !== undefined ? Number(e.vol) : d.capacidade_volumes };
      if (!(novo.fator > 0) || !(novo.capacidade_kg > 0) || !(novo.capacidade_volumes > 0)) return erro(`Confira os números de ${d.nome}.`);
      const { error } = await supabase.from('diarias_veiculo').update(novo).eq('veiculo_tipo', tipo);
      if (error) return erro(`Não foi possível salvar ${d.nome}.`);
    }
    setEdit({});
    await salvo('Diária atualizada. Vale para as próximas rotas planejadas. O simulador do site usa valores próprios: avise se ele também deve mudar.');
  };

  return (
    <section className="card p-5">
      <h3 className="text-lg font-semibold">Diária do motorista</h3>
      <p className="text-sm text-ink-soft">O motorista recebe por rota: a base até os km incluídos e um valor por km adicional, os dois multiplicados pelo fator do veículo. A capacidade é o padrão usado ao montar as rotas.</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        <label className="field">Base da diária, fator 1 (R$)<input inputMode="decimal" value={base.valor} onChange={e => setBase({ ...base, valor: e.target.value })} /></label>
        <label className="field">Km incluídos<input inputMode="numeric" value={base.km} onChange={e => setBase({ ...base, km: e.target.value })} /></label>
        <label className="field">Km adicional, fator 1 (R$)<input inputMode="decimal" value={base.adicional} onChange={e => setBase({ ...base, adicional: e.target.value })} /></label>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Veículo</th><th>Fator</th><th>Capacidade (kg)</th><th>Volumes</th><th>CNH</th><th className="text-right">Diária com 100 km</th><th className="text-right">Com 180 km</th></tr></thead>
          <tbody>
            {diarias.map(d => {
              const e = edit[d.veiculo_tipo] ?? {}, fator = e.fator !== undefined ? num(e.fator) : Number(d.fator);
              const campo = (k: 'fator' | 'kg' | 'vol', atual: string, rotulo: string) => (
                <input className="input !w-24 !py-1 text-sm" inputMode="decimal" aria-label={`${rotulo} de ${d.nome}`} value={e[k] ?? atual}
                  onChange={x => setEdit({ ...edit, [d.veiculo_tipo]: { ...e, [k]: x.target.value } })} />
              );
              return (
                <tr key={d.veiculo_tipo}>
                  <td className="font-semibold">{d.nome}</td>
                  <td>{campo('fator', String(d.fator).replace('.', ','), 'Fator')}</td>
                  <td>{campo('kg', String(d.capacidade_kg).replace('.', ','), 'Capacidade')}</td>
                  <td>{campo('vol', String(d.capacidade_volumes), 'Volumes')}</td>
                  <td>{d.cnh_minima}</td>
                  <td className="text-right tabular-nums">{fator > 0 ? reais(diaria(fator, 100)) : '—'}</td>
                  <td className="text-right tabular-nums">{fator > 0 ? reais(diaria(fator, 180)) : '—'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button className="btn-signal mt-4" onClick={salvar}><Save size={16} aria-hidden /> Salvar diária</button>
    </section>
  );
}
