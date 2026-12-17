import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, MessageCircle } from 'lucide-react';
import Modal from '../../components/Modal';
import { Aviso } from '../../components/Shell';
import { supabase } from '../../lib/supabase';
import { formatarCep } from '../../lib/cep';
import { SITUACAO_PONTO, TIPOS_PONTO, formatarCnpj, textoHorario, type Horario } from '../../lib/pontos';
import { formatarTel } from '../../lib/motoristas';

type P = {
  id: string; nome: string; razao_social: string | null; cnpj: string; tipo: string; responsavel: string; telefone: string; email: string | null;
  cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string | null; horario: Horario; capacidade_dia: number;
  faz_retirada: boolean; faz_postagem: boolean; situacao: string; motivo: string | null; geo_status: string; lat: number | null; lng: number | null;
  termos_versao: string | null; criado_em: string;
};
const FILTROS = [['pendente', 'Aguardando análise'], ['em_ajuste', 'Aguardando ajuste'], ['aprovado', 'Aprovados'], ['bloqueado', 'Bloqueados']] as const;
const COR: Record<string, string> = { pendente: '#D4A017', em_ajuste: '#E4572E', aprovado: '#17A398', bloqueado: '#5B6B80' };

export default function TorrePontos() {
  const [lista, setLista] = useState<P[]>([]);
  const [filtro, setFiltro] = useState<string>('pendente');
  const [aberto, setAberto] = useState<string | null>(null);
  const [marcar, setMarcar] = useState<P | null>(null);
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro' | 'info'; t: string } | null>(null);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.rpc('pontos_torre');
    if (error) return setMsg({ tom: 'erro', t: 'Não foi possível carregar os balcões.' });
    setLista((data as P[]) ?? []);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  const localizando = lista.some(p => p.geo_status === 'pendente');
  useEffect(() => { if (!localizando) return; const t = setInterval(carregar, 8000); return () => clearInterval(t); }, [localizando, carregar]);

  const contagem = useMemo(() => { const c: Record<string, number> = {}; lista.forEach(p => { c[p.situacao] = (c[p.situacao] ?? 0) + 1; }); return c; }, [lista]);
  const visiveis = lista.filter(p => p.situacao === filtro);
  const atual = lista.find(p => p.id === aberto) ?? null;

  const clicarMapa = async (lat: number, lng: number) => {
    if (!marcar) return;
    const { error } = await supabase.rpc('corrigir_localizacao', { p_tipo: 'ponto', p_id: marcar.id, p_lat: lat, p_lng: lng });
    setMsg(error ? { tom: 'erro', t: error.message } : { tom: 'ok', t: `Localização de ${marcar.nome} marcada.` });
    setMarcar(null); carregar();
  };

  return (
    <div>
      <p className="text-ink-soft">
        <strong className="text-ink">{contagem.aprovado ?? 0}</strong> balcões aprovados aparecem no mapa do site. Lojistas se cadastram em orkestria-plataforma.vercel.app/entrar?ponto
        (botão "Seja um ponto de retirada" do site).
      </p>
      {msg && <div className="mt-4"><Aviso tom={msg.tom}>{msg.t}</Aviso></div>}
      {marcar && <div className="mt-4"><Aviso tom="info">Clique no mapa onde fica {marcar.nome}. <button className="ml-2 underline" onClick={() => setMarcar(null)}>Cancelar</button></Aviso></div>}

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
        <div>
          <div className="flex flex-wrap gap-2">
            {FILTROS.map(([k, t]) => (
              <button key={k} onClick={() => setFiltro(k)} aria-pressed={filtro === k}
                className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${filtro === k ? 'border-ink bg-ink text-white' : 'border-line text-ink-soft hover:text-ink'}`}>
                {t} <span className="ml-1 opacity-70">{contagem[k] ?? 0}</span>
              </button>
            ))}
          </div>
          <div className="card mt-4 overflow-x-auto">
            {visiveis.length === 0 ? <p className="p-6 text-ink-soft">Nenhum balcão nesta situação.</p> : (
              <table className="tbl">
                <thead><tr><th>Balcão</th><th>Bairro</th><th>Mapa</th><th></th></tr></thead>
                <tbody>
                  {visiveis.map(p => (
                    <tr key={p.id}>
                      <td><span className="font-semibold">{p.nome}</span><span className="block text-sm text-ink-soft">{TIPOS_PONTO[p.tipo]}</span></td>
                      <td className="text-sm">{p.bairro ?? '—'}</td>
                      <td className="text-sm">{p.lat != null ? (p.geo_status === 'manual' ? 'Marcado à mão' : p.geo_status === 'aproximado' ? 'Aproximado' : 'Localizado')
                        : p.geo_status === 'pendente' ? 'Localizando…' : <button className="text-red-700 underline" onClick={() => setMarcar(p)}>Marcar</button>}</td>
                      <td className="text-right"><button className="btn-line py-1.5" onClick={() => setAberto(p.id)}>{p.situacao === 'pendente' ? 'Analisar' : 'Abrir'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
        <MapaPontos pontos={lista} destaque={aberto} modoMarcar={!!marcar} aoClicar={clicarMapa} />
      </div>

      <Modal titulo={atual?.nome ?? ''} aberto={!!atual} fechar={() => setAberto(null)} largo>
        {atual && <Analise p={atual} atualizar={carregar} fechar={() => setAberto(null)} marcar={() => { setMarcar(atual); setAberto(null); }} />}
      </Modal>
    </div>
  );
}

function Analise({ p, atualizar, fechar, marcar }: { p: P; atualizar: () => unknown; fechar: () => void; marcar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const decidir = async (decisao: string) => {
    setErro('');
    if ((decisao === 'ajuste' || decisao === 'bloquear') && !motivo.trim()) return setErro('Escreva para o balcão o que ele precisa fazer.');
    setOcupado(true);
    const { error } = await supabase.rpc('analisar_ponto', { p_id: p.id, p_decisao: decisao, p_motivo: motivo.trim() || null });
    setOcupado(false);
    if (error) return setErro(error.message);
    await atualizar(); fechar();
  };
  const linha = (r: string, v: React.ReactNode) => <div><dt className="text-sm text-ink-soft">{r}</dt><dd className="font-medium">{v ?? '—'}</dd></div>;
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`chip ${SITUACAO_PONTO[p.situacao]?.cor}`}>{SITUACAO_PONTO[p.situacao]?.rotulo}</span>
        <span className="text-sm text-ink-soft">Cadastrado em {new Date(p.criado_em).toLocaleDateString('pt-BR')}</span>
        <a className="btn-ghost ml-auto text-sm" href={`https://wa.me/55${p.telefone}`} target="_blank" rel="noreferrer"><MessageCircle size={16} aria-hidden /> WhatsApp</a>
      </div>
      {p.motivo && <Aviso tom="info">Mensagem enviada ao balcão: {p.motivo}</Aviso>}
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {linha('CNPJ', <a className="text-route underline" href={`https://solucoes.receita.fazenda.gov.br/servicos/cnpjreva/cnpjreva_solicitacao.asp?cnpj=${p.cnpj}`} target="_blank" rel="noreferrer">{formatarCnpj(p.cnpj)}</a>)}
        {linha('Razão social', p.razao_social)}
        {linha('Tipo', TIPOS_PONTO[p.tipo])}
        {linha('Responsável', p.responsavel)}
        {linha('WhatsApp', formatarTel(p.telefone))}
        {linha('E-mail', p.email)}
        <div className="col-span-2 sm:col-span-3">{linha('Endereço', `${p.logradouro}, ${p.numero}${p.complemento ? ` - ${p.complemento}` : ''}${p.bairro ? ` · ${p.bairro}` : ''} · ${formatarCep(p.cep)}`)}</div>
        <div className="col-span-2 sm:col-span-3">{linha('Horário', textoHorario(p.horario))}</div>
        {linha('Pacotes por dia', `até ${p.capacidade_dia}`)}
        {linha('Serviços', [p.faz_retirada && 'Retirada', p.faz_postagem && 'Postagem'].filter(Boolean).join(' e '))}
        {linha('Mapa', p.lat != null ? 'Localizado' : 'Sem localização')}
      </dl>
      <button className="btn-ghost -mt-2 justify-self-start text-sm" onClick={marcar}><MapPin size={14} aria-hidden /> {p.lat != null ? 'Ajustar posição no mapa' : 'Marcar no mapa'}</button>
      <div className="border-t border-line pt-5">
        <label className="field">Mensagem para o balcão (obrigatória para pedir ajuste ou bloquear)
          <textarea className="input min-h-20" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ex.: o CNPJ informado não corresponde ao endereço." />
        </label>
        {erro && <div className="mt-3"><Aviso tom="erro">{erro}</Aviso></div>}
        <div className="mt-4 flex flex-wrap gap-2">
          {p.situacao === 'pendente' && <button className="btn-signal" disabled={ocupado || p.lat == null} onClick={() => decidir('aprovar')}>Aprovar balcão</button>}
          {p.situacao === 'pendente' && <button className="btn-line" disabled={ocupado} onClick={() => decidir('ajuste')}>Pedir ajuste</button>}
          {p.situacao === 'bloqueado' && <button className="btn-line" disabled={ocupado} onClick={() => decidir('reativar')}>Reativar</button>}
          {p.situacao !== 'bloqueado' && <button className="btn-ghost text-red-700" disabled={ocupado} onClick={() => decidir('bloquear')}>Bloquear</button>}
        </div>
        {p.situacao === 'pendente' && p.lat == null && <p className="mt-2 text-sm text-ink-soft">Para aprovar, o balcão precisa estar localizado no mapa.</p>}
      </div>
    </div>
  );
}

function MapaPontos({ pontos, destaque, modoMarcar, aoClicar }: { pontos: P[]; destaque: string | null; modoMarcar: boolean; aoClicar: (lat: number, lng: number) => void }) {
  const caixa = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const camada = useRef<L.LayerGroup | null>(null);
  const clique = useRef(aoClicar); clique.current = aoClicar;
  const enquadrado = useRef('');
  useEffect(() => {
    const m = L.map(caixa.current!).setView([-23.5505, -46.6333], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    m.on('click', e => clique.current(e.latlng.lat, e.latlng.lng));
    mapa.current = m; camada.current = L.layerGroup().addTo(m);
    const obs = new ResizeObserver(() => m.invalidateSize()); obs.observe(caixa.current!);
    return () => { obs.disconnect(); m.remove(); };
  }, []);
  useEffect(() => { if (caixa.current) caixa.current.style.cursor = modoMarcar ? 'crosshair' : ''; }, [modoMarcar]);
  useEffect(() => {
    const g = camada.current, m = mapa.current; if (!g || !m) return;
    g.clearLayers();
    const pts = pontos.filter(p => p.lat != null && p.lng != null);
    for (const p of pts) {
      L.circleMarker([p.lat!, p.lng!], { radius: destaque === p.id ? 10 : 7, color: '#fff', weight: 2, fillColor: COR[p.situacao] ?? '#5B6B80', fillOpacity: 0.95 })
        .bindTooltip(`${p.nome} · ${SITUACAO_PONTO[p.situacao]?.rotulo}`).addTo(g);
    }
    const sig = pts.map(p => p.id).join();
    if (pts.length && sig !== enquadrado.current) { m.invalidateSize(); m.fitBounds(L.latLngBounds(pts.map(p => [p.lat!, p.lng!] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 15 }); enquadrado.current = sig; }
  }, [pontos, destaque]);
  return (
    <div>
      <div ref={caixa} className="h-[460px] w-full rounded-xl border border-line" role="application" aria-label="Mapa dos balcões" />
      <p className="mt-2 flex flex-wrap gap-4 text-xs text-ink-soft">
        {Object.entries(SITUACAO_PONTO).map(([k, v]) => <span key={k} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: COR[k] }} />{v.rotulo}</span>)}
      </p>
    </div>
  );
}
