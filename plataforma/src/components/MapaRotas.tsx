import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CORES, type RotaR, type PedidoR, type ClienteR } from '../lib/rotas/planejar';

const SP: L.LatLngTuple = [-23.5505, -46.6333];

const marcador = (html: string, tam: number) => L.divIcon({ html, className: '', iconSize: [tam, tam], iconAnchor: [tam / 2, tam / 2] });

export default function MapaRotas({ rotas, pendentes, clientes, destaque, modoMarcar, aoClicar }: {
  rotas: RotaR[]; pendentes: PedidoR[]; clientes: ClienteR[]; destaque: string | null;
  modoMarcar: boolean; aoClicar: (lat: number, lng: number) => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const camada = useRef<L.LayerGroup | null>(null);
  const clique = useRef(aoClicar);
  const ultimoEnquadre = useRef('');
  clique.current = aoClicar;

  useEffect(() => {
    const m = L.map(caixa.current!, { zoomControl: true, attributionControl: true }).setView(SP, 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    m.on('click', e => clique.current(e.latlng.lat, e.latlng.lng));
    mapa.current = m; camada.current = L.layerGroup().addTo(m);
    // o mapa nasce antes de a página terminar o layout: recalcula o tamanho quando a caixa muda
    const obs = new ResizeObserver(() => m.invalidateSize());
    obs.observe(caixa.current!);
    return () => { obs.disconnect(); m.remove(); mapa.current = null; };
  }, []);

  useEffect(() => { if (caixa.current) caixa.current.style.cursor = modoMarcar ? 'crosshair' : ''; }, [modoMarcar]);

  useEffect(() => {
    const g = camada.current, m = mapa.current;
    if (!g || !m) return;
    g.clearLayers();
    const limites: L.LatLngExpression[] = [];

    for (const r of rotas) {
      const cor = CORES[r.cor % CORES.length];
      const apagada = destaque && destaque !== r.id;
      const op = apagada ? 0.25 : 1;
      if (r.geometria?.length) L.polyline(r.geometria, { color: cor, weight: apagada ? 3 : 5, opacity: apagada ? 0.25 : 0.85 }).addTo(g);
      let n = 0;
      for (const p of r.paradas) {
        if (p.lat == null) continue;
        limites.push([p.lat, p.lng]);
        if (p.tipo === 'coleta') {
          L.marker([p.lat, p.lng], { icon: marcador(`<div style="opacity:${op};width:22px;height:22px;border-radius:5px;background:#0F1B2D;border:3px solid ${cor};box-shadow:0 1px 3px #0005"></div>`, 22), zIndexOffset: 500 })
            .bindTooltip(`Coleta · ${p.endereco}`).addTo(g);
        } else {
          n += 1;
          const fundo = p.resultado === 'entregue' ? '#17A398' : p.resultado === 'ocorrencia' ? '#E4572E' : cor;
          L.marker([p.lat, p.lng], { icon: marcador(`<div style="opacity:${op};width:24px;height:24px;border-radius:50%;background:${fundo};color:#fff;font:700 11px/24px system-ui;text-align:center;border:2px solid #fff;box-shadow:0 1px 3px #0005">${n}</div>`, 24) })
            .bindTooltip(`${n}. ${p.destinatario_nome} · ${new Date(p.hora_prevista).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}<br>${p.endereco}`).addTo(g);
        }
      }
    }
    for (const r of rotas) {
      if (r.posicao_lat == null || r.posicao_lng == null || r.status === 'concluida') continue;
      const cor = CORES[r.cor % CORES.length];
      L.marker([r.posicao_lat, r.posicao_lng], { icon: marcador(`<div style="width:30px;height:30px;border-radius:50%;background:#0F1B2D;border:3px solid ${cor};color:#fff;font:700 15px/24px system-ui;text-align:center;box-shadow:0 2px 6px #0007">&#x2794;</div>`, 30), zIndexOffset: 1000 })
        .bindTooltip(`Motorista agora · ${new Date(r.posicao_em!).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`).addTo(g);
    }
    for (const p of pendentes) {
      if (p.lat == null || p.lng == null) continue;
      limites.push([p.lat, p.lng]);
      L.circleMarker([p.lat, p.lng], { radius: 6, color: '#fff', weight: 2, fillColor: '#5B6B80', fillOpacity: 0.9 })
        .bindTooltip(`${p.destinatario_nome} · ${p.logradouro}, ${p.numero}`).addTo(g);
    }
    for (const c of clientes) {
      if (c.lat == null || c.lng == null || rotas.some(r => r.paradas.some(p => p.tipo === 'coleta' && p.cliente_id === c.id))) continue;
      limites.push([c.lat, c.lng]);
      L.marker([c.lat, c.lng], { icon: marcador('<div style="width:20px;height:20px;border-radius:5px;background:#0F1B2D;border:3px solid #FFC531"></div>', 20) })
        .bindTooltip(`Coleta · ${c.nome}`).addTo(g);
    }
    const assinatura = rotas.map(r => r.id + r.paradas.length).join() + '|' + pendentes.length + '|' + clientes.length;
    if (limites.length && assinatura !== ultimoEnquadre.current) { m.invalidateSize(); m.fitBounds(L.latLngBounds(limites), { padding: [30, 30], maxZoom: 15 }); ultimoEnquadre.current = assinatura; }
  }, [rotas, pendentes, clientes, destaque]);

  return <div ref={caixa} className="h-[560px] w-full rounded-xl border border-line" role="application" aria-label="Mapa das rotas" />;
}
