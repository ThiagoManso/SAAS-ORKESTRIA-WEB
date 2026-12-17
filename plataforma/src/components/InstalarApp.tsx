import { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const instalado = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
const ehIphone = () => /iphone|ipad|ipod/i.test(navigator.userAgent);

// Convite para colocar o app do motorista na tela inicial do celular.
export default function InstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [fechado, setFechado] = useState(() => { try { return localStorage.getItem('ork-instalar-fechado') === '1'; } catch { return false; } });

  useEffect(() => {
    const pegar = (e: Event) => { e.preventDefault(); setEvento(e as EventoInstalar); };
    window.addEventListener('beforeinstallprompt', pegar);
    return () => window.removeEventListener('beforeinstallprompt', pegar);
  }, []);

  if (fechado || instalado() || (!evento && !ehIphone())) return null;
  const fechar = () => { setFechado(true); try { localStorage.setItem('ork-instalar-fechado', '1'); } catch { /* sem armazenamento */ } };

  return (
    <div className="mb-6 flex items-start gap-3 rounded-xl border border-route/30 bg-route/5 p-4">
      <Smartphone size={22} className="mt-0.5 shrink-0 text-route" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-semibold">Coloque o app na tela inicial</p>
        {evento
          ? <p className="mt-1 text-ink-soft">Abre direto, em tela cheia, sem passar pelo navegador.</p>
          : <p className="mt-1 text-ink-soft">No Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p>}
        {evento && <button className="btn-signal mt-3" onClick={async () => { await evento.prompt(); setEvento(null); }}>Instalar app</button>}
      </div>
      <button className="btn-ghost !p-1" onClick={fechar} aria-label="Dispensar"><X size={16} aria-hidden /></button>
    </div>
  );
}
