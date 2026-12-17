import { soDigitos } from './supabase';

// Cobertura do piloto: capital de SP (01000-000 a 05999-999 e 08000-000 a 08499-999)
export function cepCoberto(cep: string) {
  const d = soDigitos(cep);
  if (d.length !== 8) return false;
  const n = Number(d);
  return (n >= 1000000 && n <= 5999999) || (n >= 8000000 && n <= 8499999);
}

export const formatarCep = (v: string) => soDigitos(v).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');

export type Endereco = { logradouro: string; bairro: string; cidade: string; uf: string };

// Busca o endereço pelo CEP (ViaCEP). Devolve null se não achar.
export async function buscarCep(cep: string): Promise<Endereco | null> {
  const d = soDigitos(cep);
  if (d.length !== 8) return null;
  try {
    const r = await fetch(`https://viacep.com.br/ws/${d}/json/`);
    const j = await r.json();
    if (j.erro) return null;
    return { logradouro: j.logradouro ?? '', bairro: j.bairro ?? '', cidade: j.localidade ?? '', uf: j.uf ?? '' };
  } catch {
    return null;
  }
}
