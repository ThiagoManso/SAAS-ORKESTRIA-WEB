import { useEffect, useRef, useState } from 'react';

// Lê código de barras (etiqueta de volume) e QR code (link de rastreio) pela câmera traseira.
// Usa o leitor nativo do navegador quando existe (Android/Chrome) e a biblioteca ZXing nos demais (iPhone).
export function normalizarCodigo(bruto: string) {
  const t = bruto.trim();
  const m = t.match(/\/r\/([A-Za-z0-9-]+)/);
  return (m ? m[1] : t).toUpperCase();
}

export default function Leitor({ aoLer, fechar }: { aoLer: (codigo: string) => void; fechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const ultimo = useRef<{ c: string; t: number }>({ c: '', t: 0 });
  const [erro, setErro] = useState('');
  const ler = useRef(aoLer); ler.current = aoLer;

  useEffect(() => {
    let parar = () => {};
    let vivo = true;
    const entregar = (bruto: string) => {
      const c = normalizarCodigo(bruto), agora = Date.now();
      if (c === ultimo.current.c && agora - ultimo.current.t < 2500) return;
      ultimo.current = { c, t: agora };
      navigator.vibrate?.(80);
      ler.current(c);
    };
    (async () => {
      try {
        const Nativo = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
        if (Nativo) {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
          if (!vivo) { stream.getTracks().forEach(t => t.stop()); return; }
          video.current!.srcObject = stream; await video.current!.play();
          const det = new Nativo({ formats: ['code_128', 'qr_code'] });
          const t = setInterval(async () => { try { (await det.detect(video.current!)).forEach(r => entregar(r.rawValue)); } catch { /* quadro ruim */ } }, 250);
          parar = () => { clearInterval(t); stream.getTracks().forEach(x => x.stop()); };
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser');
          const leitor = new BrowserMultiFormatReader();
          const ctrl = await leitor.decodeFromConstraints({ video: { facingMode: 'environment' } }, video.current!, r => { if (r) entregar(r.getText()); });
          if (!vivo) { ctrl.stop(); return; }
          parar = () => ctrl.stop();
        }
      } catch {
        setErro('Não foi possível abrir a câmera. Libere o acesso à câmera para este site ou digite o código.');
      }
    })();
    return () => { vivo = false; parar(); };
  }, []);

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black">
      <video ref={video} className="h-full w-full flex-1 object-cover" playsInline muted />
      <div className="pointer-events-none absolute inset-x-8 top-1/2 h-40 -translate-y-1/2 rounded-2xl border-4 border-signal/80" />
      {erro && <p className="absolute inset-x-4 top-4 rounded-lg bg-white p-3 text-sm text-red-800">{erro}</p>}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-5 pb-8 text-center">
        <p className="mb-3 text-sm text-white">Aponte para o código de barras ou o QR code da etiqueta</p>
        <button className="btn-signal w-full max-w-sm py-3" onClick={fechar}>Concluir leitura</button>
      </div>
    </div>
  );
}
