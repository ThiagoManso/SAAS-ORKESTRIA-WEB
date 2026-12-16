import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

// Mapa ilustrativo: 12 paradas em uma grade de ruas. A distância é medida pelas ruas
// (deslocamento horizontal + vertical), com quarteirões de 400 m.
const CELL = 40;
const HUB = { x: 2, y: 5 };
const STOPS = [
  { x: 9, y: 1 }, { x: 3, y: 8 }, { x: 11, y: 6 }, { x: 5, y: 2 },
  { x: 12, y: 9 }, { x: 1, y: 2 }, { x: 8, y: 8 }, { x: 6, y: 5 },
  { x: 10, y: 3 }, { x: 4, y: 9 }, { x: 7, y: 1 }, { x: 12, y: 2 },
];

type P = { x: number; y: number };
const dist = (a: P, b: P) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const tourLength = (order: number[]) => {
  let d = 0;
  let at: P = HUB;
  for (const i of order) { d += dist(at, STOPS[i]); at = STOPS[i]; }
  return d + dist(at, HUB);
};

// Vizinho mais próximo + melhoria 2-opt: o mesmo tipo de ideia que um roteirizador usa.
function optimize(): number[] {
  const left = STOPS.map((_, i) => i);
  const order: number[] = [];
  let at: P = HUB;
  while (left.length) {
    let best = 0;
    left.forEach((s, k) => { if (dist(at, STOPS[s]) < dist(at, STOPS[left[best]])) best = k; });
    const [s] = left.splice(best, 1);
    order.push(s);
    at = STOPS[s];
  }
  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < order.length - 1; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const next = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
        if (tourLength(next) < tourLength(order)) { order.splice(0, order.length, ...next); improved = true; }
      }
    }
  }
  return order;
}

const ARRIVAL = STOPS.map((_, i) => i); // ordem em que os pedidos chegaram

function pathFor(order: number[]) {
  const pts = [HUB, ...order.map(i => STOPS[i]), HUB];
  // Anda pelas ruas: primeiro na horizontal, depois na vertical.
  return pts.map((p, k) => (k === 0 ? `M${p.x * CELL} ${p.y * CELL}` : `H${p.x * CELL} V${p.y * CELL}`)).join(' ');
}

export default function RouteMap() {
  const [mode, setMode] = useState<'pedido' | 'ia'>('ia');
  const reduce = useReducedMotion();
  const iaOrder = useMemo(optimize, []);
  const order = mode === 'ia' ? iaOrder : ARRIVAL;
  const km = (tourLength(order) * 0.4).toFixed(1).replace('.', ',');
  const W = 13 * CELL + 40, H = 10 * CELL + 40;

  return (
    <figure className="map-panel">
      <div className="flex items-center justify-between gap-4 px-5 pt-5">
        <div role="radiogroup" aria-label="Tipo de rota" className="seg">
          <button role="radio" aria-checked={mode === 'pedido'} onClick={() => setMode('pedido')}>Sem IA</button>
          <button role="radio" aria-checked={mode === 'ia'} onClick={() => setMode('ia')}>Com IA</button>
        </div>
        <p className="text-right leading-tight">
          <span className="block font-display text-2xl font-semibold text-ink tabular-nums">{km} km</span>
          <span className="text-xs text-ink-soft">12 paradas, saída e volta ao hub</span>
        </p>
      </div>

      <svg viewBox={`-20 -20 ${W} ${H}`} className="w-full h-auto" role="img"
        aria-label={`Mapa com 12 paradas. ${mode === 'ia' ? 'Rota com IA' : 'Rota na ordem do pedido'}: ${km} km.`}>
        {Array.from({ length: 14 }, (_, i) => (
          <line key={`v${i}`} x1={i * CELL} y1={-20} x2={i * CELL} y2={H - 20} className={i % 4 === 2 ? 'street-major' : 'street'} />
        ))}
        {Array.from({ length: 11 }, (_, i) => (
          <line key={`h${i}`} x1={-20} y1={i * CELL} x2={W - 20} y2={i * CELL} className={i % 4 === 1 ? 'street-major' : 'street'} />
        ))}
        <motion.path
          key={mode}
          d={pathFor(order)}
          fill="none"
          stroke={mode === 'ia' ? 'var(--color-ia)' : 'var(--color-route-plain)'}
          strokeWidth={4}
          strokeLinejoin="round"
          strokeLinecap="round"
          initial={reduce ? false : { pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.8, ease: 'easeInOut' }}
        />
        {order.map((s, k) => (
          <g key={s}>
            <circle cx={STOPS[s].x * CELL} cy={STOPS[s].y * CELL} r={11} className="stop" />
            <text x={STOPS[s].x * CELL} y={STOPS[s].y * CELL + 4} textAnchor="middle" className="stop-num">{k + 1}</text>
          </g>
        ))}
        {!reduce && (
          <g key={`van-${mode}`} aria-hidden="true">
            <circle r={9} fill="var(--color-signal)" stroke="var(--color-ink)" strokeWidth={2.5} opacity={0}>
              <animateMotion dur={mode === 'ia' ? '10s' : '22s'} begin="1.8s" repeatCount="indefinite" path={pathFor(order)} />
              <set attributeName="opacity" to="1" begin="1.8s" />
            </circle>
          </g>
        )}
        <rect x={HUB.x * CELL - 16} y={HUB.y * CELL - 16} width={32} height={32} rx={6} className="hub" />
        <text x={HUB.x * CELL} y={HUB.y * CELL + 4} textAnchor="middle" className="hub-label">HUB</text>
      </svg>

      <figcaption className="px-5 pb-5 text-sm text-ink-soft">
        Exemplo ilustrativo: as mesmas 12 entregas, na ordem em que os pedidos chegaram (sem IA) e na ordem planejada pela IA.
      </figcaption>
    </figure>
  );
}
