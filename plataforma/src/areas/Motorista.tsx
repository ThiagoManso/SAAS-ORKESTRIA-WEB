import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, Ban, Camera, FileCheck2, AlertTriangle, Loader2, Pencil } from 'lucide-react';
import Shell, { Aviso } from '../components/Shell';
import InstalarApp from '../components/InstalarApp';
import RotasMotorista from './motorista/Rotas';
import { useAuth } from '../lib/auth';
import { supabase, soDigitos } from '../lib/supabase';
import { DOCUMENTOS, TERMOS_VERSAO, VEICULO, cpfValido, enviarDocumento, formatarCpf, type Documento, type TipoDoc } from '../lib/motoristas';

type Cadastro = {
  id: string; nome: string; cpf: string; telefone: string; cnh_numero: string | null; cnh_categoria: string | null; cnh_validade: string | null;
  veiculo_tipo: string; veiculo_placa: string | null; veiculo_modelo: string | null; cep_base: string | null; chave_pix: string | null;
  situacao: 'pendente' | 'em_ajuste' | 'aprovado' | 'bloqueado'; enviado_analise_em: string | null; motivo: string | null;
};
const CAMPOS = 'id, nome, cpf, telefone, cnh_numero, cnh_categoria, cnh_validade, veiculo_tipo, veiculo_placa, veiculo_modelo, cep_base, chave_pix, situacao, enviado_analise_em, motivo';

export default function Motorista() {
  const [cad, setCad] = useState<Cadastro | null | undefined>(undefined);
  const [docs, setDocs] = useState<Documento[]>([]);

  const carregar = useCallback(async () => {
    const { data } = await supabase.from('motoristas').select(CAMPOS).maybeSingle();
    setCad((data as Cadastro) ?? null);
    if (data) {
      const { data: d } = await supabase.from('motorista_documentos').select('id, tipo, arquivo_path, situacao, observacao, enviado_em').eq('motorista_id', data.id);
      setDocs((d as Documento[]) ?? []);
    }
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (cad === undefined) return <Shell><p className="text-ink-soft">Carregando…</p></Shell>;

  const emEdicao = !cad || cad.situacao === 'em_ajuste' || (cad.situacao === 'pendente' && !cad.enviado_analise_em);

  return (
    <Shell>
      <div className="mx-auto max-w-xl">
        <InstalarApp />
        {emEdicao ? <Cadastro cad={cad} docs={docs} recarregar={carregar} /> : cad!.situacao === 'aprovado' ? <RotasMotorista /> : <Situacao cad={cad!} docs={docs} />}
      </div>
    </Shell>
  );
}

// ---------- Situação depois do envio ----------
function Situacao({ cad, docs }: { cad: Cadastro; docs: Documento[] }) {
  const s = {
    pendente: { Icon: Clock, cor: 'text-amber-600', t: 'Cadastro em análise', d: 'A equipe Orkestria está conferindo seus dados e documentos. A resposta costuma sair em até 1 dia útil e aparece aqui.' },
    em_ajuste: { Icon: AlertTriangle, cor: 'text-orange-600', t: '', d: '' },
    aprovado: { Icon: CheckCircle2, cor: 'text-emerald-600', t: 'Cadastro aprovado', d: 'Você já pode receber rotas. A rota do dia vai aparecer aqui quando for liberada pela operação.' },
    bloqueado: { Icon: Ban, cor: 'text-red-600', t: 'Cadastro bloqueado', d: 'Você não recebe rotas enquanto o cadastro estiver bloqueado. Fale com a equipe Orkestria pelo WhatsApp (11) 98881-0083.' },
  }[cad.situacao];
  return (
    <div className="card p-6 sm:p-8">
      <s.Icon size={36} className={s.cor} aria-hidden />
      <h1 className="mt-4 text-2xl font-semibold">{s.t}</h1>
      <p className="mt-2 text-ink-soft">{s.d}</p>
      {cad.situacao === 'bloqueado' && cad.motivo && <div className="mt-4"><Aviso tom="erro">Motivo: {cad.motivo}</Aviso></div>}
      <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-line pt-5 text-sm">
        <div><dt className="text-ink-soft">Nome</dt><dd className="font-medium">{cad.nome}</dd></div>
        <div><dt className="text-ink-soft">CPF</dt><dd className="font-medium">{formatarCpf(cad.cpf)}</dd></div>
        <div><dt className="text-ink-soft">Veículo</dt><dd className="font-medium">{VEICULO[cad.veiculo_tipo]}{cad.veiculo_placa ? ` · ${cad.veiculo_placa}` : ''}</dd></div>
        <div><dt className="text-ink-soft">Documentos</dt><dd className="font-medium">{docs.length} enviados</dd></div>
      </dl>
    </div>
  );
}

// ---------- Cadastro em 3 passos: dados, documentos, termos ----------
function Cadastro({ cad, docs, recarregar }: { cad: Cadastro | null; docs: Documento[]; recarregar: () => Promise<void> }) {
  const { perfil } = useAuth();
  const [editandoDados, setEditandoDados] = useState(!cad);
  const docsOk = DOCUMENTOS.every(d => docs.some(x => x.tipo === d.tipo && x.situacao !== 'recusado'));

  return (
    <>
      <h1 className="text-2xl font-semibold">{cad?.situacao === 'em_ajuste' ? 'Ajuste seu cadastro' : 'Seja motorista parceiro'}</h1>
      <p className="mt-2 text-ink-soft">Três passos, feitos uma vez. A equipe Orkestria confere e libera você para receber rotas.</p>
      {cad?.situacao === 'em_ajuste' && cad.motivo && (
        <div className="mt-4 rounded-xl border-2 border-orange-300 bg-orange-50 p-4">
          <p className="font-semibold text-orange-900">O que precisa ser ajustado</p>
          <p className="mt-1 text-orange-900">{cad.motivo}</p>
        </div>
      )}

      <Passo n={1} titulo="Seus dados" feito={!!cad && !editandoDados}
        acao={cad && !editandoDados ? <button className="btn-ghost text-sm" onClick={() => setEditandoDados(true)}><Pencil size={14} aria-hidden /> Editar</button> : null}>
        {editandoDados
          ? <FormDados cad={cad} nomeInicial={perfil?.nome ?? ''} usuarioId={perfil!.id} salvo={async () => { await recarregar(); setEditandoDados(false); }} />
          : cad && <p className="text-sm text-ink-soft">{cad.nome} · CPF {formatarCpf(cad.cpf)} · {VEICULO[cad.veiculo_tipo]} {cad.veiculo_placa ?? ''} · CNH {cad.cnh_categoria}, válida até {cad.cnh_validade?.split('-').reverse().join('/')}</p>}
      </Passo>

      <Passo n={2} titulo="Documentos" feito={docsOk} bloqueado={!cad}>
        {cad && <div className="grid gap-3">{DOCUMENTOS.map(d => <CartaoDoc key={d.tipo} motoristaId={cad.id} def={d} doc={docs.find(x => x.tipo === d.tipo)} recarregar={recarregar} />)}</div>}
      </Passo>

      <Passo n={3} titulo="Termos e envio" feito={false} bloqueado={!cad || !docsOk || editandoDados}>
        {cad && docsOk && !editandoDados && <Termos recarregar={recarregar} />}
      </Passo>
    </>
  );
}

function Passo({ n, titulo, feito, bloqueado = false, acao, children }: { n: number; titulo: string; feito: boolean; bloqueado?: boolean; acao?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={`card mt-5 p-5 ${bloqueado ? 'opacity-55' : ''}`} aria-disabled={bloqueado}>
      <div className="flex items-center gap-3">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${feito ? 'bg-emerald-500 text-white' : 'bg-ink text-white'}`}>
          {feito ? <CheckCircle2 size={18} aria-label="Concluído" /> : n}
        </span>
        <h2 className="flex-1 text-lg font-semibold">{titulo}</h2>
        {acao}
      </div>
      {!bloqueado && <div className="mt-4">{children}</div>}
    </section>
  );
}

function FormDados({ cad, nomeInicial, usuarioId, salvo }: { cad: Cadastro | null; nomeInicial: string; usuarioId: string; salvo: () => Promise<void> }) {
  const [f, setF] = useState({
    nome: cad?.nome ?? nomeInicial, cpf: cad?.cpf ?? '', telefone: cad?.telefone ?? '', cep_base: cad?.cep_base ?? '',
    cnh_numero: cad?.cnh_numero ?? '', cnh_categoria: cad?.cnh_categoria ?? '', cnh_validade: cad?.cnh_validade ?? '',
    veiculo_tipo: cad?.veiculo_tipo ?? 'moto', veiculo_placa: cad?.veiculo_placa ?? '', veiculo_modelo: cad?.veiculo_modelo ?? '', chave_pix: cad?.chave_pix ?? '',
  });
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault(); setErro('');
    const cpf = soDigitos(f.cpf), tel = soDigitos(f.telefone), cep = soDigitos(f.cep_base);
    const placa = f.veiculo_placa.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cpfValido(cpf)) return setErro('Confira o CPF: os números não batem.');
    if (tel.length < 10) return setErro('Informe o celular com DDD.');
    if (cep && cep.length !== 8) return setErro('O CEP precisa ter 8 números.');
    if (!/^[A-Z]{3}\d[A-Z0-9]\d{2}$/.test(placa)) return setErro('Placa inválida. Use o formato ABC1D23 ou ABC1234.');
    if (f.cnh_validade && f.cnh_validade < new Date().toISOString().slice(0, 10)) return setErro('A CNH está vencida. Só é possível cadastrar com CNH válida.');
    if (f.veiculo_tipo === 'moto' ? !f.cnh_categoria.includes('A') : !/[BCDE]/.test(f.cnh_categoria)) return setErro(`A categoria da CNH não permite dirigir ${f.veiculo_tipo === 'moto' ? 'moto' : 'esse veículo'}.`);
    setSalvando(true);
    const dados = {
      nome: f.nome.trim(), cpf, telefone: tel, cep_base: cep || null, cnh_numero: soDigitos(f.cnh_numero), cnh_categoria: f.cnh_categoria,
      cnh_validade: f.cnh_validade, veiculo_tipo: f.veiculo_tipo, veiculo_placa: placa, veiculo_modelo: f.veiculo_modelo.trim() || null, chave_pix: f.chave_pix.trim(),
    };
    const { error } = cad
      ? await supabase.from('motoristas').update(dados).eq('id', cad.id)
      : await supabase.from('motoristas').insert({ ...dados, usuario_id: usuarioId });
    setSalvando(false);
    if (error) return setErro(error.message.includes('motoristas_cpf_key') ? 'Já existe um cadastro com esse CPF.' : error.message.includes('CPF') ? 'CPF inválido.' : 'Não foi possível salvar. Confira os dados e tente de novo.');
    await salvo();
  };

  return (
    <form onSubmit={salvar} className="grid gap-4 sm:grid-cols-2">
      <label className="field sm:col-span-2">Nome completo<input required autoComplete="name" value={f.nome} onChange={set('nome')} /></label>
      <label className="field">CPF<input required inputMode="numeric" value={f.cpf} onChange={set('cpf')} /></label>
      <label className="field">Celular com DDD<input required inputMode="tel" autoComplete="tel" value={f.telefone} onChange={set('telefone')} /></label>
      <label className="field">Número da CNH<input required inputMode="numeric" value={f.cnh_numero} onChange={set('cnh_numero')} /></label>
      <label className="field">Categoria da CNH
        <select required value={f.cnh_categoria} onChange={set('cnh_categoria')}>
          <option value="">Escolha</option>{['A', 'B', 'AB', 'C', 'AC', 'D', 'AD', 'E', 'AE'].map(c => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="field">Validade da CNH<input required type="date" value={f.cnh_validade} onChange={set('cnh_validade')} /></label>
      <label className="field">Veículo
        <select value={f.veiculo_tipo} onChange={set('veiculo_tipo')}>
          <option value="moto">Moto</option><option value="carro">Carro</option><option value="utilitario">Utilitário (van, Fiorino)</option>
        </select>
      </label>
      <label className="field">Placa<input required autoCapitalize="characters" value={f.veiculo_placa} onChange={set('veiculo_placa')} placeholder="ABC1D23" /></label>
      <label className="field">Modelo<input value={f.veiculo_modelo} onChange={set('veiculo_modelo')} placeholder="Ex.: Honda CG 160" /></label>
      <label className="field">CEP de onde você sai<input inputMode="numeric" value={f.cep_base} onChange={set('cep_base')} /></label>
      <label className="field">Chave Pix para repasses<input required value={f.chave_pix} onChange={set('chave_pix')} placeholder="CPF, celular, e-mail ou aleatória" /></label>
      {erro && <div className="sm:col-span-2"><Aviso tom="erro">{erro}</Aviso></div>}
      <div className="sm:col-span-2"><button className="btn-signal w-full py-3" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar e continuar'}</button></div>
    </form>
  );
}

function CartaoDoc({ motoristaId, def, doc, recarregar }: { motoristaId: string; def: (typeof DOCUMENTOS)[number]; doc?: Documento; recarregar: () => Promise<void> }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const escolher = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arq = e.target.files?.[0]; e.target.value = '';
    if (!arq) return;
    setEnviando(true); setErro('');
    try { await enviarDocumento(motoristaId, def.tipo as TipoDoc, arq, doc); await recarregar(); }
    catch (x) { setErro((x as Error).message); }
    setEnviando(false);
  };
  const recusado = doc?.situacao === 'recusado';
  return (
    <div className={`rounded-xl border p-4 ${recusado ? 'border-orange-300 bg-orange-50' : doc ? 'border-emerald-200 bg-emerald-50/50' : 'border-line'}`}>
      <div className="flex items-start gap-3">
        {doc && !recusado ? <FileCheck2 size={22} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /> : <Camera size={22} className="mt-0.5 shrink-0 text-ink-soft" aria-hidden />}
        <div className="flex-1">
          <p className="font-semibold">{def.nome}</p>
          <p className="mt-0.5 text-sm text-ink-soft">{recusado ? `Recusado: ${doc!.observacao ?? 'envie de novo'}` : doc ? (doc.situacao === 'aprovado' ? 'Conferido pela equipe' : 'Enviado') : def.dica}</p>
          {erro && <p className="mt-1 text-sm text-red-700" role="alert">{erro}</p>}
        </div>
        {doc?.situacao !== 'aprovado' && (
          <button type="button" className={doc && !recusado ? 'btn-ghost text-sm' : 'btn-signal text-sm'} disabled={enviando} onClick={() => entrada.current?.click()}>
            {enviando ? <Loader2 size={16} className="animate-spin" aria-label="Enviando" /> : doc ? 'Trocar' : 'Enviar'}
          </button>
        )}
      </div>
      <input ref={entrada} type="file" accept="image/*,application/pdf" {...(def.tipo === 'selfie' ? { capture: 'user' as const } : {})}className="hidden" onChange={escolher} />
    </div>
  );
}

function Termos({ recarregar }: { recarregar: () => Promise<void> }) {
  const [aceito, setAceito] = useState(false);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async () => {
    setEnviando(true); setErro('');
    const { error } = await supabase.rpc('enviar_cadastro_motorista', { p_termos_versao: TERMOS_VERSAO });
    setEnviando(false);
    if (error) return setErro(error.message);
    await recarregar();
  };
  return (
    <>
      <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg bg-paper p-4 text-sm text-ink-soft">
        <p><strong className="text-ink">Parceria.</strong> Você presta serviço de entrega como parceiro autônomo, sem vínculo de emprego e sem exclusividade. Aceita as rotas que quiser.</p>
        <p><strong className="text-ink">Repasse.</strong> Você recebe o valor por entrega mostrado na rota antes de aceitá-la, pago por Pix na chave cadastrada.</p>
        <p><strong className="text-ink">Cuidado com os pacotes.</strong> Da coleta até a entrega, o pacote fica sob sua guarda. Cada entrega é registrada no app com foto e nome de quem recebeu.</p>
        <p><strong className="text-ink">Seus dados.</strong> Seus documentos são usados só para conferir o cadastro e cumprir obrigações legais. Ficam guardados com acesso restrito à equipe Orkestria.</p>
        <p>Esta é a versão inicial dos termos. O contrato de parceria completo será enviado para assinatura antes da primeira rota.</p>
      </div>
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 accent-route" checked={aceito} onChange={e => setAceito(e.target.checked)} />
        Li e aceito os termos de parceria e autorizo o uso dos meus documentos para a análise do cadastro.
      </label>
      {erro && <div className="mt-3"><Aviso tom="erro">{erro}</Aviso></div>}
      <button className="btn-signal mt-4 w-full py-3" disabled={!aceito || enviando} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar cadastro para análise'}</button>
    </>
  );
}
