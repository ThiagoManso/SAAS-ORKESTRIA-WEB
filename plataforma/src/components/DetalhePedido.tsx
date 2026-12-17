import { useEffect, useState } from 'react';
import { Printer, ExternalLink } from 'lucide-react';
import { supabase, reais } from '../lib/supabase';
import { STATUS, dadosEtiquetas } from '../lib/pedidos';
import { gerarEtiquetas, urlRastreio } from '../lib/etiquetas';
import { formatarCep } from '../lib/cep';

type Detalhe = {
  id: string; codigo_rastreio: string; referencia_cliente: string | null; status: string; servico: string;
  destinatario_nome: string; destinatario_telefone: string | null; destinatario_email: string | null;
  cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string | null; cidade: string; uf: string;
  peso_total_kg: number; valor_centavos: number | null; observacao: string | null; criado_em: string;
  volumes: { codigo_barras: string; peso_kg: number }[];
  eventos: { status: string; ocorrido_em: string; observacao: string | null }[];
};

const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function DetalhePedido({ id }: { id: string }) {
  const [p, setP] = useState<Detalhe | null>(null);
  useEffect(() => {
    supabase.from('pedidos')
      .select('id, codigo_rastreio, referencia_cliente, status, servico, destinatario_nome, destinatario_telefone, destinatario_email, cep, logradouro, numero, complemento, bairro, cidade, uf, peso_total_kg, valor_centavos, observacao, criado_em, volumes(codigo_barras, peso_kg), eventos(status, ocorrido_em, observacao)')
      .eq('id', id).maybeSingle()
      .then(({ data }) => setP(data as unknown as Detalhe));
  }, [id]);

  if (!p) return <p className="text-ink-soft">Carregando…</p>;
  const st = STATUS[p.status] ?? { t: p.status, cor: '' };
  const imprimir = async () => {
    const { pedidos, remetente } = await dadosEtiquetas([p.id]);
    await gerarEtiquetas(pedidos, remetente, `etiqueta-${p.codigo_rastreio}.pdf`);
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1.2fr_1fr]">
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-2xl font-bold">{p.codigo_rastreio}</span>
          <span className={`chip ${st.cor}`}>{st.t}</span>
        </div>
        <dl className="grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
          <dt className="text-ink-soft">Destinatário</dt><dd className="font-semibold">{p.destinatario_nome}</dd>
          <dt className="text-ink-soft">Contato</dt><dd>{[p.destinatario_telefone, p.destinatario_email].filter(Boolean).join(' · ') || '—'}</dd>
          <dt className="text-ink-soft">Endereço</dt><dd>{p.logradouro}, {p.numero}{p.complemento ? ` - ${p.complemento}` : ''}<br />{p.bairro ? `${p.bairro} · ` : ''}{p.cidade}/{p.uf} · {formatarCep(p.cep)}</dd>
          <dt className="text-ink-soft">Referência</dt><dd>{p.referencia_cliente ?? '—'}</dd>
          <dt className="text-ink-soft">Carga</dt><dd>{Number(p.peso_total_kg).toLocaleString('pt-BR')} kg em {p.volumes.length} {p.volumes.length === 1 ? 'volume' : 'volumes'}</dd>
          <dt className="text-ink-soft">Frete</dt><dd className="font-semibold">{reais(p.valor_centavos)}</dd>
          {p.observacao && <><dt className="text-ink-soft">Observação</dt><dd>{p.observacao}</dd></>}
        </dl>
        <div className="flex flex-wrap gap-3">
          <button className="btn-signal" onClick={imprimir}><Printer size={16} aria-hidden /> Imprimir etiqueta</button>
          <a className="btn-line" href={urlRastreio(p.codigo_rastreio)} target="_blank" rel="noopener"><ExternalLink size={16} aria-hidden /> Página de rastreio</a>
        </div>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-ink-soft">Histórico</h3>
        <ol className="mt-3 space-y-4 border-l-2 border-line pl-5">
          {[...p.eventos].sort((a, b) => b.ocorrido_em.localeCompare(a.ocorrido_em)).map((e, i) => (
            <li key={i} className="relative">
              <span className={`absolute -left-[27px] top-1 h-3 w-3 rounded-full ${i === 0 ? 'bg-route' : 'bg-line'}`} aria-hidden />
              <p className="font-semibold">{STATUS[e.status]?.t ?? e.status}</p>
              <p className="text-sm text-ink-soft">{quando(e.ocorrido_em)}{e.observacao ? ` · ${e.observacao}` : ''}</p>
            </li>
          ))}
        </ol>
        <h3 className="mt-6 text-sm font-semibold text-ink-soft">Volumes</h3>
        <ul className="mt-2 space-y-1 font-mono text-sm">
          {[...p.volumes].sort((a, b) => a.codigo_barras.localeCompare(b.codigo_barras)).map(v => <li key={v.codigo_barras}>{v.codigo_barras} · {Number(v.peso_kg).toLocaleString('pt-BR')} kg</li>)}
        </ul>
      </div>
    </div>
  );
}
