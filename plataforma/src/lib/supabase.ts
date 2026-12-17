import { createClient } from '@supabase/supabase-js';

// Chave publicável: feita para ficar no navegador. O que cada usuário pode ver
// é decidido pelas regras de acesso (RLS) no banco, não por esta chave.
const URL = 'https://cggnlbeacrseckcmjlbt.supabase.co';
const CHAVE_PUBLICA = 'sb_publishable_usqhrLHXxrL9ECIOZFeMhg_gkNcMZHd';

export const supabase = createClient(URL, CHAVE_PUBLICA, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export type Papel = 'cliente' | 'motorista' | 'ponto' | 'operacao' | 'admin';

export type Perfil = {
  id: string;
  nome: string | null;
  email: string | null;
  papel: Papel;
  cliente_id: string | null;
};

export const reais = (centavos?: number | null) =>
  centavos == null ? '—' : (centavos / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const soDigitos = (v: string) => v.replace(/\D/g, '');
