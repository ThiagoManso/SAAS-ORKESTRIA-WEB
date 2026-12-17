import { supabase } from './supabase';

export const TERMOS_VERSAO = '2026-12-v1';

export const DOCUMENTOS = [
  { tipo: 'cnh', nome: 'CNH', dica: 'Foto da CNH aberta, frente e verso visíveis, ou o PDF da CNH digital.' },
  { tipo: 'crlv', nome: 'Documento do veículo (CRLV)', dica: 'CRLV do ano, com a placa legível. Pode ser o PDF do app Carteira Digital de Trânsito.' },
  { tipo: 'comprovante_endereco', nome: 'Comprovante de endereço', dica: 'Conta de luz, água, internet ou banco dos últimos 3 meses.' },
  { tipo: 'selfie', nome: 'Selfie segurando a CNH', dica: 'Seu rosto e a CNH aparecendo juntos, em lugar iluminado.' },
] as const;
export type TipoDoc = (typeof DOCUMENTOS)[number]['tipo'];

export const VEICULOS = [
  { id: 'moto', nome: 'Moto', cnh: 'A' },
  { id: 'carro', nome: 'Carro de passeio', cnh: 'B' },
  { id: 'utilitario', nome: 'Fiorino / utilitário leve', cnh: 'B' },
  { id: 'van', nome: 'IVECO Daily / van', cnh: 'B' },
  { id: 'vuc', nome: 'VUC', cnh: 'C' },
  { id: 'tres_quartos', nome: 'Caminhão 3/4', cnh: 'C' },
  { id: 'toco', nome: 'Toco', cnh: 'C' },
  { id: 'truck', nome: 'Truck', cnh: 'C' },
  { id: 'carreta', nome: 'Carreta', cnh: 'E' },
] as const;
export const VEICULO: Record<string, string> = Object.fromEntries(VEICULOS.map(v => [v.id, v.nome]));

// A CNH permite o veículo? Moto pede A; B, C, D e E valem para as categorias abaixo delas (E vale para tudo de B a E).
export function cnhPermite(categoria: string, veiculo: string) {
  const exige = VEICULOS.find(v => v.id === veiculo)?.cnh ?? 'B';
  if (exige === 'A') return categoria.includes('A');
  const ordem = 'BCDE', maior = Math.max(...[...categoria].map(c => ordem.indexOf(c)));
  return maior >= ordem.indexOf(exige);
}

export const SITUACAO: Record<string, { rotulo: string; cor: string }> = {
  pendente: { rotulo: 'Em análise', cor: 'bg-amber-100 text-amber-900' },
  em_ajuste: { rotulo: 'Aguardando ajuste', cor: 'bg-orange-100 text-orange-900' },
  aprovado: { rotulo: 'Aprovado', cor: 'bg-emerald-100 text-emerald-900' },
  bloqueado: { rotulo: 'Bloqueado', cor: 'bg-red-100 text-red-900' },
};

export type Documento = { id: string; tipo: string; arquivo_path: string; situacao: 'enviado' | 'aprovado' | 'recusado'; observacao: string | null; enviado_em: string };

// Fotos do celular chegam com 4 a 12 MB; reduzimos para no máximo 1600 px em JPEG antes de enviar.
export async function prepararArquivo(arquivo: File): Promise<Blob> {
  if (arquivo.type === 'application/pdf') return arquivo;
  if (!arquivo.type.startsWith('image/')) throw new Error('Envie uma foto ou um PDF.');
  const bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * escala); c.height = Math.round(bmp.height * escala);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return await new Promise((ok, erro) => c.toBlob(b => (b ? ok(b) : erro(new Error('Não foi possível ler a foto.'))), 'image/jpeg', 0.82));
}

export async function enviarDocumento(motoristaId: string, tipo: TipoDoc, arquivo: File, anterior?: Documento) {
  const blob = await prepararArquivo(arquivo);
  if (blob.size > 8 * 1024 * 1024) throw new Error('Arquivo maior que 8 MB. Tire uma nova foto ou envie um PDF menor.');
  const ext = blob.type === 'application/pdf' ? 'pdf' : 'jpg';
  const caminho = `${motoristaId}/${tipo}-${Date.now()}.${ext}`;
  const up = await supabase.storage.from('motoristas').upload(caminho, blob, { contentType: blob.type });
  if (up.error) throw new Error('O envio falhou. Confira a internet e tente de novo.');
  if (anterior) {
    await supabase.from('motorista_documentos').delete().eq('id', anterior.id);
    await supabase.storage.from('motoristas').remove([anterior.arquivo_path]);
  }
  const { error } = await supabase.from('motorista_documentos').insert({ motorista_id: motoristaId, tipo, arquivo_path: caminho, tamanho_bytes: blob.size });
  if (error) {
    await supabase.storage.from('motoristas').remove([caminho]);
    throw new Error('Não foi possível registrar o documento. Tente de novo.');
  }
}

export async function linkArquivo(caminho: string) {
  const { data } = await supabase.storage.from('motoristas').createSignedUrl(caminho, 600);
  return data?.signedUrl ?? null;
}

export function cpfValido(c: string) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const d = (s * 10) % 11; return d === 10 ? 0 : d; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}

export const formatarCpf = (c: string) => c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
export const formatarTel = (t: string) => t.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
