import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import Modal from '../../components/Modal';
import DetalhePedido from '../../components/DetalhePedido';
import { supabase, reais } from '../../lib/supabase';
import { STATUS } from '../../lib/pedidos';

type Linha = { id: string; codigo_rastreio: string; destinatario_nome: string; bairro: string | null; status: string; valor_centavos: number | null; peso_total_kg: number; criado_em: string; clientes: { razao_social: string; nome_fantasia: string | null } | null };

export default function TorrePedidos() {
  const [lista, setLista] = useState<Linha[] | null>(null);
  const [busca, setBusca] = useState('');
  const [status, setStatus] = useState('todos');
  const [detalhe, setDetalhe] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('pedidos').select('id, codigo_rastreio, destinatario_nome, bairro, status, valor_centavos, peso_total_kg, criado_em, clientes(razao_social, nome_fantasia)').eq('teste', false)
      .order('criado_em', { ascending: false }).limit(1000)
      .then(({ data }) => setLista((data as unknown as Linha[]) ?? []));
  }, []);

  const vis = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return (lista ?? []).filter(p => (status === 'todos' || p.status === status) &&
      (!b || p.codigo_rastreio.toLowerCase().includes(b) || p.destinatario_nome.toLowerCase().includes(b) || (p.clientes?.razao_social ?? '').toLowerCase().includes(b)));
  }, [lista, busca, status]);

  const resumo = useMemo(() => ({
    qtd: vis.length,
    frete: vis.reduce((s, p) => s + (p.valor_centavos ?? 0), 0),
    peso: vis.reduce((s, p) => s + Number(p.peso_total_kg), 0),
  }), [vis]);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
        <label className="relative flex-1 min-w-56">
          <span className="sr-only">Buscar</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden />
          <input className="input w-full py-2 pl-9" placeholder="Código, destinatário ou empresa" value={busca} onChange={e => setBusca(e.target.value)} />
        </label>
        <select aria-label="Filtrar por status" className="input py-2" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="todos">Todos os status</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.t}</option>)}
        </select>
        <p className="text-sm text-ink-soft">{resumo.qtd} pedidos · {resumo.peso.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} kg · {reais(resumo.frete)}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Código</th><th>Empresa</th><th>Destinatário</th><th>Bairro</th><th>Status</th><th>Peso</th><th>Frete</th><th>Criado</th></tr></thead>
          <tbody>
            {vis.map(p => (
              <tr key={p.id} className="cursor-pointer hover:bg-paper/60" onClick={() => setDetalhe(p.id)}>
                <td className="font-mono font-semibold">{p.codigo_rastreio}</td>
                <td>{p.clientes?.nome_fantasia || p.clientes?.razao_social}</td>
                <td>{p.destinatario_nome}</td>
                <td>{p.bairro ?? '—'}</td>
                <td><span className={`chip ${STATUS[p.status]?.cor ?? ''}`}>{STATUS[p.status]?.t ?? p.status}</span></td>
                <td>{Number(p.peso_total_kg).toLocaleString('pt-BR')} kg</td>
                <td>{reais(p.valor_centavos)}</td>
                <td className="text-ink-soft">{new Date(p.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
              </tr>
            ))}
            {lista && vis.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-ink-soft">Nenhum pedido encontrado.</td></tr>}
          </tbody>
        </table>
      </div>
      <Modal titulo="Pedido" aberto={!!detalhe} fechar={() => setDetalhe(null)} largo>
        {detalhe && <DetalhePedido id={detalhe} />}
      </Modal>
    </div>
  );
}
