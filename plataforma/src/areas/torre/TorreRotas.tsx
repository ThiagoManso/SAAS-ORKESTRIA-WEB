import { useCallback, useEffect, useMemo, useState } from 'react';
import { Route, MapPin, Loader2, ChevronDown, ChevronRight, Send, Trash2, Undo2, Package, Warehouse, AlertTriangle } from 'lucide-react';
import MapaRotas from '../../components/MapaRotas';
import { Aviso } from '../../components/Shell';
import { supabase, reais } from '../../lib/supabase';
import { VEICULO } from '../../lib/motoristas';
import { CORES, capacidadePadrao, planejar, type Dados, type Diaria, type Escolha, type RotaR, type PedidoR } from '../../lib/rotas/planejar';

const amanha = () => { const d = new Date(Date.now() - 3 * 3600e3 + 86400e3); return d.toISOString().slice(0, 10); };
const hm = (s: string) => new Date(s).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
type Marcar = { tipo: 'pedido' | 'cliente' | 'motorista'; id: string; nome: string } | null;

export default function TorreRotas() {
  const [data, setData] = useState(amanha);
  const [hora, setHora] = useState('08:00');
  const [dados, setDados] = useState<Dados | null>(null);
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({});
  const [trabalhando, setTrabalhando] = useState('');
  const [msg, setMsg] = useState<{ tom: 'ok' | 'erro' | 'info'; t: string } | null>(null);
  const [semRota, setSemRota] = useState<{ pedido: string; motivo: string }[]>([]);
  const [aberta, setAberta] = useState<string | null>(null);
  const [marcar, setMarcar] = useState<Marcar>(null);
  const [diarias, setDiarias] = useState<Diaria[]>([]);
  useEffect(() => { supabase.from('diarias_veiculo').select('veiculo_tipo, nome, fator, capacidade_kg, capacidade_volumes').then(({ data }) => setDiarias((data as Diaria[]) ?? [])); }, []);

  const carregar = useCallback(async () => {
    const { data: d, error } = await supabase.rpc('dados_roteirizacao', { p_data: data });
    if (error) return setMsg({ tom: 'erro', t: 'Não foi possível carregar os dados do dia.' });
    setDados(d as Dados);
  }, [data]);
  useEffect(() => { setDados(null); setSemRota([]); carregar(); }, [carregar]);

  // Recarrega enquanto há endereços sendo localizados
  const localizando = (dados?.pedidos.filter(p => p.geo_status === 'pendente').length ?? 0) + (dados?.clientes.filter(c => c.geo_status === 'pendente').length ?? 0);
  useEffect(() => { if (!localizando) return; const t = setInterval(carregar, 8000); return () => clearInterval(t); }, [localizando, carregar]);
  // Acompanhamento: com rota em andamento, a tela se atualiza a cada 30 s
  const andando = (dados?.rotas ?? []).some(r => r.status === 'aceita' || r.status === 'em_andamento');
  useEffect(() => { if (!andando) return; const t = setInterval(carregar, 30000); return () => clearInterval(t); }, [andando, carregar]);

  const rotas = dados?.rotas ?? [];
  const rascunho = rotas.filter(r => !r.liberada_em);
  const liberadas = rotas.filter(r => r.liberada_em);
  const emRota = useMemo(() => new Set(rotas.flatMap(r => r.paradas.map(p => p.pedido_id).filter(Boolean))), [rotas]);
  const pendentes = (dados?.pedidos ?? []).filter(p => !emRota.has(p.id));
  const prontos = pendentes.filter(p => p.lat != null && dados!.clientes.find(c => c.id === p.cliente_id)?.lat != null);
  const semLocal = pendentes.filter(p => p.geo_status === 'falhou');
  const clientesSemLocal = (dados?.clientes ?? []).filter(c => c.geo_status === 'falhou' && pendentes.some(p => p.cliente_id === c.id));
  const nomeMotorista = (id: string) => dados?.motoristas.find(m => m.id === id)?.nome ?? '—';
  const livres = (dados?.motoristas ?? []).filter(m => !m.com_rota_liberada);
  const escolhidos = Object.values(escolhas).filter(e => livres.some(m => m.id === e.motoristaId));

  const alternar = (id: string, tipo: string) => setEscolhas(prev => {
    const n = { ...prev };
    if (n[id]) delete n[id]; else { const c = capacidadePadrao(tipo, diarias); n[id] = { motoristaId: id, capacidadeKg: c.kg, capacidadeVolumes: c.volumes }; }
    return n;
  });

  const saidaData = () => new Date(`${data}T${hora}:00-03:00`);

  const roteirizar = async () => {
    if (!dados) return;
    if (rascunho.length && !confirm('Já existe um rascunho para este dia. Roteirizar de novo substitui o rascunho (as rotas liberadas ficam como estão).')) return;
    setMsg(null); setSemRota([]);
    const pedidosDoDia = [...pendentes, ...(dados.pedidos.filter(p => rascunho.some(r => r.paradas.some(pa => pa.pedido_id === p.id))))];
    try {
      const plano = await planejar({ dados, escolhas: escolhidos, saida: saidaData(), pedidos: pedidosDoDia, aviso: setTrabalhando });
      await salvar(plano.rotas, plano.semRota, plano.fonte);
    } catch (e) { setMsg({ tom: 'erro', t: (e as Error).message }); }
    setTrabalhando('');
  };

  const salvar = async (rotasNovas: Awaited<ReturnType<typeof planejar>>['rotas'], sr: { pedido: string; motivo: string }[], fonte: string) => {
    setTrabalhando('Salvando o plano…');
    const { error } = await supabase.rpc('salvar_plano', { p_data: data, p_hora_saida: saidaData().toISOString(), p_rotas: rotasNovas });
    if (error) throw new Error(error.message);
    setSemRota(sr);
    await carregar();
    setMsg({ tom: sr.length ? 'info' : 'ok', t: `${rotasNovas.length} rota(s) planejada(s).${sr.length ? ` ${sr.length} pedido(s) ficaram sem rota (lista abaixo).` : ''}${fonte === 'reta' ? ' O serviço de ruas não respondeu: distâncias estimadas em linha reta.' : ''}` });
  };

  const mover = async (pedidoId: string, destino: string) => {
    if (!dados) return;
    const fixos = new Map<string, string>();
    rascunho.forEach(r => r.paradas.forEach(p => p.pedido_id && fixos.set(p.pedido_id, r.motorista_id)));
    fixos.set(pedidoId, destino);
    const motoristas = [...new Set([...rascunho.map(r => r.motorista_id), destino])];
    const esc = motoristas.map(id => escolhas[id] ?? (() => { const c = capacidadePadrao(dados.motoristas.find(m => m.id === id)!.veiculo_tipo, diarias); return { motoristaId: id, capacidadeKg: c.kg, capacidadeVolumes: c.volumes }; })());
    const ped = dados.pedidos.filter(p => fixos.has(p.id));
    setMsg(null);
    try {
      const saidaRasc = rascunho[0]?.hora_saida ? new Date(rascunho[0].hora_saida) : saidaData();
      const plano = await planejar({ dados, escolhas: esc, saida: saidaRasc, pedidos: ped, fixos, aviso: setTrabalhando });
      await salvar(plano.rotas, plano.semRota, plano.fonte);
    } catch (e) { setMsg({ tom: 'erro', t: (e as Error).message }); }
    setTrabalhando('');
  };

  const acao = async (fn: string, args: Record<string, unknown>, ok: string, pergunta?: string) => {
    if (pergunta && !confirm(pergunta)) return;
    setTrabalhando('Salvando…');
    const { error } = await supabase.rpc(fn, args);
    setTrabalhando('');
    if (error) return setMsg({ tom: 'erro', t: error.message });
    setMsg({ tom: 'ok', t: ok }); setSemRota([]); carregar();
  };

  const clicarMapa = async (lat: number, lng: number) => {
    if (!marcar) return;
    const { error } = await supabase.rpc('corrigir_localizacao', { p_tipo: marcar.tipo, p_id: marcar.id, p_lat: lat, p_lng: lng });
    setMsg(error ? { tom: 'erro', t: error.message } : { tom: 'ok', t: `Localização de ${marcar.nome} marcada.` });
    setMarcar(null); carregar();
  };

  if (!dados) return <p className="text-ink-soft">Carregando…</p>;

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="field">Dia das entregas<input type="date" value={data} onChange={e => setData(e.target.value)} /></label>
        <label className="field">Saída<input type="time" value={hora} onChange={e => setHora(e.target.value)} /></label>
        {trabalhando && <span className="flex items-center gap-2 pb-2.5 text-sm text-ink-soft"><Loader2 size={16} className="animate-spin" aria-hidden />{trabalhando}</span>}
      </div>
      {msg && <div className="mt-4"><Aviso tom={msg.tom}>{msg.t}</Aviso></div>}
      {marcar && <div className="mt-4"><Aviso tom="info">Clique no mapa onde fica {marcar.nome}. <button className="ml-2 underline" onClick={() => setMarcar(null)}>Cancelar</button></Aviso></div>}

      <div className="mt-5 grid gap-5 lg:grid-cols-[380px_1fr]">
        <div className="grid content-start gap-4">
          {/* Pedidos */}
          <section className="card p-4">
            <h3 className="flex items-center gap-2 font-semibold"><Package size={18} aria-hidden /> Pedidos sem rota</h3>
            <p className="mt-1 text-sm text-ink-soft">
              <strong className="text-ink">{prontos.length}</strong> prontos para roteirizar
              {localizando > 0 && <> · {localizando} sendo localizados</>}
              {semLocal.length > 0 && <> · <span className="text-red-700">{semLocal.length} sem localização</span></>}
            </p>
            {(semLocal.length > 0 || clientesSemLocal.length > 0) && (
              <ul className="mt-3 grid gap-2 text-sm">
                {clientesSemLocal.map(c => (
                  <li key={c.id} className="flex items-start gap-2 rounded-lg bg-red-50 p-2">
                    <Warehouse size={16} className="mt-0.5 shrink-0 text-red-700" aria-hidden />
                    <span className="flex-1">Coleta de {c.nome}<span className="block text-ink-soft">{c.endereco}</span></span>
                    <button className="btn-ghost !px-2 text-xs" onClick={() => setMarcar({ tipo: 'cliente', id: c.id, nome: `a coleta de ${c.nome}` })}><MapPin size={14} aria-hidden /> Marcar</button>
                  </li>
                ))}
                {semLocal.map(p => (
                  <li key={p.id} className="flex items-start gap-2 rounded-lg bg-red-50 p-2">
                    <MapPin size={16} className="mt-0.5 shrink-0 text-red-700" aria-hidden />
                    <span className="flex-1">{p.destinatario_nome}<span className="block text-ink-soft">{p.logradouro}, {p.numero}{p.bairro ? ` · ${p.bairro}` : ''} · {p.cep.replace(/^(\d{5})/, '$1-')}</span></span>
                    <button className="btn-ghost !px-2 text-xs" onClick={() => setMarcar({ tipo: 'pedido', id: p.id, nome: p.destinatario_nome })}><MapPin size={14} aria-hidden /> Marcar</button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Motoristas */}
          <section className="card p-4">
            <h3 className="font-semibold">Quem trabalha no dia</h3>
            {livres.length === 0 ? <p className="mt-1 text-sm text-ink-soft">Nenhum motorista aprovado disponível. Aprove cadastros na aba Motoristas.</p> : (
              <ul className="mt-2 grid gap-2">
                {livres.map(m => {
                  const e = escolhas[m.id];
                  return (
                    <li key={m.id} className={`rounded-lg border p-2.5 ${e ? 'border-route bg-route/5' : 'border-line'}`}>
                      <label className="flex items-center gap-2.5 text-sm">
                        <input type="checkbox" className="h-4 w-4 accent-route" checked={!!e} onChange={() => alternar(m.id, m.veiculo_tipo)} />
                        <span className="flex-1"><strong>{m.nome}</strong> · {VEICULO[m.veiculo_tipo]}{m.placa ? ` ${m.placa}` : ''}</span>
                      </label>
                      {e && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 pl-6 text-xs text-ink-soft">
                          Leva até
                          <input className="input !w-16 !py-1 text-xs" type="number" min={1} value={e.capacidadeKg} onChange={x => setEscolhas({ ...escolhas, [m.id]: { ...e, capacidadeKg: Number(x.target.value) } })} aria-label="Capacidade em kg" /> kg e
                          <input className="input !w-16 !py-1 text-xs" type="number" min={1} value={e.capacidadeVolumes} onChange={x => setEscolhas({ ...escolhas, [m.id]: { ...e, capacidadeVolumes: Number(x.target.value) } })} aria-label="Capacidade em volumes" /> volumes
                          {m.lat == null && <span className="basis-full">Sem base localizada: a rota começa na primeira coleta. <button className="underline" onClick={() => setMarcar({ tipo: 'motorista', id: m.id, nome: `a base de ${m.nome}` })}>Marcar base</button></span>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <button className="btn-signal mt-3 w-full" disabled={!!trabalhando || !escolhidos.length || !(prontos.length || rascunho.length)} onClick={roteirizar}>
              <Route size={16} aria-hidden /> Roteirizar {prontos.length + rascunho.reduce((s, r) => s + r.entregas, 0)} pedidos
            </button>
          </section>

          {semRota.length > 0 && (
            <section className="card border-orange-300 p-4">
              <h3 className="flex items-center gap-2 font-semibold"><AlertTriangle size={18} className="text-orange-600" aria-hidden /> Ficaram sem rota</h3>
              <ul className="mt-2 grid gap-1 text-sm">
                {semRota.map(s => <li key={s.pedido}>{dados.pedidos.find(p => p.id === s.pedido)?.destinatario_nome ?? 'Pedido'}: <span className="text-ink-soft">{s.motivo}</span></li>)}
              </ul>
            </section>
          )}

          {/* Rotas */}
          {rotas.length > 0 && (
            <section className="grid gap-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Rotas do dia</h3>
                {rascunho.length > 0 && <button className="btn-ghost text-sm text-red-700" disabled={!!trabalhando} onClick={() => acao('descartar_plano', { p_data: data }, 'Rascunho descartado.', 'Descartar o rascunho deste dia?')}><Trash2 size={14} aria-hidden /> Descartar rascunho</button>}
              </div>
              {rotas.map(r => <CartaoRota key={r.id} r={r} nome={nomeMotorista(r.motorista_id)} aberta={aberta === r.id} alternar={() => setAberta(aberta === r.id ? null : r.id)}
                outras={rascunho.filter(x => x.id !== r.id).map(x => ({ id: x.motorista_id, nome: nomeMotorista(x.motorista_id) }))}
                mover={mover} recolher={() => acao('recolher_rota', { p_id: r.id }, 'Rota voltou para o rascunho.')} ocupado={!!trabalhando} />)}
              {rascunho.length > 0 && (
                <button className="btn-signal w-full" disabled={!!trabalhando} onClick={() => acao('liberar_rotas', { p_data: data }, `${rascunho.length} rota(s) liberada(s) para os motoristas.`,
                  `Liberar ${rascunho.length} rota(s) para os motoristas? Os pedidos passam para "aguardando coleta".`)}>
                  <Send size={16} aria-hidden /> Liberar {rascunho.length} rota(s)
                </button>
              )}
              {liberadas.length > 0 && rascunho.length === 0 && <p className="text-sm text-ink-soft">Rotas liberadas. Os motoristas aceitam e seguem a rota pelo app (Etapa 6).</p>}
            </section>
          )}
        </div>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <MapaRotas rotas={rotas} pendentes={pendentes as PedidoR[]} clientes={dados.clientes} destaque={aberta} modoMarcar={!!marcar} aoClicar={clicarMapa} />
          <p className="mt-2 text-xs text-ink-soft">Quadrado: coleta no cliente · círculo numerado: entrega na ordem da rota · cinza: pedido ainda sem rota.</p>
        </div>
      </div>
    </div>
  );
}

function CartaoRota({ r, nome, aberta, alternar, outras, mover, recolher, ocupado }: {
  r: RotaR; nome: string; aberta: boolean; alternar: () => void; outras: { id: string; nome: string }[];
  mover: (pedido: string, destino: string) => void; recolher: () => void; ocupado: boolean;
}) {
  const cor = CORES[r.cor % CORES.length];
  const fim = r.paradas.at(-1)?.saida_prevista;
  let n = 0;
  return (
    <div className="card overflow-hidden" style={{ borderLeft: `5px solid ${cor}` }}>
      <button className="flex w-full items-start gap-2 p-3 text-left" onClick={alternar} aria-expanded={aberta}>
        {aberta ? <ChevronDown size={18} className="mt-0.5" aria-hidden /> : <ChevronRight size={18} className="mt-0.5" aria-hidden />}
        <span className="flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <strong>{nome}</strong>
            <span className="text-sm text-ink-soft">{VEICULO[r.veiculo_tipo]}</span>
            {r.liberada_em ? <span className="chip bg-emerald-100 text-emerald-900">{r.status === 'planejada' ? 'Liberada' : r.status === 'aceita' ? 'Aceita' : r.status === 'em_andamento' ? 'Em andamento' : 'Concluída'}</span> : <span className="chip bg-paper">Rascunho</span>}
          </span>
          {r.liberada_em && r.status !== 'planejada' && (() => {
            const ent = r.paradas.filter(p => p.tipo === 'entrega'), ok = ent.filter(p => p.resultado === 'entregue').length, oc = ent.filter(p => p.resultado === 'ocorrencia').length;
            return (
              <span className="mt-2 block">
                <span className="flex h-2 overflow-hidden rounded-full bg-line"><span className="bg-emerald-500" style={{ width: `${ent.length ? ok / ent.length * 100 : 0}%` }} /><span className="bg-orange-500" style={{ width: `${ent.length ? oc / ent.length * 100 : 0}%` }} /></span>
                <span className="mt-1 block text-sm"><strong>{ok}</strong> entregues · <strong>{oc}</strong> ocorrências · {ent.length - ok - oc} a fazer{r.posicao_em ? ` · posição às ${hm(r.posicao_em)}` : ''}</span>
              </span>
            );
          })()}
          <span className="mt-1 block text-sm text-ink-soft">
            {r.entregas} entregas · {Number(r.peso_kg).toLocaleString('pt-BR')} kg · {Number(r.km_previsto).toLocaleString('pt-BR')} km · {r.paradas[0] && hm(r.hora_saida)}–{fim && hm(fim)} · diária {reais(r.repasse_previsto_centavos)}
          </span>
        </span>
      </button>
      {aberta && (
        <div className="border-t border-line">
          <ol className="max-h-80 overflow-y-auto text-sm">
            {r.paradas.map(p => (
              <li key={p.id} className="flex items-start gap-2 border-b border-line/60 px-3 py-2 last:border-0">
                <span className="w-11 shrink-0 font-mono text-xs leading-5 text-ink-soft" title={p.hora_real ? `Previsto ${hm(p.hora_prevista)}` : undefined}>{hm(p.hora_real ?? p.hora_prevista)}</span>
                {p.tipo === 'coleta'
                  ? <span className="flex-1"><strong>Coleta</strong><span className="block text-ink-soft">{p.endereco}</span></span>
                  : <span className="flex-1"><strong>{++n}. {p.destinatario_nome}</strong><span className="block text-ink-soft">{p.endereco}</span>
                      {p.resultado !== 'pendente' && <span className={`block text-xs font-semibold ${p.resultado === 'entregue' ? 'text-emerald-700' : 'text-orange-700'}`}>{p.resultado === 'entregue' ? 'Entregue' : `Ocorrência${p.observacao_parada ? `: ${p.observacao_parada}` : ''}`}</span>}</span>}
                {p.tipo === 'entrega' && !r.liberada_em && outras.length > 0 && (
                  <select className="input !w-28 !py-1 text-xs" value="" disabled={ocupado} onChange={e => e.target.value && mover(p.pedido_id!, e.target.value)} aria-label="Mover para outra rota">
                    <option value="">Mover…</option>
                    {outras.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
                  </select>
                )}
              </li>
            ))}
          </ol>
          {r.liberada_em && r.status === 'planejada' && (
            <div className="p-3"><button className="btn-ghost text-sm" disabled={ocupado} onClick={recolher}><Undo2 size={14} aria-hidden /> Voltar para rascunho</button></div>
          )}
        </div>
      )}
    </div>
  );
}
