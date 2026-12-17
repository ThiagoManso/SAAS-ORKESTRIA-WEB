export const TERMOS_PONTO_VERSAO = '2026-12-v1';

export const TIPOS_PONTO: Record<string, string> = {
  papelaria: 'Papelaria',
  mercado: 'Mercado ou mercearia',
  conveniencia: 'Loja de conveniência',
  farmacia: 'Farmácia',
  celular: 'Loja ou assistência de celular',
  loja: 'Outra loja de rua',
  outro: 'Outro tipo de comércio',
};

export const SITUACAO_PONTO: Record<string, { rotulo: string; cor: string }> = {
  pendente: { rotulo: 'Em análise', cor: 'bg-amber-100 text-amber-900' },
  em_ajuste: { rotulo: 'Aguardando ajuste', cor: 'bg-orange-100 text-orange-900' },
  aprovado: { rotulo: 'Aprovado', cor: 'bg-emerald-100 text-emerald-900' },
  bloqueado: { rotulo: 'Bloqueado', cor: 'bg-red-100 text-red-900' },
};

export type Horario = { semana?: [string, string] | null; sabado?: [string, string] | null; domingo?: [string, string] | null };

export function textoHorario(h: Horario) {
  const f = (x?: [string, string] | null) => (x ? `${x[0]} às ${x[1]}` : 'fechado');
  return `Seg a sex ${f(h.semana)} · Sáb ${f(h.sabado)} · Dom ${f(h.domingo)}`;
}

export function cnpjValido(c: string) {
  if (!/^\d{14}$/.test(c) || /^(\d)\1{13}$/.test(c)) return false;
  const dv = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((t, p, i) => t + p * Number(c[i]), 0) % 11;
    return s < 2 ? 0 : 11 - s;
  };
  return dv(12) === Number(c[12]) && dv(13) === Number(c[13]);
}
export const formatarCnpj = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
