import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Ban } from 'lucide-react';
import Shell, { Aviso } from '../components/Shell';
import { useAuth } from '../lib/auth';
import { supabase, soDigitos } from '../lib/supabase';

type Cadastro = { id: string; nome: string; situacao: 'pendente' | 'aprovado' | 'bloqueado'; veiculo_tipo: string; veiculo_placa: string | null };

export default function Motorista() {
  const { perfil } = useAuth();
  const [cad, setCad] = useState<Cadastro | null | undefined>(undefined);
  const [f, setF] = useState({ nome: perfil?.nome ?? '', cpf: '', telefone: '', veiculo_tipo: 'moto', veiculo_placa: '', cnh_numero: '', chave_pix: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const carregar = () => supabase.from('motoristas').select('id, nome, situacao, veiculo_tipo, veiculo_placa').maybeSingle().then(({ data }) => setCad((data as Cadastro) ?? null));
  useEffect(() => { carregar(); }, []);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');
    const cpf = soDigitos(f.cpf);
    if (cpf.length !== 11) { setErro('O CPF precisa ter 11 números.'); return; }
    setEnviando(true);
    const { error } = await supabase.from('motoristas').insert({
      usuario_id: perfil!.id, nome: f.nome, cpf, telefone: soDigitos(f.telefone),
      veiculo_tipo: f.veiculo_tipo, veiculo_placa: f.veiculo_placa.toUpperCase() || null,
      cnh_numero: soDigitos(f.cnh_numero) || null, chave_pix: f.chave_pix || null,
    });
    setEnviando(false);
    if (error) setErro(error.message.includes('duplicate') ? 'Já existe um cadastro com esse CPF.' : 'Não foi possível enviar o cadastro. Confira os dados e tente de novo.');
    else carregar();
  };

  if (cad === undefined) return <Shell><p className="text-ink-soft">Carregando…</p></Shell>;

  if (cad) {
    const s = {
      pendente: { Icon: Clock, cor: 'text-amber-600', t: 'Cadastro em análise', d: 'A equipe Orkestria está conferindo os seus dados. Você recebe as rotas assim que o cadastro for aprovado.' },
      aprovado: { Icon: CheckCircle2, cor: 'text-emerald-600', t: 'Cadastro aprovado', d: 'Você já pode receber rotas. A rota do dia aparece aqui quando for liberada.' },
      bloqueado: { Icon: Ban, cor: 'text-red-600', t: 'Cadastro bloqueado', d: 'Fale com a equipe Orkestria para entender o que falta.' },
    }[cad.situacao];
    return (
      <Shell>
        <div className="card mx-auto max-w-xl p-8">
          <s.Icon size={36} className={s.cor} aria-hidden />
          <h1 className="mt-4 text-2xl font-semibold">{s.t}</h1>
          <p className="mt-2 text-ink-soft">{s.d}</p>
          <p className="mt-6 text-sm text-ink-soft">{cad.nome} · {cad.veiculo_tipo}{cad.veiculo_placa ? ` · ${cad.veiculo_placa}` : ''}</p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mx-auto max-w-xl">
        <h1 className="text-2xl font-semibold">Seu cadastro de motorista</h1>
        <p className="mt-2 text-ink-soft">Preencha uma vez. A equipe Orkestria confere e libera você para receber rotas.</p>
        <form onSubmit={enviar} className="card mt-6 grid gap-4 p-6 sm:grid-cols-2">
          <label className="field sm:col-span-2">Nome completo<input required value={f.nome} onChange={set('nome')} /></label>
          <label className="field">CPF<input required inputMode="numeric" value={f.cpf} onChange={set('cpf')} /></label>
          <label className="field">Celular com DDD<input required inputMode="tel" value={f.telefone} onChange={set('telefone')} /></label>
          <label className="field">Veículo
            <select value={f.veiculo_tipo} onChange={set('veiculo_tipo')}>
              <option value="moto">Moto</option><option value="carro">Carro</option><option value="utilitario">Utilitário</option>
            </select>
          </label>
          <label className="field">Placa<input value={f.veiculo_placa} onChange={set('veiculo_placa')} /></label>
          <label className="field">Número da CNH<input inputMode="numeric" value={f.cnh_numero} onChange={set('cnh_numero')} /></label>
          <label className="field">Chave Pix para repasses<input value={f.chave_pix} onChange={set('chave_pix')} /></label>
          {erro && <div className="sm:col-span-2"><Aviso tom="erro">{erro}</Aviso></div>}
          <div className="sm:col-span-2"><button className="btn-signal w-full py-3" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar cadastro'}</button></div>
        </form>
        <p className="mt-4 text-sm text-ink-soft">O envio de fotos da CNH e do documento do veículo entra na Etapa 4.</p>
      </div>
    </Shell>
  );
}
