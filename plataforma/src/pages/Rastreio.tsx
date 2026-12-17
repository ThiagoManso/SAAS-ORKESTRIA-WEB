import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PackageCheck, Truck, Warehouse, PackageOpen, CircleAlert } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { STATUS } from '../lib/pedidos';
import { Logo } from '../components/Shell';

type Rastreio = {
  codigo: string; status: string; servico: string; loja: string; bairro: string | null; cidade: string;
  entregue_em: string | null; previsao: string | null; recebedor: string | null;
  balcao?: { nome: string; endereco: string; bairro: string | null; horario: { semana?: [string, string] | null; sabado?: [string, string] | null; domingo?: [string, string] | null } } | null;
  eventos: { status: string; em: string }[];
};

const ETAPAS = [
  { k: ['criado', 'aguardando_coleta'], t: 'Pedido recebido', Icon: PackageOpen },
  { k: ['coletado', 'no_hub'], t: 'Com a Orkestria', Icon: Warehouse },
  { k: ['em_rota', 'ocorrencia'], t: 'Saiu para entrega', Icon: Truck },
  { k: ['entregue'], t: 'Entregue', Icon: PackageCheck },
];

const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export default function RastreioPublico() {
  const { codigo } = useParams();
  const nav = useNavigate();
  const [r, setR] = useState<Rastreio | null | undefined>(undefined);
  const [busca, setBusca] = useState(codigo ?? '');

  useEffect(() => {
    if (!codigo) { setR(null); return; }
    setR(undefined);
    supabase.rpc('rastrear', { p_codigo: codigo }).then(({ data }) => setR((data as Rastreio) ?? null));
  }, [codigo]);

  const etapaAtual = r ? ETAPAS.findIndex(e => e.k.includes(r.status)) : -1;
  const buscar = (e: React.FormEvent) => { e.preventDefault(); if (busca.trim()) nav(`/r/${busca.trim().toUpperCase()}`); };

  return (
    <div className="min-h-screen">
      <header className="bg-ink"><div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4"><a href="https://www.orkestriaos.com.br" aria-label="Ir para o site"><Logo light /></a><a href="https://www.orkestriaos.com.br" className="text-sm text-[#B7C2D3] hover:text-white">orkestriaos.com.br</a></div></header>
      <main className="mx-auto max-w-3xl px-4 py-10">
        <form onSubmit={buscar} className="flex gap-2">
          <label className="flex-1"><span className="sr-only">Código de rastreio</span>
            <input className="input w-full font-mono uppercase" placeholder="Código de rastreio" value={busca} onChange={e => setBusca(e.target.value)} />
          </label>
          <button className="btn-signal">Rastrear</button>
        </form>

        {r === undefined && codigo && <p className="mt-10 text-ink-soft">Buscando…</p>}
        {r === null && codigo && (
          <div className="card mt-8 flex items-start gap-3 p-6">
            <CircleAlert className="shrink-0 text-red-600" aria-hidden />
            <div><h1 className="text-xl font-semibold">Código não encontrado</h1><p className="mt-1 text-ink-soft">Confira se o código está igual ao da etiqueta ou do e-mail da loja.</p></div>
          </div>
        )}

        {r && (
          <div className="card mt-8 p-6 md:p-8">
            <p className="text-sm text-ink-soft">Pedido de {r.loja}</p>
            <h1 className="mt-1 font-mono text-3xl font-bold">{r.codigo}</h1>
            <p className="mt-2 text-lg font-semibold">{STATUS[r.status]?.t ?? r.status}{r.entregue_em ? ` em ${quando(r.entregue_em)}` : ''}{r.recebedor ? ` · recebido por ${r.recebedor}` : ''}</p>
            {r.previsao && !r.entregue_em && r.status !== 'ocorrencia' && <p className="text-ink-soft">Previsão de chegada: {quando(r.previsao)}</p>}
            {r.balcao && (
              <div className="mt-4 rounded-xl border-2 border-route bg-route/5 p-4">
                <p className="font-semibold">Retire seu pacote em {r.balcao.nome}</p>
                <p className="text-sm">{r.balcao.endereco}{r.balcao.bairro ? ` · ${r.balcao.bairro}` : ''}</p>
                <p className="mt-1 text-sm text-ink-soft">Seg a sex {r.balcao.horario.semana ? r.balcao.horario.semana.join(' às ') : 'fechado'} · Sáb {r.balcao.horario.sabado ? r.balcao.horario.sabado.join(' às ') : 'fechado'} · Dom {r.balcao.horario.domingo ? r.balcao.horario.domingo.join(' às ') : 'fechado'}</p>
                <p className="mt-1 text-sm text-ink-soft">Leve um documento e o código {r.codigo}.</p>
              </div>
            )}

            <ol className="mt-8 grid grid-cols-4 gap-2">
              {ETAPAS.map((e, i) => (
                <li key={e.t} className="flex flex-col items-center text-center">
                  <span className={`grid h-11 w-11 place-items-center rounded-full ${i <= etapaAtual ? 'bg-route text-white' : 'bg-paper text-ink-soft'}`}><e.Icon size={20} aria-hidden /></span>
                  <span className={`mt-2 text-xs sm:text-sm ${i <= etapaAtual ? 'font-semibold' : 'text-ink-soft'}`}>{e.t}</span>
                </li>
              ))}
            </ol>

            <h2 className="mt-10 text-sm font-semibold text-ink-soft">Histórico</h2>
            <ul className="mt-3 divide-y divide-line">
              {[...r.eventos].reverse().map((e, i) => (
                <li key={i} className="flex justify-between gap-4 py-2.5 text-sm"><span>{STATUS[e.status]?.t ?? e.status}</span><span className="text-ink-soft">{quando(e.em)}</span></li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-ink-soft">Destino: {r.bairro ? `${r.bairro}, ` : ''}{r.cidade}</p>
          </div>
        )}
      </main>
    </div>
  );
}
