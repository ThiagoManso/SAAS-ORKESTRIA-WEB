import { useCallback, useEffect, useMemo, useState } from 'react';
import { PackageSearch, Plus, FileUp, Printer, Search, Plug } from 'lucide-react';
import { Link } from 'react-router-dom';
import Shell, { Aviso } from '../components/Shell';
import Modal from '../components/Modal';
import DetalhePedido from '../components/DetalhePedido';
import NovoPedidoForm from './cliente/NovoPedidoForm';
import ImportarPlanilha from './cliente/ImportarPlanilha';
import { useAuth } from '../lib/auth';
import { supabase, reais } from '../lib/supabase';
import { STATUS, dadosEtiquetas } from '../lib/pedidos';
import { gerarEtiquetas } from '../lib/etiquetas';

type Pedido = { id: string; codigo_rastreio: string; referencia_cliente: string | null; destinatario_nome: string; bairro: string | null; status: string; valor_centavos: number | null; criado_em: string };
type Empresa = { razao_social: string; nome_fantasia: string | null };

export default function Cliente() {
  const { perfil } = useAuth();
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [modal, setModal] = useState<'novo' | 'planilha' | null>(null);
  const [detalhe, setDetalhe] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [imprimindo, setImprimindo] = useState(false);

  const carregar = useCallback(() => {
    supabase.from('pedidos').select('id, codigo_rastreio, referencia_cliente, destinatario_nome, bairro, status, valor_centavos, criado_em')
      .eq('teste', false).order('criado_em', { ascending: false }).limit(500)
      .then(({ data }) => setPedidos((data as Pedido[]) ?? []));
  }, []);

  useEffect(() => {
    if (!perfil?.cliente_id) return;
    supabase.from('clientes').select('razao_social, nome_fantasia').eq('id', perfil.cliente_id).maybeSingle().then(({ data }) => setEmpresa(data as Empresa));
    carregar();
  }, [perfil?.cliente_id, carregar]);

  const visiveis = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return (pedidos ?? []).filter(p =>
      (filtro === 'todos' || p.status === filtro) &&
      (!b || p.codigo_rastreio.toLowerCase().includes(b) || p.destinatario_nome.toLowerCase().includes(b) || (p.referencia_cliente ?? '').toLowerCase().includes(b)));
  }, [pedidos, busca, filtro]);

  const totais = useMemo(() => {
    const t: Record<string, number> = {};
    (pedidos ?? []).forEach(p => { t[p.status] = (t[p.status] ?? 0) + 1; });
    return t;
  }, [pedidos]);

  const alternar = (id: string) => setSel(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const todosMarcados = visiveis.length > 0 && visiveis.every(p => sel.has(p.id));

  const imprimirSelecionados = async () => {
    setImprimindo(true);
    const { pedidos: ps, remetente } = await dadosEtiquetas([...sel]);
    await gerarEtiquetas(ps, remetente, `etiquetas-${new Date().toISOString().slice(0, 10)}.pdf`);
    setImprimindo(false);
  };

  if (!perfil?.cliente_id) {
    return (
      <Shell>
        <div className="card mx-auto max-w-xl p-8">
          <h1 className="text-2xl font-semibold">Sua conta está quase pronta</h1>
          <p className="mt-3 text-ink-soft">Falta ligar a sua conta à sua empresa. A equipe Orkestria confere o CNPJ e libera o acesso, normalmente no mesmo dia.</p>
          <div className="mt-6"><Aviso>Conta: {perfil?.email}</Aviso></div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-soft">{empresa?.nome_fantasia || empresa?.razao_social}</p>
          <h1 className="text-3xl font-semibold">Pedidos</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="btn-ghost" to="/cliente/integracao"><Plug size={16} aria-hidden /> Integração (API)</Link>
          <button className="btn-line" onClick={() => setModal('planilha')}><FileUp size={16} aria-hidden /> Importar planilha</button>
          <button className="btn-signal" onClick={() => setModal('novo')}><Plus size={16} aria-hidden /> Novo pedido</button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['criado', 'Criados'], ['aguardando_coleta', 'Aguardando coleta'], ['em_rota', 'Em rota'], ['entregue', 'Entregues']].map(([k, t]) => (
          <button key={k} onClick={() => setFiltro(filtro === k ? 'todos' : k)} className={`card p-4 text-left transition-colors ${filtro === k ? '!border-route ring-2 ring-route/20' : 'hover:border-ink/30'}`}>
            <span className="block text-sm text-ink-soft">{t}</span>
            <span className="font-display text-2xl font-semibold">{totais[k] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="card mt-4 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-3">
          <label className="relative flex-1 min-w-56">
            <span className="sr-only">Buscar</span>
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" aria-hidden />
            <input className="input w-full py-2 pl-9" placeholder="Buscar por código, destinatário ou referência" value={busca} onChange={e => setBusca(e.target.value)} />
          </label>
          {sel.size > 0 && (
            <button className="btn-signal" onClick={imprimirSelecionados} disabled={imprimindo}>
              <Printer size={16} aria-hidden /> {imprimindo ? 'Gerando…' : `Imprimir ${sel.size} ${sel.size === 1 ? 'etiqueta' : 'etiquetas'}`}
            </button>
          )}
        </div>

        {pedidos && pedidos.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <PackageSearch size={40} className="text-route" aria-hidden />
            <h2 className="text-xl font-semibold">Nenhum pedido ainda</h2>
            <p className="max-w-[46ch] text-ink-soft">Crie o primeiro pedido ou importe uma planilha com vários de uma vez.</p>
            <button className="btn-signal mt-2" onClick={() => setModal('novo')}><Plus size={16} aria-hidden /> Novo pedido</button>
          </div>
        )}

        {pedidos && pedidos.length > 0 && (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th className="w-10"><input type="checkbox" aria-label="Marcar todos" checked={todosMarcados} onChange={() => setSel(todosMarcados ? new Set() : new Set(visiveis.map(p => p.id)))} /></th>
                  <th>Código</th><th>Destinatário</th><th>Referência</th><th>Bairro</th><th>Status</th><th>Frete</th><th>Criado</th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map(p => (
                  <tr key={p.id} className="cursor-pointer hover:bg-paper/60" onClick={() => setDetalhe(p.id)}>
                    <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={`Marcar ${p.codigo_rastreio}`} checked={sel.has(p.id)} onChange={() => alternar(p.id)} /></td>
                    <td className="font-mono font-semibold">{p.codigo_rastreio}</td>
                    <td>{p.destinatario_nome}</td>
                    <td className="text-ink-soft">{p.referencia_cliente ?? '—'}</td>
                    <td>{p.bairro ?? '—'}</td>
                    <td><span className={`chip ${STATUS[p.status]?.cor ?? ''}`}>{STATUS[p.status]?.t ?? p.status}</span></td>
                    <td>{reais(p.valor_centavos)}</td>
                    <td className="text-ink-soft">{new Date(p.criado_em).toLocaleDateString('pt-BR')}</td>
                  </tr>
                ))}
                {visiveis.length === 0 && <tr><td colSpan={8} className="py-10 text-center text-ink-soft">Nenhum pedido com esse filtro.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal titulo="Novo pedido" aberto={modal === 'novo'} fechar={() => setModal(null)}>
        <NovoPedidoForm clienteId={perfil.cliente_id} aoCriar={carregar} />
      </Modal>
      <Modal titulo="Importar pedidos por planilha" aberto={modal === 'planilha'} fechar={() => setModal(null)} largo>
        <ImportarPlanilha clienteId={perfil.cliente_id} aoCriar={carregar} />
      </Modal>
      <Modal titulo="Pedido" aberto={!!detalhe} fechar={() => setDetalhe(null)} largo>
        {detalhe && <DetalhePedido id={detalhe} />}
      </Modal>
    </Shell>
  );
}
