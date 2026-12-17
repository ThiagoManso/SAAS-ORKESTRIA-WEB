import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Navigation, Phone, ScanLine, Camera, AlertTriangle, Package, Warehouse, ChevronLeft, CloudOff, RefreshCw, MapPin, X } from 'lucide-react';
import { Aviso } from '../../components/Shell';
import Leitor, { normalizarCodigo } from '../../components/Leitor';
import Assinatura from '../../components/Assinatura';
import { supabase, reais } from '../../lib/supabase';
import { prepararArquivo } from '../../lib/motoristas';
import { enfileirar, listarFila, processarFila, aoMudarFila, removerDaFila, type Acao, type Arquivo } from '../../lib/fila';

type PedidoColeta = { codigo: string; destinatario: string; status: string; volumes: string[] | null };
type Parada = {
  id: string; ordem: number; tipo: 'coleta' | 'entrega'; resultado: 'pendente' | 'entregue' | 'ocorrencia'; hora_prevista: string; hora_real: string | null;
  lat: number | null; lng: number | null; nome: string; telefone: string | null; endereco: string; complemento: string | null; bairro: string | null; cep: string;
  observacao: string | null; codigo: string | null; status_pedido: string | null; volumes: string[] | PedidoColeta[] | null;
};
type Rota = { id: string; data: string; status: string; hora_saida: string; km_previsto: number; duracao_prevista_min: number; entregas: number; peso_kg: number; volumes: number; repasse_previsto_centavos: number; paradas: Parada[] };

const CACHE = 'ork-minhas-rotas';
const hm = (s: string) => new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
const dia = (d: string) => new Date(d + 'T12:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
const uid = () => crypto.randomUUID();
const TIPOS_OCORRENCIA = [['ausente', 'Ninguém para receber'], ['endereco_errado', 'Endereço errado ou não encontrado'], ['recusa', 'Destinatário recusou'], ['avaria', 'Pacote avariado'], ['outro', 'Outro motivo']] as const;

// Última posição conhecida: vai junto de cada registro e, a cada minuto, para a torre
const posicao = { lat: null as number | null, lng: null as number | null };

export default function RotasMotorista() {
  const [rotas, setRotas] = useState<Rota[] | null>(() => { try { return JSON.parse(localStorage.getItem(CACHE) ?? 'null'); } catch { return null; } });
  const [fila, setFila] = useState<Acao[]>([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [aberta, setAberta] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro' | 'info'; t: string } | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('minhas_rotas');
    if (error) return;
    setRotas(data as Rota[]);
    try { localStorage.setItem(CACHE, JSON.stringify(data)); } catch { /* sem espaço */ }
  }, []);
  const lerFila = useCallback(async () => setFila(await listarFila()), []);

  useEffect(() => {
    carregar(); lerFila();
    const tira = aoMudarFila(async () => { await lerFila(); if (navigator.onLine) carregar(); });
    const on = () => { setOnline(true); processarFila(); carregar(); }, off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = setInterval(() => navigator.onLine && carregar(), 60000);
    return () => { tira(); window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
  }, [carregar, lerFila]);

  // GPS enquanto houver rota aceita ou em andamento
  const ativa = rotas?.find(r => r.status === 'aceita' || r.status === 'em_andamento');
  useEffect(() => {
    if (!ativa || !navigator.geolocation) return;
    const w = navigator.geolocation.watchPosition(p => { posicao.lat = p.coords.latitude; posicao.lng = p.coords.longitude; }, () => {}, { enableHighAccuracy: true, maximumAge: 30000 });
    const envia = () => { if (navigator.onLine && posicao.lat != null) supabase.rpc('atualizar_posicao', { p_rota: ativa.id, p_lat: posicao.lat, p_lng: posicao.lng }); };
    const t = setInterval(envia, 60000); setTimeout(envia, 5000);
    return () => { navigator.geolocation.clearWatch(w); clearInterval(t); };
  }, [ativa?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pendentesEnvio = useMemo(() => new Map(fila.map(a => [a.parada, a])), [fila]);
  const rota = rotas?.find(r => r.id === aberta) ?? null;

  const aceitar = async (r: Rota) => {
    if (!navigator.onLine) return setMsg({ tom: 'erro', t: 'Para aceitar a rota é preciso estar com internet.' });
    const { error } = await supabase.rpc('aceitar_rota', { p_id: r.id });
    if (error) return setMsg({ tom: 'erro', t: error.message });
    setMsg({ tom: 'ok', t: 'Rota aceita. Comece pela coleta.' }); await carregar(); setAberta(r.id);
  };

  const barraEnvio = (
    <>
      {!online && <div className="mb-4 flex items-center gap-2 rounded-lg bg-ink px-4 py-3 text-sm text-white"><CloudOff size={18} aria-hidden /> Sem internet. Pode continuar: os registros ficam guardados no celular e são enviados quando o sinal voltar.</div>}
      {fila.filter(a => !a.erro).length > 0 && online && <div className="mb-4 flex items-center gap-2 rounded-lg bg-route/10 px-4 py-3 text-sm"><RefreshCw size={16} className="animate-spin" aria-hidden /> Enviando {fila.filter(a => !a.erro).length} registro(s)…</div>}
      {fila.filter(a => a.erro).map(a => (
        <div key={a.id} className="mb-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          Um registro não foi aceito: {a.erro}
          <button className="ml-2 underline" onClick={async () => { await removerDaFila(a.id); lerFila(); carregar(); }}>Descartar</button>
        </div>
      ))}
    </>
  );

  if (rotas === null) return <p className="text-ink-soft">Carregando suas rotas…</p>;
  if (rota) return <>{barraEnvio}<TelaRota rota={rota} voltar={() => setAberta(null)} pendentes={pendentesEnvio} atualizar={carregar} /></>;

  return (
    <div>
      {barraEnvio}
      {msg && <div className="mb-4"><Aviso tom={msg.tom}>{msg.t}</Aviso></div>}
      <h1 className="text-2xl font-semibold">Suas rotas</h1>
      {rotas.length === 0 ? (
        <div className="card mt-4 p-6 text-ink-soft">Nenhuma rota liberada para você agora. Quando a operação liberar a rota do dia, ela aparece aqui com o valor a receber.</div>
      ) : (
        <div className="mt-4 grid gap-3">
          {rotas.map(r => {
            const ent = r.paradas.filter(p => p.tipo === 'entrega'), feitas = ent.filter(p => p.resultado !== 'pendente' || pendentesEnvio.has(p.id)).length;
            return (
              <div key={r.id} className="card p-5">
                <p className="text-sm font-semibold capitalize text-ink-soft">{dia(r.data)}</p>
                <p className="mt-1 text-lg font-semibold">{r.entregas} entregas · {Number(r.km_previsto).toLocaleString('pt-BR')} km · saída {hm(r.hora_saida)}</p>
                <p className="text-sm text-ink-soft">{r.paradas.filter(p => p.tipo === 'coleta').length} coleta(s) · {Number(r.peso_kg).toLocaleString('pt-BR')} kg · cerca de {Math.round(r.duracao_prevista_min / 60 * 10) / 10} h</p>
                <p className="mt-3 text-2xl font-bold text-ink">{reais(r.repasse_previsto_centavos)} <span className="text-sm font-medium text-ink-soft">a receber pela rota</span></p>
                {r.status === 'planejada'
                  ? <button className="btn-signal mt-4 w-full py-3" onClick={() => aceitar(r)}>Aceitar rota</button>
                  : <>
                      <div className="mt-4 h-2 overflow-hidden rounded-full bg-line"><div className="h-full bg-emerald-500" style={{ width: `${ent.length ? (feitas / ent.length) * 100 : 0}%` }} /></div>
                      <p className="mt-1 text-sm text-ink-soft">{feitas} de {ent.length} entregas resolvidas{r.status === 'concluida' ? ' · rota concluída' : ''}</p>
                      <button className="btn-signal mt-4 w-full py-3" onClick={() => setAberta(r.id)}>{r.status === 'concluida' ? 'Ver rota' : 'Abrir rota'}</button>
                    </>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function TelaRota({ rota, voltar, pendentes, atualizar }: { rota: Rota; voltar: () => void; pendentes: Map<string, Acao>; atualizar: () => void }) {
  const [acao, setAcao] = useState<{ p: Parada; modo: 'coleta' | 'entrega' | 'ocorrencia' } | null>(null);
  const resolvida = (p: Parada) => p.resultado !== 'pendente' || pendentes.has(p.id);
  const coletasPendentes = rota.paradas.filter(p => p.tipo === 'coleta' && !resolvida(p));
  const proxima = rota.paradas.find(p => !resolvida(p));
  const ent = rota.paradas.filter(p => p.tipo === 'entrega');
  let n = 0;

  if (acao) {
    const fechar = () => { setAcao(null); atualizar(); };
    if (acao.modo === 'coleta') return <TelaColeta rota={rota} p={acao.p} fechar={fechar} />;
    if (acao.modo === 'entrega') return <TelaEntrega rota={rota} p={acao.p} fechar={fechar} ocorrencia={() => setAcao({ p: acao.p, modo: 'ocorrencia' })} />;
    return <TelaOcorrencia rota={rota} p={acao.p} fechar={fechar} />;
  }

  return (
    <div>
      <button className="btn-ghost -ml-3" onClick={voltar}><ChevronLeft size={18} aria-hidden /> Rotas</button>
      <h1 className="mt-1 text-2xl font-semibold">Rota de {dia(rota.data)}</h1>
      <p className="text-ink-soft">{ent.filter(resolvida).length} de {ent.length} entregas resolvidas · {reais(rota.repasse_previsto_centavos)}</p>

      {proxima && rota.status !== 'concluida' && (
        <div className="card mt-5 border-2 border-route p-5">
          <p className="text-sm font-semibold uppercase tracking-wide text-route">{proxima.tipo === 'coleta' ? 'Próxima: coleta' : 'Próxima entrega'}</p>
          <CartaoParada p={proxima} />
          <div className="mt-4 grid gap-2">
            {proxima.tipo === 'coleta'
              ? <button className="btn-signal py-3" onClick={() => setAcao({ p: proxima, modo: 'coleta' })}><ScanLine size={18} aria-hidden /> Fazer a coleta</button>
              : coletasPendentes.length
                ? <Aviso tom="info">Termine as coletas antes de entregar.</Aviso>
                : <button className="btn-signal py-3" onClick={() => setAcao({ p: proxima, modo: 'entrega' })}><CheckCircle2 size={18} aria-hidden /> Registrar entrega</button>}
          </div>
        </div>
      )}
      {rota.status === 'concluida' && <div className="mt-5"><Aviso tom="ok">Rota concluída. Obrigado!</Aviso></div>}

      <h2 className="mt-6 font-semibold">Todas as paradas</h2>
      <ol className="card mt-2 divide-y divide-line">
        {rota.paradas.map(p => {
          const env = pendentes.get(p.id);
          const estado = env ? (env.erro ? 'Não aceito' : 'Aguardando envio') : p.resultado === 'entregue' ? (p.tipo === 'coleta' ? 'Coletado' : 'Entregue') : p.resultado === 'ocorrencia' ? 'Ocorrência' : hm(p.hora_prevista);
          return (
            <li key={p.id} className={`flex items-center gap-3 px-4 py-3 ${resolvida(p) ? 'opacity-60' : ''}`}>
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${p.tipo === 'coleta' ? 'bg-ink text-white' : 'bg-route/15 text-route'}`}>
                {p.tipo === 'coleta' ? <Warehouse size={14} aria-label="Coleta" /> : ++n}
              </span>
              <span className="min-w-0 flex-1"><strong className="block truncate">{p.nome}</strong><span className="block truncate text-sm text-ink-soft">{p.endereco}{p.bairro ? ` · ${p.bairro}` : ''}</span></span>
              <span className={`shrink-0 text-xs font-semibold ${p.resultado === 'ocorrencia' ? 'text-orange-700' : 'text-ink-soft'}`}>{estado}</span>
              {!resolvida(p) && p.tipo === 'entrega' && !coletasPendentes.length && rota.status !== 'concluida' && (
                <button className="btn-ghost !px-2 text-xs" onClick={() => setAcao({ p, modo: 'entrega' })}>Abrir</button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function CartaoParada({ p }: { p: Parada }) {
  const destino = p.lat != null ? `${p.lat},${p.lng}` : encodeURIComponent(`${p.endereco}, ${p.cep}, São Paulo`);
  return (
    <div className="mt-2">
      <p className="text-xl font-semibold">{p.nome}</p>
      <p className="text-ink-soft">{p.endereco}{p.complemento ? ` - ${p.complemento}` : ''}{p.bairro ? ` · ${p.bairro}` : ''}</p>
      {p.observacao && p.resultado === 'pendente' && <p className="mt-1 text-sm"><strong>Obs.:</strong> {p.observacao}</p>}
      <p className="mt-1 text-sm text-ink-soft">Previsto para {hm(p.hora_prevista)}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <a className="btn-line py-2 text-sm" href={`https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`} target="_blank" rel="noreferrer"><Navigation size={16} aria-hidden /> Waze</a>
        <a className="btn-line py-2 text-sm" href={`https://www.google.com/maps/dir/?api=1&destination=${destino}`} target="_blank" rel="noreferrer"><MapPin size={16} aria-hidden /> Google Maps</a>
        {p.telefone && <a className="btn-line py-2 text-sm" href={`tel:+55${p.telefone}`}><Phone size={16} aria-hidden /> Ligar</a>}
      </div>
    </div>
  );
}

function Tela({ titulo, fechar, children }: { titulo: string; fechar: () => void; children: React.ReactNode }) {
  return (
    <div>
      <button className="btn-ghost -ml-3" onClick={fechar}><ChevronLeft size={18} aria-hidden /> Voltar</button>
      <h1 className="mt-1 text-2xl font-semibold">{titulo}</h1>
      <div className="mt-4 grid gap-4">{children}</div>
    </div>
  );
}

function FotoCampo({ rotulo, foto, setFoto }: { rotulo: string; foto: Blob | null; setFoto: (b: Blob | null) => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState('');
  const url = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  return (
    <div>
      <span className="field">{rotulo}</span>
      {url ? (
        <div className="relative">
          <img src={url} alt="Foto registrada" className="max-h-64 w-full rounded-lg object-cover" />
          <button type="button" className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white" onClick={() => setFoto(null)} aria-label="Tirar outra foto"><X size={16} /></button>
        </div>
      ) : (
        <button type="button" className="btn-line w-full py-6" onClick={() => entrada.current?.click()}><Camera size={20} aria-hidden /> Tirar foto</button>
      )}
      {erro && <p className="mt-1 text-sm text-red-700">{erro}</p>}
      <input ref={entrada} type="file" accept="image/*" capture="environment" className="hidden"
        onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { setFoto(await prepararArquivo(f)); setErro(''); } catch (x) { setErro((x as Error).message); } }} />
    </div>
  );
}

// ---------- Coleta ----------
function TelaColeta({ rota, p, fechar }: { rota: Rota; p: Parada; fechar: () => void }) {
  const pedidos = ((p.volumes ?? []) as PedidoColeta[]).filter(x => ['criado', 'aguardando_coleta', 'coletado'].includes(x.status));
  const [lidos, setLidos] = useState<Set<string>>(new Set());
  const [lendo, setLendo] = useState(false);
  const [digitado, setDigitado] = useState('');
  const [aviso, setAviso] = useState('');

  const marcar = (codigo: string) => {
    const c = normalizarCodigo(codigo);
    const ped = pedidos.find(x => x.codigo === c || (x.volumes ?? []).includes(c) || c.startsWith(x.codigo + '-'));
    if (!ped) { setAviso(`A etiqueta ${c} não é desta coleta.`); return; }
    setAviso('');
    setLidos(prev => { const n = new Set(prev); if (c === ped.codigo) (ped.volumes ?? [c]).forEach(v => n.add(v)); else n.add(c); return n; });
  };
  const completo = (x: PedidoColeta) => (x.volumes ?? []).every(v => lidos.has(v));
  const algum = (x: PedidoColeta) => (x.volumes ?? []).some(v => lidos.has(v));
  const coletados = pedidos.filter(algum);

  const confirmar = async () => {
    const faltam = pedidos.length - coletados.length;
    if (faltam && !confirm(`${faltam} pedido(s) não foram lidos e vão ficar para outra rota. Confirmar a coleta assim?`)) return;
    await enfileirar({ id: uid(), tipo: 'coleta', parada: p.id, rota: rota.id, rpc: 'registrar_coleta', arquivos: [],
      args: { p_parada: p.id, p_codigos: coletados.map(x => x.codigo), p_lat: posicao.lat, p_lng: posicao.lng, p_quando: new Date().toISOString() } });
    fechar();
  };

  return (
    <Tela titulo={`Coleta em ${p.nome}`} fechar={fechar}>
      {lendo && <Leitor aoLer={marcar} fechar={() => setLendo(false)} />}
      <CartaoParada p={p} />
      <button className="btn-signal py-3" onClick={() => setLendo(true)}><ScanLine size={18} aria-hidden /> Ler etiquetas</button>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (digitado.trim()) { marcar(digitado); setDigitado(''); } }}>
        <input className="input flex-1" placeholder="Ou digite o código da etiqueta" value={digitado} onChange={e => setDigitado(e.target.value.toUpperCase())} />
        <button className="btn-line">Marcar</button>
      </form>
      {aviso && <Aviso tom="erro">{aviso}</Aviso>}
      <div className="card divide-y divide-line">
        <p className="px-4 py-3 font-semibold">{coletados.length} de {pedidos.length} pedidos lidos</p>
        {pedidos.map(x => (
          <div key={x.codigo} className="flex items-center gap-3 px-4 py-2.5">
            {completo(x) ? <CheckCircle2 size={20} className="text-emerald-600" aria-label="Lido" /> : algum(x) ? <Package size={20} className="text-amber-600" aria-label="Lido em parte" /> : <Package size={20} className="text-ink-soft" aria-label="Falta ler" />}
            <span className="flex-1"><strong className="font-mono text-sm">{x.codigo}</strong><span className="block text-sm text-ink-soft">{x.destinatario}</span></span>
            <span className="text-xs text-ink-soft">{(x.volumes ?? []).filter(v => lidos.has(v)).length}/{(x.volumes ?? []).length} vol.</span>
          </div>
        ))}
      </div>
      <button className="btn-signal py-3" disabled={!coletados.length} onClick={confirmar}>Confirmar coleta de {coletados.length} pedido(s)</button>
    </Tela>
  );
}

// ---------- Entrega ----------
function TelaEntrega({ rota, p, fechar, ocorrencia }: { rota: Rota; p: Parada; fechar: () => void; ocorrencia: () => void }) {
  const [foto, setFoto] = useState<Blob | null>(null);
  const [assinatura, setAssinatura] = useState<Blob | null>(null);
  const [nome, setNome] = useState('');
  const [doc, setDoc] = useState('');
  const [lendo, setLendo] = useState(false);
  const [conferido, setConferido] = useState<'' | 'ok' | 'outro'>('');
  const volumes = (p.volumes ?? []) as string[];

  const confirmar = async () => {
    const id = uid(), arquivos: Arquivo[] = [];
    const caminhoFoto = foto ? `${p.id}/foto-${id}.jpg` : null, caminhoAss = assinatura ? `${p.id}/assinatura-${id}.png` : null;
    if (foto && caminhoFoto) arquivos.push({ caminho: caminhoFoto, blob: foto });
    if (assinatura && caminhoAss) arquivos.push({ caminho: caminhoAss, blob: assinatura });
    await enfileirar({ id, tipo: 'entrega', parada: p.id, rota: rota.id, rpc: 'registrar_entrega', arquivos,
      args: { p_parada: p.id, p_recebedor: nome.trim(), p_documento: doc.trim() || null, p_foto: caminhoFoto, p_assinatura: caminhoAss, p_lat: posicao.lat, p_lng: posicao.lng, p_quando: new Date().toISOString() } });
    fechar();
  };

  return (
    <Tela titulo="Registrar entrega" fechar={fechar}>
      {lendo && <Leitor aoLer={c => { setConferido(c === p.codigo || volumes.includes(c) || c.startsWith((p.codigo ?? '') + '-') ? 'ok' : 'outro'); setLendo(false); }} fechar={() => setLendo(false)} />}
      <CartaoParada p={p} />
      <div className="card p-4 text-sm">
        <p><strong>Pacote {p.codigo}</strong> · {volumes.length} volume(s): <span className="font-mono">{volumes.join(', ')}</span></p>
        <button className="btn-ghost -ml-3 mt-1 text-sm" onClick={() => setLendo(true)}><ScanLine size={16} aria-hidden /> Conferir etiqueta</button>
        {conferido === 'ok' && <p className="text-emerald-700">Etiqueta confere com esta entrega.</p>}
        {conferido === 'outro' && <p className="font-semibold text-red-700">Essa etiqueta é de outro pacote. Confira antes de entregar.</p>}
      </div>
      <FotoCampo rotulo="Foto do pacote entregue" foto={foto} setFoto={setFoto} />
      <label className="field">Nome de quem recebeu<input value={nome} onChange={e => setNome(e.target.value)} autoComplete="off" /></label>
      <label className="field">Documento (opcional)<input value={doc} onChange={e => setDoc(e.target.value)} inputMode="numeric" /></label>
      <div><span className="field">Assinatura</span><Assinatura aoMudar={setAssinatura} /></div>
      <button className="btn-signal py-3" disabled={!nome.trim() || (!foto && !assinatura)} onClick={confirmar}><CheckCircle2 size={18} aria-hidden /> Confirmar entrega</button>
      {(!nome.trim() || (!foto && !assinatura)) && <p className="-mt-2 text-sm text-ink-soft">Para confirmar: nome de quem recebeu e a foto ou a assinatura.</p>}
      <button className="btn-ghost text-orange-700" onClick={ocorrencia}><AlertTriangle size={18} aria-hidden /> Não foi possível entregar</button>
    </Tela>
  );
}

// ---------- Ocorrência ----------
type Balcao = { id: string; nome: string; endereco: string; bairro: string | null; distancia_m: string };
function TelaOcorrencia({ rota, p, fechar }: { rota: Rota; p: Parada; fechar: () => void }) {
  const [tipo, setTipo] = useState('');
  const [obs, setObs] = useState('');
  const [foto, setFoto] = useState<Blob | null>(null);
  const [destino, setDestino] = useState<'devolver' | 'balcao' | 'nova_tentativa'>('devolver');
  const [balcoes, setBalcoes] = useState<Balcao[] | null>(null);
  const [balcao, setBalcao] = useState('');

  useEffect(() => {
    if (destino !== 'balcao' || balcoes) return;
    const lat = posicao.lat ?? p.lat, lng = posicao.lng ?? p.lng;
    if (!navigator.onLine || lat == null) { setBalcoes([]); return; }
    supabase.rpc('balcoes_proximos', { p_lat: lat, p_lng: lng }).then(({ data }) => setBalcoes((data as Balcao[]) ?? []));
  }, [destino, balcoes, p.lat, p.lng]);

  const confirmar = async () => {
    const id = uid(), caminho = foto ? `${p.id}/ocorrencia-${id}.jpg` : null;
    await enfileirar({ id, tipo: 'ocorrencia', parada: p.id, rota: rota.id, rpc: 'registrar_ocorrencia', arquivos: foto && caminho ? [{ caminho, blob: foto }] : [],
      args: { p_parada: p.id, p_tipo: tipo, p_observacao: obs.trim() || null, p_foto: caminho, p_destino: destino, p_ponto: destino === 'balcao' ? balcao : null, p_lat: posicao.lat, p_lng: posicao.lng, p_quando: new Date().toISOString() } });
    fechar();
  };

  return (
    <Tela titulo="Não foi possível entregar" fechar={fechar}>
      <p className="text-ink-soft">{p.nome} · {p.endereco}</p>
      <fieldset className="grid gap-2">
        <legend className="field">O que aconteceu</legend>
        {TIPOS_OCORRENCIA.map(([v, t]) => (
          <label key={v} className={`card flex items-center gap-3 p-3 ${tipo === v ? '!border-route ring-2 ring-route/30' : ''}`}>
            <input type="radio" name="tipo" className="h-4 w-4 accent-route" checked={tipo === v} onChange={() => setTipo(v)} /> {t}
          </label>
        ))}
      </fieldset>
      <label className="field">Detalhes<textarea className="input min-h-20" value={obs} onChange={e => setObs(e.target.value)} placeholder="Ex.: portaria fechada, tentei ligar duas vezes" /></label>
      <FotoCampo rotulo="Foto do local ou do pacote (recomendado)" foto={foto} setFoto={setFoto} />
      <fieldset className="grid gap-2">
        <legend className="field">O que fazer com o pacote</legend>
        {([['devolver', 'Devolver ao remetente'], ['balcao', 'Deixar num balcão de retirada'], ['nova_tentativa', 'Tentar de novo em outra rota']] as const).map(([v, t]) => (
          <label key={v} className={`card flex items-center gap-3 p-3 ${destino === v ? '!border-route ring-2 ring-route/30' : ''}`}>
            <input type="radio" name="destino" className="h-4 w-4 accent-route" checked={destino === v} onChange={() => setDestino(v)} /> {t}
          </label>
        ))}
      </fieldset>
      {destino === 'balcao' && (
        balcoes === null ? <p className="text-sm text-ink-soft">Buscando balcões perto de você…</p>
          : balcoes.length === 0 ? <Aviso tom="info">Nenhum balcão aprovado por perto{navigator.onLine ? '' : ' (sem internet para buscar)'}. Escolha outra opção.</Aviso>
          : <div className="grid gap-2">{balcoes.map(b => (
              <label key={b.id} className={`card flex items-center gap-3 p-3 ${balcao === b.id ? '!border-route ring-2 ring-route/30' : ''}`}>
                <input type="radio" name="balcao" className="h-4 w-4 accent-route" checked={balcao === b.id} onChange={() => setBalcao(b.id)} />
                <span className="flex-1"><strong>{b.nome}</strong><span className="block text-sm text-ink-soft">{b.endereco}{b.bairro ? ` · ${b.bairro}` : ''}</span></span>
                <span className="text-xs text-ink-soft">{(Number(b.distancia_m) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km</span>
              </label>
            ))}</div>
      )}
      <button className="btn-signal py-3" disabled={!tipo || (destino === 'balcao' && !balcao)} onClick={confirmar}>Registrar ocorrência</button>
    </Tela>
  );
}
