import React, { useState } from 'react';
import { Download, FileUp, Printer, CheckCircle2 } from 'lucide-react';
import { Aviso } from '../../components/Shell';
import { soDigitos } from '../../lib/supabase';
import { buscarCep, cepCoberto, formatarCep } from '../../lib/cep';
import { criarPedidos, dadosEtiquetas, NovoPedido } from '../../lib/pedidos';
import { gerarEtiquetas } from '../../lib/etiquetas';

const COLUNAS = ['referencia', 'destinatario', 'telefone', 'email', 'cep', 'rua', 'numero', 'complemento', 'bairro', 'peso_kg', 'volumes', 'valor_nota'];
const EXEMPLO = [
  'NF-1001;Ana Souza;11988887777;ana@email.com;04538133;Av. Brigadeiro Faria Lima;3477;Sala 10;Itaim Bibi;1,5;1;350,00',
  'NF-1002;Bruno Lima;11977776666;;01310100;;1578;;;4;2;',
];

type Linha = NovoPedido & { linha: number; erros: string[] };

function lerCsv(texto: string): string[][] {
  const sep = (texto.split('\n')[0].match(/;/g)?.length ?? 0) >= (texto.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const linhas: string[][] = [];
  let campo = '', linha: string[] = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      linha.push(campo); campo = '';
      if (linha.some(v => v.trim())) linhas.push(linha);
      linha = [];
    } else campo += c;
  }
  linha.push(campo);
  if (linha.some(v => v.trim())) linhas.push(linha);
  return linhas;
}

export default function ImportarPlanilha({ clienteId, aoCriar }: { clienteId: string; aoCriar: () => void }) {
  const [linhas, setLinhas] = useState<Linha[] | null>(null);
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [criados, setCriados] = useState<{ id: string; codigo_rastreio: string }[] | null>(null);

  const baixarModelo = () => {
    const csv = '\uFEFF' + [COLUNAS.join(';'), ...EXEMPLO].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'modelo-pedidos-orkestria.csv';
    a.click();
  };

  const abrir = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arq = e.target.files?.[0];
    if (!arq) return;
    setErro(''); setLinhas(null); setLendo(true);
    const bruto = lerCsv((await arq.text()).replace(/^\uFEFF/, ''));
    const cab = bruto[0]?.map(c => c.trim().toLowerCase());
    if (!cab || !cab.includes('cep') || !cab.includes('destinatario')) {
      setLendo(false);
      return setErro('Não reconheci as colunas. Use o modelo: a primeira linha precisa ter os nomes das colunas.');
    }
    const col = (row: string[], nome: string) => (row[cab.indexOf(nome)] ?? '').trim();
    const cacheCep = new Map<string, Awaited<ReturnType<typeof buscarCep>>>();
    const saida: Linha[] = [];
    for (const [i, row] of bruto.slice(1).entries()) {
      const cep = soDigitos(col(row, 'cep'));
      let rua = col(row, 'rua'), bairro = col(row, 'bairro');
      if (cep.length === 8 && (!rua || !bairro)) {
        if (!cacheCep.has(cep)) cacheCep.set(cep, await buscarCep(cep));
        const end = cacheCep.get(cep);
        rua = rua || end?.logradouro || '';
        bairro = bairro || end?.bairro || '';
      }
      const peso = Number(col(row, 'peso_kg').replace(',', '.'));
      const l: Linha = {
        linha: i + 2,
        referencia_cliente: col(row, 'referencia'), destinatario_nome: col(row, 'destinatario'),
        destinatario_telefone: col(row, 'telefone'), destinatario_email: col(row, 'email'),
        cep, logradouro: rua, numero: col(row, 'numero'), complemento: col(row, 'complemento'), bairro,
        peso_kg: peso, volumes: Number(col(row, 'volumes')) || 1,
        valor_nota: Number(col(row, 'valor_nota').replace(/\./g, '').replace(',', '.')) || null, erros: [],
      };
      if (!l.destinatario_nome) l.erros.push('sem destinatário');
      if (cep.length !== 8) l.erros.push('CEP inválido');
      else if (!cepCoberto(cep)) l.erros.push('CEP fora da capital');
      if (!l.logradouro) l.erros.push('sem rua');
      if (!l.numero) l.erros.push('sem número');
      if (!(peso > 0)) l.erros.push('peso inválido');
      saida.push(l);
    }
    setLinhas(saida);
    setLendo(false);
    e.target.value = '';
  };

  const validas = linhas?.filter(l => l.erros.length === 0) ?? [];

  const criar = async () => {
    setSalvando(true); setErro('');
    try {
      const res = await criarPedidos(clienteId, validas);
      setCriados(res);
      aoCriar();
    } catch (err) { setErro((err as Error).message); }
    setSalvando(false);
  };

  const imprimir = async () => {
    if (!criados) return;
    const { pedidos, remetente } = await dadosEtiquetas(criados.map(c => c.id));
    await gerarEtiquetas(pedidos, remetente, `etiquetas-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  if (criados) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <CheckCircle2 size={44} className="text-emerald-600" aria-hidden />
        <h3 className="text-2xl font-semibold">{criados.length} pedidos criados</h3>
        <button className="btn-signal mt-2" onClick={imprimir}><Printer size={16} aria-hidden /> Imprimir todas as etiquetas</button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-line" onClick={baixarModelo}><Download size={16} aria-hidden /> Baixar modelo (CSV)</button>
        <label className="btn-signal cursor-pointer">
          <FileUp size={16} aria-hidden /> Escolher planilha
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={abrir} />
        </label>
      </div>
      <p className="text-sm text-ink-soft">
        Colunas: {COLUNAS.join(', ')}. Se a rua ou o bairro ficarem vazios, preenchemos pelo CEP. No Excel, salve como "CSV (separado por ponto e vírgula)".
      </p>
      {lendo && <Aviso>Lendo a planilha e conferindo os CEPs…</Aviso>}
      {erro && <Aviso tom="erro">{erro}</Aviso>}

      {linhas && (
        <>
          <div className="max-h-80 overflow-auto rounded-xl border border-line">
            <table className="tbl">
              <thead className="sticky top-0 bg-white"><tr><th>Linha</th><th>Destinatário</th><th>CEP</th><th>Endereço</th><th>Peso</th><th>Vol.</th><th>Situação</th></tr></thead>
              <tbody>
                {linhas.map(l => (
                  <tr key={l.linha} className={l.erros.length ? 'bg-red-50' : ''}>
                    <td>{l.linha}</td>
                    <td>{l.destinatario_nome || '—'}</td>
                    <td>{formatarCep(l.cep)}</td>
                    <td>{l.logradouro}{l.numero ? `, ${l.numero}` : ''}{l.bairro ? ` · ${l.bairro}` : ''}</td>
                    <td>{l.peso_kg > 0 ? `${l.peso_kg.toLocaleString('pt-BR')} kg` : '—'}</td>
                    <td>{l.volumes}</td>
                    <td>{l.erros.length ? <span className="text-red-800">{l.erros.join(', ')}</span> : <span className="text-emerald-700">ok</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink-soft">{validas.length} de {linhas.length} linhas prontas{linhas.length > validas.length ? '. As linhas com problema ficam de fora.' : '.'}</p>
            <button className="btn-signal" disabled={!validas.length || salvando} onClick={criar}>{salvando ? 'Criando…' : `Criar ${validas.length} pedidos`}</button>
          </div>
        </>
      )}
    </div>
  );
}
