import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin } from 'lucide-react';
import { LINKS } from '../config';

// Balcões aprovados vêm do banco da plataforma (função pública, só dados que o balcão aceitou mostrar)
const SUPABASE = 'https://cggnlbeacrseckcmjlbt.supabase.co';
const CHAVE_PUBLICA = 'sb_publishable_usqhrLHXxrL9ECIOZFeMhg_gkNcMZHd';

type Faixa = [string, string] | null;
type Ponto = { nome: string; endereco: string; bairro: string | null; lat: number; lng: number; horario: { semana?: Faixa; sabado?: Faixa; domingo?: Faixa }; faz_retirada: boolean; faz_postagem: boolean };

const faixa = (x?: Faixa) => (x ? `${x[0]}–${x[1]}` : 'fechado');
const esc = (t: string) => t.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export default function PontosMapa() {
  const caixa = useRef<HTMLDivElement>(null);
  const [dados, setDados] = useState<{ total: number; pontos: Ponto[] } | null>(null);

  useEffect(() => {
    fetch(`${SUPABASE}/rest/v1/rpc/pontos_publicos`, { method: 'POST', headers: { apikey: CHAVE_PUBLICA, 'Content-Type': 'application/json' }, body: '{}' })
      .then(r => r.json()).then(setDados).catch(() => setDados({ total: 0, pontos: [] }));
  }, []);

  useEffect(() => {
    if (!dados || !caixa.current) return;
    const m = L.map(caixa.current, { scrollWheelZoom: false }).setView([-23.5505, -46.6333], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    for (const p of dados.pontos) {
      L.circleMarker([p.lat, p.lng], { radius: 8, color: '#fff', weight: 2, fillColor: '#2D9CFF', fillOpacity: 1 })
        .bindPopup(`<strong>${esc(p.nome)}</strong><br>${esc(p.endereco)}${p.bairro ? ` · ${esc(p.bairro)}` : ''}<br><span style="color:#5B6B80">Seg–sex ${faixa(p.horario.semana)} · Sáb ${faixa(p.horario.sabado)} · Dom ${faixa(p.horario.domingo)}</span>`)
        .addTo(m);
    }
    if (dados.pontos.length > 1) m.fitBounds(L.latLngBounds(dados.pontos.map(p => [p.lat, p.lng] as L.LatLngTuple)), { padding: [40, 40], maxZoom: 14 });
    else if (dados.pontos.length === 1) m.setView([dados.pontos[0].lat, dados.pontos[0].lng], 14);
    const obs = new ResizeObserver(() => m.invalidateSize()); obs.observe(caixa.current);
    return () => { obs.disconnect(); m.remove(); };
  }, [dados]);

  const total = dados?.total ?? 0;
  const bairros = new Set((dados?.pontos ?? []).map(p => p.bairro).filter(Boolean)).size;

  return (
    <div className="grid gap-6 lg:grid-cols-[0.7fr_1.3fr] lg:items-center">
      <div>
        <p className="font-display text-6xl font-bold tabular-nums text-ink">{dados ? total.toLocaleString('pt-BR') : '…'}</p>
        <p className="mt-1 text-lg font-semibold text-ink">{total === 1 ? 'balcão de retirada' : 'balcões de retirada'} na cidade de São Paulo</p>
        <p className="mt-3 text-ink-soft">
          {total > 0
            ? `Comércios de ${bairros} ${bairros === 1 ? 'bairro' : 'bairros'} já guardam pacotes para os moradores retirarem perto de casa. A rede cresce a cada balcão aprovado.`
            : 'A rede está sendo montada agora. Os primeiros comércios aprovados aparecem neste mapa.'}
        </p>
        <a href={LINKS.ponto} className="btn-signal mt-6 inline-flex items-center gap-2"><MapPin size={18} aria-hidden /> Cadastrar meu comércio</a>
      </div>
      <div ref={caixa} className="h-[380px] w-full overflow-hidden rounded-2xl border border-line" role="region" aria-label="Mapa dos balcões de retirada" />
    </div>
  );
}
