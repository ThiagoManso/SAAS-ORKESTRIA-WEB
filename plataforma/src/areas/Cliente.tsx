import { useEffect, useState } from 'react';
import { PackageSearch } from 'lucide-react';
import Shell, { Aviso } from '../components/Shell';
import { useAuth } from '../lib/auth';
import { supabase, reais } from '../lib/supabase';

type Pedido = { id: string; codigo_rastreio: string; destinatario_nome: string; bairro: string | null; status: string; valor_centavos: number | null; criado_em: string };
type Empresa = { razao_social: string; nome_fantasia: string | null; plano: string };

const ROTULO: Record<string, string> = {
  criado: 'Criado', aguardando_coleta: 'Aguardando coleta', coletado: 'Coletado', no_hub: 'No hub', em_rota: 'Em rota',
  entregue: 'Entregue', ocorrencia: 'Ocorrência', devolvido: 'Devolvido', cancelado: 'Cancelado',
};

export default function Cliente() {
  const { perfil } = useAuth();
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);

  useEffect(() => {
    if (!perfil?.cliente_id) return;
    supabase.from('clientes').select('razao_social, nome_fantasia, plano').eq('id', perfil.cliente_id).maybeSingle().then(({ data }) => setEmpresa(data as Empresa));
    supabase.from('pedidos').select('id, codigo_rastreio, destinatario_nome, bairro, status, valor_centavos, criado_em').order('criado_em', { ascending: false }).limit(50)
      .then(({ data }) => setPedidos((data as Pedido[]) ?? []));
  }, [perfil?.cliente_id]);

  if (!perfil?.cliente_id) {
    return (
      <Shell>
        <div className="card mx-auto max-w-xl p-8">
          <h1 className="text-2xl font-semibold">Sua conta está quase pronta</h1>
          <p className="mt-3 text-ink-soft">
            Falta ligar a sua conta à sua empresa. A equipe Orkestria confere o CNPJ e libera o acesso, normalmente no mesmo dia.
          </p>
          <div className="mt-6"><Aviso>Conta: {perfil?.email}</Aviso></div>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-ink-soft">{empresa?.razao_social}</p>
          <h1 className="text-3xl font-semibold">Pedidos</h1>
        </div>
        <button className="btn-signal" disabled title="Disponível na próxima etapa">Novo pedido</button>
      </div>

      <div className="card mt-6 overflow-x-auto">
        {pedidos && pedidos.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
            <PackageSearch size={40} className="text-route" aria-hidden />
            <h2 className="text-xl font-semibold">Nenhum pedido ainda</h2>
            <p className="max-w-[46ch] text-ink-soft">Os seus pedidos aparecem aqui com o status de cada entrega. A criação de pedidos pelo painel e por planilha chega na próxima etapa.</p>
          </div>
        )}
        {pedidos && pedidos.length > 0 && (
          <table className="tbl">
            <thead><tr><th>Código</th><th>Destinatário</th><th>Bairro</th><th>Status</th><th>Frete</th><th>Criado em</th></tr></thead>
            <tbody>
              {pedidos.map(p => (
                <tr key={p.id}>
                  <td className="font-mono font-semibold">{p.codigo_rastreio}</td>
                  <td>{p.destinatario_nome}</td>
                  <td>{p.bairro ?? '—'}</td>
                  <td><span className="chip bg-route/10 text-ink">{ROTULO[p.status] ?? p.status}</span></td>
                  <td>{reais(p.valor_centavos)}</td>
                  <td>{new Date(p.criado_em).toLocaleDateString('pt-BR')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </Shell>
  );
}
