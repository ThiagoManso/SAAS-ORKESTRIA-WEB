import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Copy, Check, KeyRound, Webhook, BookOpen } from 'lucide-react';
import Shell, { Aviso } from '../../components/Shell';
import { supabase } from '../../lib/supabase';

type Chave = { id: string; nome: string; prefixo: string; ambiente: string; criado_em: string; usado_em: string | null; revogada_em: string | null };
type Envio = { id: number; evento: string; tentativas: number; ultimo_status: number | null; entregue_em: string | null; criado_em: string; teste: boolean };

const quando = (s: string | null) => (s ? new Date(s).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—');

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button className="btn-ghost !px-2" onClick={() => { navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1500); }} aria-label="Copiar">
      {ok ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} <span className="text-sm">{ok ? 'Copiado' : 'Copiar'}</span>
    </button>
  );
}

export default function Integracao() {
  const [chaves, setChaves] = useState<Chave[]>([]);
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [nova, setNova] = useState<{ chave: string; ambiente: string } | null>(null);
  const [nome, setNome] = useState('');
  const [ambiente, setAmbiente] = useState('teste');
  const [url, setUrl] = useState('');
  const [segredo, setSegredo] = useState<string | null>(null);
  const [mostrarSegredo, setMostrarSegredo] = useState(false);
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro'; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    const [{ data: c }, { data: e }, { data: w }] = await Promise.all([
      supabase.from('api_chaves').select('id, nome, prefixo, ambiente, criado_em, usado_em, revogada_em').order('criado_em', { ascending: false }),
      supabase.from('webhook_envios').select('id, evento, tentativas, ultimo_status, entregue_em, criado_em, teste').order('id', { ascending: false }).limit(20),
      supabase.rpc('meu_webhook'),
    ]);
    setChaves((c as Chave[]) ?? []);
    setEnvios((e as Envio[]) ?? []);
    if (w) { setUrl(w.webhook_url ?? ''); setSegredo(w.segredo ?? null); }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  const gerar = async () => {
    setOcupado(true); setMsg(null);
    const { data, error } = await supabase.rpc('gerar_chave_api', { p_nome: nome || (ambiente === 'teste' ? 'Chave de teste' : 'Chave de produção'), p_ambiente: ambiente === 'teste' ? 'teste' : 'producao' });
    setOcupado(false);
    if (error) return setMsg({ tom: 'erro', texto: 'Não foi possível criar a chave. Tente de novo.' });
    setNova({ chave: data.chave, ambiente: data.ambiente }); setNome(''); carregar();
  };

  const revogar = async (c: Chave) => {
    if (!confirm(`Revogar a chave "${c.nome}"? Sistemas que usam essa chave param de funcionar na hora.`)) return;
    await supabase.rpc('revogar_chave_api', { p_id: c.id });
    carregar();
  };

  const salvarWebhook = async () => {
    setOcupado(true); setMsg(null);
    const { data, error } = await supabase.rpc('configurar_webhook', { p_url: url });
    setOcupado(false);
    if (error) return setMsg({ tom: 'erro', texto: error.message.includes('https') ? 'A URL precisa começar com https://' : 'Não foi possível salvar o webhook.' });
    setSegredo(data.segredo);
    setMsg({ tom: 'ok', texto: url ? 'Webhook salvo. Você passa a receber os eventos dos seus pedidos.' : 'Webhook desligado.' });
  };

  const testar = async () => {
    setMsg(null);
    const { error } = await supabase.rpc('testar_webhook');
    if (error) return setMsg({ tom: 'erro', texto: 'Salve a URL do webhook antes de enviar o teste.' });
    setMsg({ tom: 'ok', texto: 'Evento de teste enviado. Ele aparece na lista abaixo em até 1 minuto.' });
    setTimeout(carregar, 65000);
  };

  const ativas = chaves.filter(c => !c.revogada_em);

  return (
    <Shell>
      <Link to="/cliente" className="btn-ghost -ml-3"><ArrowLeft size={16} aria-hidden /> Pedidos</Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Integração</h1>
          <p className="mt-1 max-w-2xl text-ink-soft">Ligue sua loja ou ERP à Orkestria: crie pedidos, imprima etiquetas e receba cada mudança de status automaticamente.</p>
        </div>
        <a className="btn-line" href="/desenvolvedores" target="_blank" rel="noreferrer"><BookOpen size={16} aria-hidden /> Documentação da API</a>
      </div>

      {msg && <div className="mt-4"><Aviso tom={msg.tom}>{msg.texto}</Aviso></div>}

      <section className="card mt-6 p-6">
        <h2 className="flex items-center gap-2 text-xl font-semibold"><KeyRound size={20} aria-hidden /> Chaves de API</h2>
        <p className="mt-1 text-sm text-ink-soft">Chaves de teste criam pedidos de mentira: nada é coletado nem cobrado. Use-as até a integração ficar pronta.</p>

        {nova && (
          <div className="mt-4 rounded-lg border-2 border-signal bg-signal/10 p-4">
            <p className="font-semibold">Copie a chave agora. Por segurança, ela não aparece de novo.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="break-all rounded bg-white px-3 py-2 font-mono text-sm">{nova.chave}</code>
              <Copiar texto={nova.chave} />
            </div>
            <button className="btn-ghost mt-2 !px-0 text-sm" onClick={() => setNova(null)}>Já copiei</button>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-48"><span className="field">Nome da chave</span>
            <input className="input w-full" value={nome} onChange={e => setNome(e.target.value)} placeholder="Ex.: Loja virtual" /></label>
          <label><span className="field">Ambiente</span>
            <select className="input" value={ambiente} onChange={e => setAmbiente(e.target.value)}>
              <option value="teste">Teste</option><option value="producao">Produção</option>
            </select></label>
          <button className="btn-signal" disabled={ocupado} onClick={gerar}>Criar chave</button>
        </div>

        {ativas.length > 0 && (
          <div className="mt-5 overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Nome</th><th>Chave</th><th>Ambiente</th><th>Último uso</th><th></th></tr></thead>
              <tbody>
                {ativas.map(c => (
                  <tr key={c.id}>
                    <td>{c.nome}</td>
                    <td className="font-mono text-sm">{c.prefixo}…</td>
                    <td><span className={`chip ${c.ambiente === 'teste' ? 'bg-signal/20' : 'bg-emerald-100 text-emerald-900'}`}>{c.ambiente === 'teste' ? 'Teste' : 'Produção'}</span></td>
                    <td className="text-sm text-ink-soft">{c.usado_em ? quando(c.usado_em) : 'Nunca usada'}</td>
                    <td className="text-right"><button className="btn-ghost text-sm text-red-700" onClick={() => revogar(c)}>Revogar</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card mt-6 p-6">
        <h2 className="flex items-center gap-2 text-xl font-semibold"><Webhook size={20} aria-hidden /> Webhook</h2>
        <p className="mt-1 text-sm text-ink-soft">Informe o endereço do seu sistema. A cada mudança de status (criado, coletado, em rota, entregue, ocorrência, cancelado) enviamos um aviso para ele.</p>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="flex-1 min-w-64"><span className="field">URL do webhook</span>
            <input className="input w-full" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://sualoja.com.br/orkestria/webhook" /></label>
          <button className="btn-signal" disabled={ocupado} onClick={salvarWebhook}>Salvar</button>
          <button className="btn-line" onClick={testar}>Enviar teste</button>
        </div>
        {segredo && (
          <div className="mt-4">
            <span className="field">Segredo da assinatura</span>
            <div className="flex flex-wrap items-center gap-2">
              <code className="break-all rounded bg-paper px-3 py-2 font-mono text-sm">{mostrarSegredo ? segredo : 'whsec_' + '•'.repeat(24)}</code>
              <button className="btn-ghost text-sm" onClick={() => setMostrarSegredo(!mostrarSegredo)}>{mostrarSegredo ? 'Ocultar' : 'Mostrar'}</button>
              {mostrarSegredo && <Copiar texto={segredo} />}
            </div>
            <p className="mt-1 text-sm text-ink-soft">Use-o para conferir o cabeçalho X-Orkestria-Assinatura e ter certeza de que o aviso veio da Orkestria.</p>
          </div>
        )}

        <h3 className="mt-6 font-semibold">Últimos envios</h3>
        {envios.length === 0 ? <p className="mt-2 text-sm text-ink-soft">Nenhum envio ainda.</p> : (
          <div className="mt-2 overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Evento</th><th>Quando</th><th>Resultado</th><th>Tentativas</th></tr></thead>
              <tbody>
                {envios.map(e => (
                  <tr key={e.id}>
                    <td className="font-mono text-sm">{e.evento}{e.teste && <span className="chip ml-2 bg-signal/20">Teste</span>}</td>
                    <td className="text-sm">{quando(e.criado_em)}</td>
                    <td>{e.entregue_em ? <span className="chip bg-emerald-100 text-emerald-900">Entregue</span>
                      : e.ultimo_status != null ? <span className="chip bg-red-100 text-red-900">Falhou ({e.ultimo_status || 'sem resposta'})</span>
                      : <span className="chip bg-paper">Na fila</span>}</td>
                    <td className="text-sm">{e.tentativas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Shell>
  );
}
