import { useEffect, useState } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { Aviso } from '../../components/Shell';
import { supabase, soDigitos } from '../../lib/supabase';

type Faixa = {
  id?: string; servico: string; regiao: string; cep_inicio: number; cep_fim: number;
  peso_min_kg: number; peso_max_kg: number; valor_centavos: number; repasse_centavos: number; ativo: boolean;
};

const cepTxt = (n: number) => String(n).padStart(8, '0').replace(/(\d{5})(\d{3})/, '$1-$2');
const reaisTxt = (c: number) => (c / 100).toFixed(2).replace('.', ',');
const paraCentavos = (v: string) => Math.round(Number(v.replace(/\./g, '').replace(',', '.')) * 100);

export default function TorrePrecos() {
  const [faixas, setFaixas] = useState<(Faixa & { _edit?: Record<string, string> })[]>([]);
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro'; t: string } | null>(null);

  const carregar = () => supabase.from('tabela_precos').select('id, servico, regiao, cep_inicio, cep_fim, peso_min_kg, peso_max_kg, valor_centavos, repasse_centavos, ativo')
    .order('servico').order('cep_inicio').order('peso_min_kg')
    .then(({ data }) => setFaixas(((data as Faixa[]) ?? []).map(f => ({ ...f, _edit: txt(f) }))));
  useEffect(() => { carregar(); }, []);

  function txt(f: Faixa) {
    return {
      regiao: f.regiao, cep_inicio: cepTxt(f.cep_inicio), cep_fim: cepTxt(f.cep_fim),
      peso_min_kg: String(f.peso_min_kg).replace('.', ','), peso_max_kg: String(f.peso_max_kg).replace('.', ','),
      valor: reaisTxt(f.valor_centavos), repasse: reaisTxt(f.repasse_centavos),
    };
  }

  const editar = (i: number, k: string, v: string) => setFaixas(prev => prev.map((f, j) => j === i ? { ...f, _edit: { ...f._edit!, [k]: v } } : f));

  const salvar = async (i: number) => {
    const f = faixas[i], e = f._edit!;
    const linha = {
      servico: f.servico, regiao: e.regiao.trim(), ativo: f.ativo,
      cep_inicio: Number(soDigitos(e.cep_inicio)), cep_fim: Number(soDigitos(e.cep_fim)),
      peso_min_kg: Number(e.peso_min_kg.replace(',', '.')), peso_max_kg: Number(e.peso_max_kg.replace(',', '.')),
      valor_centavos: paraCentavos(e.valor), repasse_centavos: paraCentavos(e.repasse),
    };
    if ([linha.valor_centavos, linha.repasse_centavos, linha.peso_max_kg].some(n => !Number.isFinite(n))) return setMsg({ tom: 'erro', t: 'Confira os números da linha.' });
    const r = f.id ? await supabase.from('tabela_precos').update(linha).eq('id', f.id) : await supabase.from('tabela_precos').insert(linha);
    setMsg(r.error ? { tom: 'erro', t: 'Não foi possível salvar: confira se o peso máximo é maior que o mínimo e o CEP final maior que o inicial.' } : { tom: 'ok', t: 'Faixa salva. Novos pedidos já usam o valor.' });
    if (!r.error) carregar();
  };

  const alternarAtivo = async (f: Faixa) => {
    if (!f.id) return;
    await supabase.from('tabela_precos').update({ ativo: !f.ativo }).eq('id', f.id);
    carregar();
  };

  const remover = async (i: number) => {
    const f = faixas[i];
    if (!f.id) return setFaixas(prev => prev.filter((_, j) => j !== i));
    if (!confirm(`Excluir a faixa ${f.regiao} (${f.peso_min_kg} a ${f.peso_max_kg} kg)?`)) return;
    await supabase.from('tabela_precos').delete().eq('id', f.id);
    carregar();
  };

  const nova = () => {
    const base: Faixa = { servico: 'dia_seguinte', regiao: 'Capital SP', cep_inicio: 1000000, cep_fim: 8499999, peso_min_kg: 30, peso_max_kg: 50, valor_centavos: 0, repasse_centavos: 0, ativo: true };
    setFaixas(prev => [...prev, { ...base, _edit: txt(base) }]);
  };

  const inp = 'input w-full px-2 py-1.5 text-sm';
  return (
    <div className="space-y-4">
      <Aviso>Cada pedido usa a faixa ativa que combina com o CEP de destino e o peso total. O cliente vê só o valor do frete; o repasse ao motorista fica visível apenas para a equipe.</Aviso>
      {msg && <Aviso tom={msg.tom}>{msg.t}</Aviso>}
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Região</th><th>CEP de</th><th>CEP até</th><th>Peso acima de (kg)</th><th>até (kg)</th><th>Frete (R$)</th><th>Repasse (R$)</th><th>Ativa</th><th></th></tr></thead>
          <tbody>
            {faixas.map((f, i) => (
              <tr key={f.id ?? `nova-${i}`}>
                <td className="min-w-40"><input aria-label="Região" className={inp} value={f._edit!.regiao} onChange={e => editar(i, 'regiao', e.target.value)} /></td>
                <td className="min-w-28"><input aria-label="CEP inicial" className={inp} value={f._edit!.cep_inicio} onChange={e => editar(i, 'cep_inicio', e.target.value)} /></td>
                <td className="min-w-28"><input aria-label="CEP final" className={inp} value={f._edit!.cep_fim} onChange={e => editar(i, 'cep_fim', e.target.value)} /></td>
                <td className="min-w-20"><input aria-label="Peso mínimo" className={inp} value={f._edit!.peso_min_kg} onChange={e => editar(i, 'peso_min_kg', e.target.value)} /></td>
                <td className="min-w-20"><input aria-label="Peso máximo" className={inp} value={f._edit!.peso_max_kg} onChange={e => editar(i, 'peso_max_kg', e.target.value)} /></td>
                <td className="min-w-24"><input aria-label="Valor do frete" className={inp} value={f._edit!.valor} onChange={e => editar(i, 'valor', e.target.value)} /></td>
                <td className="min-w-24"><input aria-label="Repasse ao motorista" className={inp} value={f._edit!.repasse} onChange={e => editar(i, 'repasse', e.target.value)} /></td>
                <td><input type="checkbox" aria-label="Faixa ativa" checked={f.ativo} onChange={() => alternarAtivo(f)} disabled={!f.id} /></td>
                <td className="whitespace-nowrap text-right">
                  <button className="btn-line px-2.5 py-1.5" onClick={() => salvar(i)} aria-label="Salvar faixa"><Save size={15} aria-hidden /></button>
                  <button className="btn-ghost px-2.5 py-1.5" onClick={() => remover(i)} aria-label="Excluir faixa"><Trash2 size={15} aria-hidden /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn-line" onClick={nova}><Plus size={16} aria-hidden /> Nova faixa</button>
    </div>
  );
}
