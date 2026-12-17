import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, Check, X as Recusar, MessageCircle } from 'lucide-react';
import Modal from '../../components/Modal';
import { Aviso } from '../../components/Shell';
import { supabase } from '../../lib/supabase';
import { DOCUMENTOS, SITUACAO, VEICULO, formatarCpf, formatarTel, linkArquivo, type Documento } from '../../lib/motoristas';

type M = {
  id: string; nome: string; cpf: string; telefone: string; cnh_numero: string | null; cnh_categoria: string | null; cnh_validade: string | null;
  veiculo_tipo: string; veiculo_placa: string | null; veiculo_modelo: string | null; cep_base: string | null; chave_pix: string | null;
  situacao: string; enviado_analise_em: string | null; analisado_em: string | null; motivo: string | null; termos_versao: string | null; criado_em: string;
  motorista_documentos: Documento[];
};

const FILTROS = [
  ['analise', 'Aguardando análise'], ['preenchendo', 'Preenchendo'], ['em_ajuste', 'Aguardando ajuste'], ['aprovado', 'Aprovados'], ['bloqueado', 'Bloqueados'],
] as const;
const grupo = (m: M) => (m.situacao === 'pendente' ? (m.enviado_analise_em ? 'analise' : 'preenchendo') : m.situacao);
const data = (s: string | null) => (s ? new Date(s).toLocaleDateString('pt-BR') : '—');

export default function TorreMotoristas() {
  const [lista, setLista] = useState<M[]>([]);
  const [filtro, setFiltro] = useState<string>('analise');
  const [aberto, setAberto] = useState<string | null>(null);

  const carregar = useCallback(() => supabase.from('motoristas')
    .select('id, nome, cpf, telefone, cnh_numero, cnh_categoria, cnh_validade, veiculo_tipo, veiculo_placa, veiculo_modelo, cep_base, chave_pix, situacao, enviado_analise_em, analisado_em, motivo, termos_versao, criado_em, motorista_documentos(id, tipo, arquivo_path, situacao, observacao, enviado_em)')
    .order('enviado_analise_em', { ascending: true, nullsFirst: false })
    .then(({ data }) => setLista((data as M[]) ?? [])), []);
  useEffect(() => { carregar(); }, [carregar]);

  const contagem = useMemo(() => { const c: Record<string, number> = {}; lista.forEach(m => { c[grupo(m)] = (c[grupo(m)] ?? 0) + 1; }); return c; }, [lista]);
  const visiveis = lista.filter(m => grupo(m) === filtro);
  const atual = lista.find(m => m.id === aberto) ?? null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {FILTROS.map(([k, t]) => (
          <button key={k} onClick={() => setFiltro(k)} aria-pressed={filtro === k}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${filtro === k ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:text-ink'}`}>
            {t} <span className="ml-1 opacity-70">{contagem[k] ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="card mt-4 overflow-x-auto">
        {visiveis.length === 0 ? (
          <p className="p-6 text-ink-soft">{filtro === 'analise'
            ? 'Nenhum cadastro esperando análise. Motoristas se cadastram em orkestria-plataforma.vercel.app/entrar, escolhendo "Sou motorista parceiro".'
            : 'Nenhum motorista nesta situação.'}</p>
        ) : (
          <table className="tbl">
            <thead><tr><th>Nome</th><th>Veículo</th><th>Documentos</th><th>{filtro === 'analise' ? 'Enviado em' : 'Cadastro'}</th><th></th></tr></thead>
            <tbody>
              {visiveis.map(m => (
                <tr key={m.id}>
                  <td><span className="font-semibold">{m.nome}</span><span className="block text-sm text-ink-soft">{formatarTel(m.telefone)}</span></td>
                  <td>{VEICULO[m.veiculo_tipo]}{m.veiculo_placa ? ` · ${m.veiculo_placa}` : ''}</td>
                  <td className="text-sm">{m.motorista_documentos.length} de {DOCUMENTOS.length}</td>
                  <td className="text-sm">{data(filtro === 'analise' ? m.enviado_analise_em : m.criado_em)}</td>
                  <td className="text-right"><button className="btn-line py-1.5" onClick={() => setAberto(m.id)}>{filtro === 'analise' ? 'Analisar' : 'Abrir'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal titulo={atual ? atual.nome : ''} aberto={!!atual} fechar={() => setAberto(null)} largo>
        {atual && <Analise m={atual} atualizar={carregar} fechar={() => setAberto(null)} />}
      </Modal>
    </>
  );
}

function Analise({ m, atualizar, fechar }: { m: M; atualizar: () => unknown; fechar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const cnhVencida = !!m.cnh_validade && m.cnh_validade < new Date().toISOString().slice(0, 10);
  const docs = DOCUMENTOS.map(d => ({ def: d, doc: m.motorista_documentos.find(x => x.tipo === d.tipo) }));
  const pendentesConferir = docs.filter(d => d.doc?.situacao === 'enviado').length;
  const recusados = docs.filter(d => d.doc?.situacao === 'recusado');

  const decidir = async (decisao: string) => {
    setErro('');
    let texto = motivo.trim();
    if (decisao === 'ajuste' && !texto && recusados.length) texto = recusados.map(r => `${r.def.nome}: ${r.doc!.observacao}`).join('; ');
    if ((decisao === 'ajuste' || decisao === 'bloquear') && !texto) return setErro('Escreva para o motorista o que ele precisa fazer.');
    setOcupado(true);
    const { error } = await supabase.rpc('analisar_motorista', { p_id: m.id, p_decisao: decisao, p_motivo: texto || null });
    setOcupado(false);
    if (error) return setErro(error.message);
    await atualizar(); fechar();
  };

  const aguardando = m.situacao === 'pendente' && !!m.enviado_analise_em;
  const linha = (rotulo: string, valor: React.ReactNode) => <div><dt className="text-sm text-ink-soft">{rotulo}</dt><dd className="font-medium">{valor ?? '—'}</dd></div>;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`chip ${SITUACAO[m.situacao]?.cor}`}>{m.situacao === 'pendente' && !m.enviado_analise_em ? 'Preenchendo' : SITUACAO[m.situacao]?.rotulo}</span>
        {m.analisado_em && <span className="text-sm text-ink-soft">Última análise em {data(m.analisado_em)}</span>}
        <a className="btn-ghost ml-auto text-sm" href={`https://wa.me/55${m.telefone}`} target="_blank" rel="noreferrer"><MessageCircle size={16} aria-hidden /> WhatsApp</a>
      </div>
      {m.motivo && <Aviso tom="info">Mensagem enviada ao motorista: {m.motivo}</Aviso>}

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {linha('CPF', formatarCpf(m.cpf))}
        {linha('Celular', formatarTel(m.telefone))}
        {linha('CEP de saída', m.cep_base?.replace(/^(\d{5})(\d{3})$/, '$1-$2'))}
        {linha('CNH', m.cnh_numero)}
        {linha('Categoria', m.cnh_categoria)}
        {linha('Validade da CNH', <span className={cnhVencida ? 'text-red-700' : ''}>{data(m.cnh_validade ? m.cnh_validade + 'T12:00' : null)}{cnhVencida ? ' (vencida)' : ''}</span>)}
        {linha('Veículo', `${VEICULO[m.veiculo_tipo]}${m.veiculo_modelo ? ` · ${m.veiculo_modelo}` : ''}`)}
        {linha('Placa', m.veiculo_placa)}
        {linha('Chave Pix', m.chave_pix)}
      </dl>
      <p className="-mt-3 text-sm text-ink-soft">{m.termos_versao ? `Aceitou os termos de parceria (versão ${m.termos_versao}).` : 'Ainda não aceitou os termos.'}</p>

      <div>
        <h3 className="font-semibold">Documentos</h3>
        <p className="text-sm text-ink-soft">Abra cada arquivo e marque se está legível e confere com os dados acima.</p>
        <div className="mt-3 grid gap-3">
          {docs.map(({ def, doc }) => <LinhaDoc key={def.tipo} nome={def.nome} doc={doc} atualizar={atualizar} />)}
        </div>
      </div>

      {m.situacao !== 'pendente' || aguardando ? (
        <div className="border-t border-line pt-5">
          <label className="field">Mensagem para o motorista (obrigatória para pedir ajuste ou bloquear)
            <textarea className="input min-h-20" value={motivo} onChange={e => setMotivo(e.target.value)}
              placeholder={recusados.length ? 'Se deixar em branco, enviamos o motivo de cada documento recusado.' : 'Ex.: a placa do CRLV não confere com a informada.'} />
          </label>
          {erro && <div className="mt-3"><Aviso tom="erro">{erro}</Aviso></div>}
          <div className="mt-4 flex flex-wrap gap-2">
            {aguardando && <button className="btn-signal" disabled={ocupado || pendentesConferir > 0 || recusados.length > 0 || cnhVencida} onClick={() => decidir('aprovar')}>Aprovar motorista</button>}
            {aguardando && <button className="btn-line" disabled={ocupado} onClick={() => decidir('ajuste')}>Pedir ajuste</button>}
            {m.situacao === 'bloqueado' && <button className="btn-line" disabled={ocupado} onClick={() => decidir('reativar')}>Reativar</button>}
            {m.situacao !== 'bloqueado' && <button className="btn-ghost text-red-700" disabled={ocupado} onClick={() => decidir('bloquear')}>Bloquear</button>}
          </div>
          {aguardando && (pendentesConferir > 0 || recusados.length > 0) && (
            <p className="mt-2 text-sm text-ink-soft">{pendentesConferir > 0 ? `Falta conferir ${pendentesConferir} documento(s) para aprovar.` : 'Há documento recusado: peça ajuste ao motorista.'}</p>
          )}
        </div>
      ) : <p className="border-t border-line pt-5 text-sm text-ink-soft">O motorista ainda está preenchendo o cadastro. A análise abre quando ele enviar.</p>}
    </div>
  );
}

function LinhaDoc({ nome, doc, atualizar }: { nome: string; doc?: Documento; atualizar: () => unknown }) {
  const [recusando, setRecusando] = useState(false);
  const [obs, setObs] = useState('');
  const abrir = async () => { const url = await linkArquivo(doc!.arquivo_path); if (url) window.open(url, '_blank', 'noopener'); };
  const marcar = async (situacao: 'aprovado' | 'recusado' | 'enviado', observacao: string | null = null) => {
    await supabase.from('motorista_documentos').update({ situacao, observacao }).eq('id', doc!.id);
    setRecusando(false); setObs(''); atualizar();
  };
  const cor = !doc ? 'border-dashed border-line' : doc.situacao === 'aprovado' ? 'border-emerald-200 bg-emerald-50/60' : doc.situacao === 'recusado' ? 'border-orange-300 bg-orange-50' : 'border-line';
  return (
    <div className={`rounded-xl border p-3 ${cor}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex-1 min-w-40">
          <p className="font-semibold">{nome}</p>
          <p className="text-sm text-ink-soft">{!doc ? 'Não enviado' : doc.situacao === 'aprovado' ? 'Conferido' : doc.situacao === 'recusado' ? `Recusado: ${doc.observacao}` : `Enviado em ${data(doc.enviado_em)}`}</p>
        </div>
        {doc && <button className="btn-ghost text-sm" onClick={abrir}><ExternalLink size={14} aria-hidden /> Abrir</button>}
        {doc && doc.situacao === 'enviado' && <>
          <button className="btn-line py-1.5 text-sm" onClick={() => marcar('aprovado')}><Check size={14} aria-hidden /> Confere</button>
          <button className="btn-ghost py-1.5 text-sm text-red-700" onClick={() => setRecusando(true)}><Recusar size={14} aria-hidden /> Recusar</button>
        </>}
        {doc && doc.situacao !== 'enviado' && <button className="btn-ghost py-1.5 text-sm" onClick={() => marcar('enviado')}>Desfazer</button>}
      </div>
      {recusando && (
        <div className="mt-3 flex flex-wrap gap-2">
          <input className="input flex-1 min-w-56" autoFocus value={obs} onChange={e => setObs(e.target.value)} placeholder="Motivo, ex.: foto borrada, documento vencido" />
          <button className="btn-line py-1.5 text-sm" disabled={!obs.trim()} onClick={() => marcar('recusado', obs.trim())}>Recusar documento</button>
          <button className="btn-ghost py-1.5 text-sm" onClick={() => setRecusando(false)}>Cancelar</button>
        </div>
      )}
    </div>
  );
}
