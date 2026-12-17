import React, { useEffect, useState } from 'react';
import { CheckCircle2, Printer } from 'lucide-react';
import { Aviso } from '../../components/Shell';
import { supabase, reais, soDigitos } from '../../lib/supabase';
import { buscarCep, cepCoberto, formatarCep } from '../../lib/cep';
import { criarPedidos, dadosEtiquetas } from '../../lib/pedidos';
import { gerarEtiquetas } from '../../lib/etiquetas';

const VAZIO = { referencia_cliente: '', destinatario_nome: '', destinatario_telefone: '', destinatario_email: '', cep: '', logradouro: '', numero: '', complemento: '', bairro: '', observacao: '', peso_kg: '', volumes: '1', valor_nota: '' };

type Cotacao = { atendido: boolean; valor_centavos?: number; frete_centavos?: number; ad_valorem_centavos?: number; gris_centavos?: number; motivo?: string; prazo?: string; regiao?: string };
const numero = (v: string) => Number(v.replace(/\./g, '').replace(',', '.'));

export default function NovoPedidoForm({ clienteId, aoCriar }: { clienteId: string; aoCriar: () => void }) {
  const [f, setF] = useState(VAZIO);
  const [cot, setCot] = useState<Cotacao | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [criado, setCriado] = useState<{ id: string; codigo_rastreio: string } | null>(null);

  const set = (k: keyof typeof VAZIO) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF(prev => ({ ...prev, [k]: k === 'cep' ? formatarCep(e.target.value) : e.target.value }));

  // Endereço pelo CEP
  useEffect(() => {
    const d = soDigitos(f.cep);
    if (d.length !== 8) return;
    setBuscando(true);
    buscarCep(d).then(end => {
      setBuscando(false);
      if (end) setF(prev => ({ ...prev, logradouro: prev.logradouro || end.logradouro, bairro: prev.bairro || end.bairro }));
    });
  }, [f.cep]);

  // Cotação ao vivo
  useEffect(() => {
    const d = soDigitos(f.cep);
    const peso = Number(f.peso_kg.replace(',', '.'));
    if (d.length !== 8 || !(peso > 0)) { setCot(null); return; }
    const t = setTimeout(async () => {
      const nota = numero(f.valor_nota);
      const { data } = await supabase.rpc('cotar', { p_cep: d, p_peso_kg: peso, p_valor_nota: nota > 0 ? nota : null });
      setCot(data as Cotacao);
    }, 350);
    return () => clearTimeout(t);
  }, [f.cep, f.peso_kg, f.valor_nota]);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    if (!cepCoberto(f.cep)) return setErro('Este CEP está fora da área atendida no piloto (capital de SP).');
    const peso = Number(f.peso_kg.replace(',', '.'));
    if (!(peso > 0)) return setErro('Informe o peso total em kg.');
    setSalvando(true);
    try {
      const [p] = await criarPedidos(clienteId, [{ ...f, peso_kg: peso, volumes: Number(f.volumes) || 1, valor_nota: numero(f.valor_nota) || null }]);
      setCriado(p);
      aoCriar();
    } catch (err) {
      setErro((err as Error).message);
    }
    setSalvando(false);
  };

  const imprimir = async () => {
    if (!criado) return;
    const { pedidos, remetente } = await dadosEtiquetas([criado.id]);
    await gerarEtiquetas(pedidos, remetente, `etiqueta-${criado.codigo_rastreio}.pdf`);
  };

  if (criado) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <CheckCircle2 size={44} className="text-emerald-600" aria-hidden />
        <h3 className="text-2xl font-semibold">Pedido criado</h3>
        <p className="text-ink-soft">Código de rastreio</p>
        <p className="font-mono text-2xl font-bold tracking-wide">{criado.codigo_rastreio}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <button className="btn-signal" onClick={imprimir}><Printer size={16} aria-hidden /> Imprimir etiqueta</button>
          <button className="btn-line" onClick={() => { setF(VAZIO); setCot(null); setCriado(null); }}>Criar outro pedido</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={salvar} className="grid gap-4 sm:grid-cols-6">
      <p className="sm:col-span-6 text-sm font-semibold text-ink-soft">Destinatário</p>
      <label className="field sm:col-span-4">Nome<input required value={f.destinatario_nome} onChange={set('destinatario_nome')} /></label>
      <label className="field sm:col-span-2">Celular<input inputMode="tel" value={f.destinatario_telefone} onChange={set('destinatario_telefone')} /></label>
      <label className="field sm:col-span-3">E-mail (recebe o rastreio)<input type="email" value={f.destinatario_email} onChange={set('destinatario_email')} /></label>
      <label className="field sm:col-span-3">Referência do seu pedido<input value={f.referencia_cliente} onChange={set('referencia_cliente')} placeholder="Ex.: número da nota ou do pedido" /></label>

      <p className="sm:col-span-6 mt-2 text-sm font-semibold text-ink-soft">Endereço de entrega</p>
      <label className="field sm:col-span-2">CEP<input required inputMode="numeric" value={f.cep} onChange={set('cep')} placeholder="00000-000" /></label>
      <label className="field sm:col-span-4">Rua<input required value={f.logradouro} onChange={set('logradouro')} placeholder={buscando ? 'Buscando…' : ''} /></label>
      <label className="field sm:col-span-2">Número<input required value={f.numero} onChange={set('numero')} /></label>
      <label className="field sm:col-span-2">Complemento<input value={f.complemento} onChange={set('complemento')} /></label>
      <label className="field sm:col-span-2">Bairro<input value={f.bairro} onChange={set('bairro')} /></label>

      <p className="sm:col-span-6 mt-2 text-sm font-semibold text-ink-soft">Carga</p>
      <label className="field sm:col-span-2">Peso total (kg)<input required inputMode="decimal" value={f.peso_kg} onChange={set('peso_kg')} placeholder="Ex.: 2,5" /></label>
      <label className="field sm:col-span-2">Volumes<input required type="number" min={1} max={50} value={f.volumes} onChange={set('volumes')} /></label>
      <label className="field sm:col-span-2">Valor da nota (R$)<input inputMode="decimal" value={f.valor_nota} onChange={set('valor_nota')} placeholder="Ex.: 350,00" /></label>
      <div className="sm:col-span-6 flex flex-col justify-end">
        <div className={`rounded-lg border px-3 py-2.5 ${cot?.atendido ? 'border-emerald-300 bg-emerald-50' : cot ? 'border-red-300 bg-red-50' : 'border-line bg-paper'}`} aria-live="polite">
          {!cot && <span className="text-sm text-ink-soft">Frete aparece aqui</span>}
          {cot?.atendido && <>
            <span className="block text-xs text-ink-soft">{cot.regiao} · {cot.prazo}</span>
            <span className="font-display text-lg font-semibold">{reais(cot.valor_centavos)}</span>
            <span className="block text-xs text-ink-soft">Frete {reais(cot.frete_centavos)}{cot.ad_valorem_centavos || cot.gris_centavos ? ` + ad valorem ${reais(cot.ad_valorem_centavos)} + GRIS ${reais(cot.gris_centavos)}` : ' · ad valorem e GRIS entram com o valor da nota'}</span>
          </>}
          {cot && !cot.atendido && <span className="text-sm text-red-900">{cot.motivo}</span>}
        </div>
      </div>
      <label className="field sm:col-span-6">Observação para o motorista<textarea className="input min-h-16" value={f.observacao} onChange={set('observacao')} /></label>

      {erro && <div className="sm:col-span-6"><Aviso tom="erro">{erro}</Aviso></div>}
      <div className="sm:col-span-6 flex justify-end">
        <button className="btn-signal px-6" disabled={salvando || (cot !== null && !cot.atendido)}>{salvando ? 'Criando…' : 'Criar pedido'}</button>
      </div>
    </form>
  );
}
