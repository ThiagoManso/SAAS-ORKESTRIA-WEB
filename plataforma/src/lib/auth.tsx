import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, Perfil } from './supabase';

type Auth = {
  carregando: boolean;
  sessao: Session | null;
  perfil: Perfil | null;
  recarregar: () => Promise<void>;
  sair: () => Promise<void>;
};

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [carregando, setCarregando] = useState(true);

  const buscarPerfil = async (s: Session | null) => {
    if (!s) { setPerfil(null); return; }
    const { data } = await supabase.from('perfis').select('id, nome, email, papel, cliente_id').eq('id', s.user.id).maybeSingle();
    setPerfil((data as Perfil) ?? null);
  };

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSessao(data.session);
      await buscarPerfil(data.session);
      setCarregando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSessao(s);
      setTimeout(() => buscarPerfil(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value: Auth = {
    carregando,
    sessao,
    perfil,
    recarregar: () => buscarPerfil(sessao),
    sair: async () => { await supabase.auth.signOut(); setPerfil(null); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth fora do AuthProvider');
  return c;
}

export const destinoDoPapel = (papel?: string) =>
  papel === 'motorista' ? '/motorista' : papel === 'ponto' ? '/ponto' : papel === 'operacao' || papel === 'admin' ? '/torre' : '/cliente';
