import React, { useState } from 'react';
import { sendContact, hasContact } from '../config';

const cep = (v: string) => v.replace(/\D/g, '').slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');

function Notice({ state }: { state: 'idle' | 'sent' | 'nocontact' }) {
  if (state === 'sent') return <p role="status" className="text-sm text-ink-soft">Abrimos sua mensagem no WhatsApp ou no e-mail. É só enviar.</p>;
  if (state === 'nocontact') return <p role="alert" className="text-sm text-red-700">O canal de contato ainda não foi configurado neste site. Tente de novo em breve.</p>;
  return null;
}

export function QuoteForm() {
  const [f, setF] = useState({ origem: '', destino: '', volume: '', nome: '', empresa: '' });
  const [state, setState] = useState<'idle' | 'sent' | 'nocontact'>('idle');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: k === 'origem' || k === 'destino' ? cep(e.target.value) : e.target.value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = sendContact('Cotação de frete Orkestria', [
      `Nome: ${f.nome}`, `Empresa: ${f.empresa}`,
      `CEP de coleta: ${f.origem}`, `CEP de entrega (principal): ${f.destino}`,
      `Volume mensal: ${f.volume}`,
    ]);
    setState(ok ? 'sent' : 'nocontact');
  };

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <label className="field">CEP de coleta<input required inputMode="numeric" placeholder="00000-000" value={f.origem} onChange={set('origem')} /></label>
      <label className="field">CEP de entrega principal<input required inputMode="numeric" placeholder="00000-000" value={f.destino} onChange={set('destino')} /></label>
      <label className="field sm:col-span-2">Entregas por mês
        <select required value={f.volume} onChange={set('volume')}>
          <option value="" disabled>Escolha uma faixa</option>
          <option>Até 300</option><option>De 300 a 1.000</option><option>De 1.000 a 5.000</option><option>Mais de 5.000</option>
        </select>
      </label>
      <label className="field">Seu nome<input required autoComplete="name" value={f.nome} onChange={set('nome')} /></label>
      <label className="field">Empresa<input required autoComplete="organization" value={f.empresa} onChange={set('empresa')} /></label>
      <div className="sm:col-span-2 flex flex-wrap items-center gap-4 pt-2">
        <button type="submit" className="btn-signal">Pedir cotação</button>
        <Notice state={state} />
      </div>
    </form>
  );
}

export function TrackForm() {
  const [code, setCode] = useState('');
  const [done, setDone] = useState(false);
  return (
    <form onSubmit={e => { e.preventDefault(); setDone(true); }} className="flex flex-col gap-3">
      <div className="flex flex-col gap-3">
        <label className="field flex-1"><span className="sr-only">Código de rastreio</span>
          <input required placeholder="Código de rastreio" value={code} onChange={e => { setCode(e.target.value.toUpperCase()); setDone(false); }} />
        </label>
        <button type="submit" className="btn-signal">Rastrear</button>
      </div>
      {done && (
        <p role="status" className="text-sm text-[#B7C2D3]">
          O rastreio online abre junto com a nossa operação piloto. Até lá, fale com quem enviou o seu pedido.
        </p>
      )}
    </form>
  );
}

export function PartnerButton({ kind }: { kind: 'motorista' | 'ponto' }) {
  if (kind === 'motorista') {
    return (
      <a className="btn-line" href="https://orkestria-plataforma.vercel.app/entrar?motorista">Quero ser motorista parceiro</a>
    );
  }
  return <PartnerContact kind={kind} />;
}

function PartnerContact({ kind }: { kind: 'motorista' | 'ponto' }) {
  const [state, setState] = useState<'idle' | 'sent' | 'nocontact'>('idle');
  const label = kind === 'motorista' ? 'Quero ser motorista parceiro' : 'Quero ser ponto de retirada';
  return (
    <div className="flex flex-col items-start gap-2">
      <button className="btn-line" onClick={() => setState(sendContact(label, ['Nome:', 'Cidade:', kind === 'motorista' ? 'Veículo:' : 'Endereço da loja:']) ? 'sent' : 'nocontact')}>
        {label}
      </button>
      <Notice state={state} />
    </div>
  );
}

export { hasContact };
