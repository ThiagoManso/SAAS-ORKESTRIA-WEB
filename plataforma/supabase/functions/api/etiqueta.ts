// Etiqueta 10 x 15 cm em PDF, gerada no servidor (mesmo layout do painel).
import { PDFDocument, StandardFonts, rgb, PDFPage, PDFFont } from 'npm:pdf-lib@1.17.1';
import bwipjs from 'npm:bwip-js@4.11.4';

export type PedidoEtiqueta = {
  codigo_rastreio: string; referencia_cliente: string | null; destinatario_nome: string; destinatario_telefone: string | null;
  cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string | null; cidade: string; uf: string;
  servico: string; volumes: { codigo_barras: string; peso_kg: number }[];
};
export type Remetente = { nome: string; cep: string; logradouro: string; numero: string; bairro: string | null };

const MM = 72 / 25.4;
const W = 100 * MM, H = 150 * MM;
const TINTA = rgb(15 / 255, 27 / 255, 45 / 255);
const AMARELO = rgb(1, 197 / 255, 49 / 255);
const SERVICO: Record<string, string> = { dia_seguinte: 'DIA SEGUINTE', mesmo_dia: 'MESMO DIA', agendada: 'AGENDADA' };
const cepFmt = (c: string) => c.replace(/^(\d{5})(\d{3})$/, '$1-$2');

// Desenha o SVG do bwip-js (barras ou QR) dentro de um retângulo, em mm a partir do topo.
function desenharSvg(page: PDFPage, svg: string, xmm: number, ymm: number, wmm: number, hmm: number) {
  const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!;
  const vw = Number(vb[1]), vh = Number(vb[2]);
  const sx = (wmm * MM) / vw, sy = (hmm * MM) / vh;
  const scale = Math.min(sx, sy);
  const x = xmm * MM, y = H - ymm * MM;
  for (const m of svg.matchAll(/<path([^>]*)d="([^"]+)"/g)) {
    const attrs = m[1];
    const sw = attrs.match(/stroke-width="([\d.]+)"/);
    if (sw) {
      // barras: linhas verticais com espessura; desenha como retângulos
      const largura = Number(sw[1]);
      for (const seg of m[2].matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)) {
        const bx = Number(seg[1]);
        page.drawRectangle({ x: x + (bx - largura / 2) * sx, y: y - vh * sy, width: largura * sx, height: vh * sy, color: rgb(0, 0, 0) });
      }
    } else {
      page.drawSvgPath(m[2], { x, y, scale, color: rgb(0, 0, 0) });
    }
  }
}

function quebrar(texto: string, fonte: PDFFont, tamanho: number, larguraMm: number, max: number) {
  const palavras = texto.split(/\s+/);
  const linhas: string[] = [];
  let atual = '';
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (fonte.widthOfTextAtSize(teste, tamanho) > larguraMm * MM && atual) { linhas.push(atual); atual = p; }
    else atual = teste;
  }
  if (atual) linhas.push(atual);
  return linhas.slice(0, max);
}

export async function gerarEtiquetasPdf(pedidos: PedidoEtiqueta[], rem: Remetente, baseRastreio: string) {
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrito = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.CourierBold);
  const t = (page: PDFPage, s: string, xmm: number, ymm: number, size: number, font: PDFFont, cor = TINTA, alinhar: 'l' | 'r' | 'c' = 'l') => {
    const w = font.widthOfTextAtSize(s, size);
    const x = alinhar === 'r' ? xmm * MM - w : alinhar === 'c' ? xmm * MM - w / 2 : xmm * MM;
    page.drawText(s, { x, y: H - ymm * MM, size, font, color: cor });
  };

  for (const p of pedidos) {
    const qr = bwipjs.toSVG({ bcid: 'qrcode', text: `${baseRastreio}/${p.codigo_rastreio}` });
    p.volumes.forEach((v, i) => {
      const page = pdf.addPage([W, H]);
      page.drawRectangle({ x: 0, y: H - 16 * MM, width: W, height: 16 * MM, color: TINTA });
      t(page, 'ORKESTRIA', 5, 10.5, 14, negrito, rgb(1, 1, 1));
      t(page, SERVICO[p.servico] ?? p.servico.toUpperCase(), 95, 10.5, 10, negrito, AMARELO, 'r');

      t(page, 'DESTINATÁRIO', 5, 23, 7.5, normal);
      let y = 28.5;
      for (const l of quebrar(p.destinatario_nome, negrito, 12, 90, 2)) { t(page, l, 5, y, 12, negrito); y += 5; }
      y += 1.5;
      const end = `${p.logradouro}, ${p.numero}${p.complemento ? ` - ${p.complemento}` : ''}`;
      for (const l of quebrar(end, normal, 10, 90, 2)) { t(page, l, 5, y, 10, normal); y += 4.6; }
      t(page, `${p.bairro ? p.bairro + ' · ' : ''}${p.cidade}/${p.uf}`, 5, y, 10, normal); y += 4.6;
      if (p.destinatario_telefone) t(page, `Tel.: ${p.destinatario_telefone}`, 5, y, 10, normal);

      t(page, cepFmt(p.cep), 5, 62, 26, negrito);
      desenharSvg(page, bwipjs.toSVG({ bcid: 'code128', text: v.codigo_barras, height: 12, includetext: false }), 5, 67, 90, 20);
      t(page, v.codigo_barras, 50, 92, 11, mono, TINTA, 'c');

      desenharSvg(page, qr, 5, 97, 30, 30);
      t(page, 'Rastreio', 39, 101, 8, normal);
      t(page, p.codigo_rastreio, 39, 107, 13, negrito);
      t(page, `Volume ${i + 1} de ${p.volumes.length}`, 39, 113, 9, normal);
      t(page, `Peso ${Number(v.peso_kg).toLocaleString('pt-BR')} kg`, 39, 118, 9, normal);
      if (p.referencia_cliente) t(page, `Ref.: ${p.referencia_cliente}`.slice(0, 32), 39, 123, 9, normal);

      page.drawLine({ start: { x: 5 * MM, y: H - 131 * MM }, end: { x: 95 * MM, y: H - 131 * MM }, thickness: 0.5, color: rgb(0.83, 0.86, 0.9) });
      t(page, 'REMETENTE', 5, 135.5, 7.5, normal);
      t(page, quebrar(rem.nome, normal, 8.5, 90, 1)[0] ?? '', 5, 140, 8.5, normal);
      t(page, `${rem.logradouro}, ${rem.numero}${rem.bairro ? ` · ${rem.bairro}` : ''} · CEP ${cepFmt(rem.cep)}`.slice(0, 70), 5, 144.5, 8.5, normal);
    });
  }
  return await pdf.save();
}
