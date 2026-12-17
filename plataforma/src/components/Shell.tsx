import { ReactNode } from 'react';
import { LogOut } from 'lucide-react';
import { useAuth } from '../lib/auth';

export const Logo = ({ light = false }: { light?: boolean }) => (
  <span className="flex items-center gap-2.5">
    <svg viewBox="0 0 100 100" className="h-8 w-8" aria-hidden="true">
      <path d="M 50 15 A 35 35 0 0 0 15 50" fill="none" stroke="#7B5CFF" strokeWidth="9" strokeLinecap="round" />
      <path d="M 85 50 A 35 35 0 0 1 50 85" fill="none" stroke="#2D9CFF" strokeWidth="9" strokeLinecap="round" />
      <circle cx="85" cy="38" r="6" fill="#2D9CFF" />
      <circle cx="15" cy="62" r="6" fill="#7B5CFF" />
    </svg>
    <span className={`font-display text-lg tracking-tight ${light ? 'text-white' : ''}`}>
      Orkestria <span className="font-bold">OS</span>
    </span>
  </span>
);

const NOME_AREA: Record<string, string> = {
  cliente: 'Painel do cliente',
  motorista: 'App do motorista',
  ponto: 'Balcão de retirada',
  operacao: 'Torre de controle',
  admin: 'Torre de controle',
};

export default function Shell({ children, titulo }: { children: ReactNode; titulo?: string }) {
  const { perfil, sair } = useAuth();
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-4">
            <Logo />
            <span className="hidden sm:inline text-sm text-ink-soft border-l border-line pl-4">{titulo ?? NOME_AREA[perfil?.papel ?? 'cliente']}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden md:inline text-sm text-ink-soft">{perfil?.nome ?? perfil?.email}</span>
            <button onClick={sair} className="btn-ghost" aria-label="Sair"><LogOut size={16} aria-hidden /> <span className="hidden sm:inline">Sair</span></button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}

export function Aviso({ tom = 'info', children }: { tom?: 'info' | 'erro' | 'ok'; children: ReactNode }) {
  const cor = tom === 'erro' ? 'border-red-300 bg-red-50 text-red-900' : tom === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-route/30 bg-route/5 text-ink';
  return <p role={tom === 'erro' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${cor}`}>{children}</p>;
}
