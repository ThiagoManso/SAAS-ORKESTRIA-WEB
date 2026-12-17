import { jsPDF } from 'jspdf';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import { formatarCep } from './cep';

export type PedidoEtiqueta = {
  codigo_rastreio: string;
  referencia_cliente: string | null;
  destinatario_nome: string;
  destinatario_telefone: string | null;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string | null;
  cidade: string;
  uf: string;
  servico: string;
  volumes: { codigo_barras: string; peso_kg: number }[];
};

export type Remetente = { nome: string; cep: string; logradouro: string; numero: string; bairro: string | null };

export const urlRastreio = (codigo: string) => `${window.location.origin}/r/${codigo}`;

function codigoDeBarras(texto: string) {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, texto, { format: 'CODE128', displayValue: false, margin: 0, height: 60, width: 2 });
  return canvas.toDataURL('image/png');
}

const SERVICO: Record<string, string> = { dia_seguinte: 'DIA SEGUINTE', mesmo_dia: 'MESMO DIA', agendada: 'AGENDADA' };

// Etiqueta 10 x 15 cm (padrão de impressora térmica), uma por volume.
export async function gerarEtiquetas(pedidos: PedidoEtiqueta[], remetente: Remetente, nomeArquivo = 'etiquetas-orkestria.pdf') {
  const doc = new jsPDF({ unit: 'mm', format: [100, 150] });
  let primeira = true;

  for (const p of pedidos) {
    const qr = await QRCode.toDataURL(urlRastreio(p.codigo_rastreio), { margin: 0, width: 240 });
    const total = p.volumes.length;
    for (const [i, v] of p.volumes.entries()) {
      if (!primeira) doc.addPage([100, 150]);
      primeira = false;

      // Cabeçalho
      doc.setFillColor(15, 27, 45);
      doc.rect(0, 0, 100, 16, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('ORKESTRIA', 5, 10.5);
      doc.setFontSize(10);
      doc.setTextColor(255, 197, 49);
      doc.text(SERVICO[p.servico] ?? p.servico.toUpperCase(), 95, 10.5, { align: 'right' });

      // Destinatário
      doc.setTextColor(15, 27, 45);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text('DESTINATÁRIO', 5, 23);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(doc.splitTextToSize(p.destinatario_nome, 90).slice(0, 2), 5, 28.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      const end = `${p.logradouro}, ${p.numero}${p.complemento ? ` - ${p.complemento}` : ''}`;
      const linhas = doc.splitTextToSize(end, 90).slice(0, 2);
      doc.text(linhas, 5, 36);
      const y2 = 36 + linhas.length * 4.6;
      doc.text(`${p.bairro ?? ''}${p.bairro ? ' · ' : ''}${p.cidade}/${p.uf}`, 5, y2);
      if (p.destinatario_telefone) doc.text(`Tel.: ${p.destinatario_telefone}`, 5, y2 + 4.6);

      // CEP em destaque
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.text(formatarCep(p.cep), 5, 62);

      // Código de barras do volume
      doc.addImage(codigoDeBarras(v.codigo_barras), 'PNG', 5, 67, 90, 20);
      doc.setFont('courier', 'bold');
      doc.setFontSize(11);
      doc.text(v.codigo_barras, 50, 92, { align: 'center' });

      // QR de rastreio + dados do volume
      doc.addImage(qr, 'PNG', 5, 97, 30, 30);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text('Rastreio', 39, 101);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(p.codigo_rastreio, 39, 107);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Volume ${i + 1} de ${total}`, 39, 113);
      doc.text(`Peso ${Number(v.peso_kg).toLocaleString('pt-BR')} kg`, 39, 118);
      if (p.referencia_cliente) doc.text(`Ref.: ${p.referencia_cliente}`.slice(0, 32), 39, 123);

      // Remetente
      doc.setDrawColor(211, 219, 229);
      doc.line(5, 131, 95, 131);
      doc.setFontSize(7.5);
      doc.text('REMETENTE', 5, 135.5);
      doc.setFontSize(8.5);
      doc.text(doc.splitTextToSize(remetente.nome, 90)[0], 5, 140);
      doc.text(`${remetente.logradouro}, ${remetente.numero}${remetente.bairro ? ` · ${remetente.bairro}` : ''} · CEP ${formatarCep(remetente.cep)}`.slice(0, 70), 5, 144.5);
    }
  }
  doc.save(nomeArquivo);
}
