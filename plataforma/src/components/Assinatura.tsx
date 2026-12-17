import { useEffect, useRef, useState } from 'react';

// Campo de assinatura com o dedo. Devolve um PNG (ou null quando vazio).
export default function Assinatura({ aoMudar }: { aoMudar: (png: Blob | null) => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const riscou = useRef(false);
  const [vazia, setVazia] = useState(true);

  useEffect(() => {
    const c = tela.current!, r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1;
    c.width = r.width * d; c.height = r.height * d;
    const g = c.getContext('2d')!; g.scale(d, d); g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#0F1B2D';
  }, []);

  const pos = (e: React.PointerEvent) => { const r = tela.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const inicio = (e: React.PointerEvent) => { tela.current!.setPointerCapture(e.pointerId); desenhando.current = true; const g = tela.current!.getContext('2d')!; const [x, y] = pos(e); g.beginPath(); g.moveTo(x, y); };
  const mover = (e: React.PointerEvent) => { if (!desenhando.current) return; const g = tela.current!.getContext('2d')!; const [x, y] = pos(e); g.lineTo(x, y); g.stroke(); if (!riscou.current) { riscou.current = true; setVazia(false); } };
  const fim = () => { if (!desenhando.current) return; desenhando.current = false; if (riscou.current) tela.current!.toBlob(b => aoMudar(b), 'image/png'); };
  const limpar = () => { const c = tela.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); riscou.current = false; setVazia(true); aoMudar(null); };

  return (
    <div>
      <canvas ref={tela} className="h-36 w-full touch-none rounded-lg border-2 border-dashed border-line bg-white"
        onPointerDown={inicio} onPointerMove={mover} onPointerUp={fim} onPointerLeave={fim} aria-label="Assinatura de quem recebeu" />
      <div className="mt-1 flex justify-between text-xs text-ink-soft">
        <span>{vazia ? 'Peça para quem recebeu assinar com o dedo' : 'Assinatura registrada'}</span>
        {!vazia && <button type="button" className="underline" onClick={limpar}>Limpar</button>}
      </div>
    </div>
  );
}
