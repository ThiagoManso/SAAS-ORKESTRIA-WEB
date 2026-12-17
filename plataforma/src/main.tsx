import { StrictMode, ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth, destinoDoPapel } from './lib/auth';
import Entrar from './pages/Entrar';
import RastreioPublico from './pages/Rastreio';
import Cliente from './areas/Cliente';
import Motorista from './areas/Motorista';
import Torre from './areas/Torre';
import Ponto from './areas/Ponto';
import Integracao from './areas/cliente/Integracao';
import Desenvolvedores from './pages/Desenvolvedores';
import './index.css';

function Protegida({ papeis, children }: { papeis: string[]; children: ReactNode }) {
  const { carregando, sessao, perfil } = useAuth();
  if (carregando || (sessao && !perfil)) return <p className="p-8 text-ink-soft">Carregando…</p>;
  if (!sessao || !perfil) return <Navigate to="/entrar" replace />;
  if (!papeis.includes(perfil.papel)) return <Navigate to={destinoDoPapel(perfil.papel)} replace />;
  return <>{children}</>;
}

function Inicio() {
  const { carregando, sessao, perfil } = useAuth();
  if (carregando || (sessao && !perfil)) return <p className="p-8 text-ink-soft">Carregando…</p>;
  return <Navigate to={perfil ? destinoDoPapel(perfil.papel) : '/entrar'} replace />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/entrar" element={<Entrar />} />
          <Route path="/r" element={<RastreioPublico />} />
          <Route path="/r/:codigo" element={<RastreioPublico />} />
          <Route path="/cliente" element={<Protegida papeis={['cliente']}><Cliente /></Protegida>} />
          <Route path="/cliente/integracao" element={<Protegida papeis={['cliente']}><Integracao /></Protegida>} />
          <Route path="/desenvolvedores" element={<Desenvolvedores />} />
          <Route path="/motorista" element={<Protegida papeis={['motorista']}><Motorista /></Protegida>} />
          <Route path="/ponto" element={<Protegida papeis={['ponto']}><Ponto /></Protegida>} />
          <Route path="/torre" element={<Protegida papeis={['operacao', 'admin']}><Torre /></Protegida>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
