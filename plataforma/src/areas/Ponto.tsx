import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Ban, AlertTriangle, Pencil, Store } from 'lucide-react';
import Shell, { Aviso } from '../components/Shell';
import InstalarApp from '../components/InstalarApp';
import { useAuth } from '../lib/auth';
import { supabase, soDigitos } from '../lib/supabase';
import { buscarCep, cepCoberto, formatarCep } from '../lib/cep';
import { TERMOS_PONTO_VERSAO, TIPOS_PONTO, cnpjValido, formatarCnpj, textoHorario, type Horario } from '../lib/pontos';

type Cadastro = {
  id: string; nome: string; razao_social: string | null; cnpj: string; tipo: string; responsavel: string; telefone: string;
  cep: string; logradouro: string; numero: string; complemento: string | null; bairro: string | null; horario: Horario;
  capacidade_dia: number; faz_retirada: boolean; faz_postagem: boolean; situacao: 'pendente' | 'em_ajuste' | 'aprovado' | 'bloqueado'; motivo: string | null;
};
const CAMPOS = 'id, nome, razao_social, cnpj, tipo, responsavel, telefone, cep, logradouro, numero, complemento, bairro, horario, capacidade_dia, faz_retirada, faz_postagem, situacao, motivo';

export default function Ponto() {
  const [cad, setCad] = useState<Cadastro | null | undefined>(undefined);
  const [editando, setEditando] = useState(false);
  const carregar = useCallback(async () => {
    const { data } = await supabase.from('pontos_retirada').select(CAMPOS).maybeSingle();
    setCad((data as Cadastro) ?? null);
  }, []);
  useEffect(() => { carregar(); }, [carregar]);

  if (cad === undefined) return <Shell><p className="text-ink-soft">Carregando…</p></Shell>;
  const mostrarForm = !cad || editando || cad.situacao === 'em_ajuste';

  return (
    <Shell>
      <div className="mx-auto max-w-2xl">
        <InstalarApp />
        {mostrarForm
          ? <Formulario cad={cad} salvo={async () => { await carregar(); setEditando(false); }} cancelar={cad && cad.situacao !== 'em_ajuste' ? () => setEditando(false) : undefined} />
          : <Situacao cad={cad!} editar={() => setEditando(true)} />}
      </div>
    </Shell>
  );
}

function Situacao({ cad, editar }: { cad: Cadastro; editar: () => void }) {
  const s = {
    pendente: { Icon: Clock, cor: 'text-amber-600', t: 'Cadastro em análise', d: 'A equipe Orkestria vai conferir os dados e falar com você pelo WhatsApp informado. Depois de aprovado, seu balcão aparece no mapa do site.' },
    em_ajuste: { Icon: AlertTriangle, cor: 'text-orange-600', t: '', d: '' },
    aprovado: { Icon: CheckCircle2, cor: 'text-emerald-600', t: 'Balcão aprovado', d: 'Seu balcão já aparece no mapa de pontos de retirada em orkestriaos.com.br. Os pacotes começam a chegar quando a operação de retirada abrir na sua região.' },
    bloqueado: { Icon: Ban, cor: 'text-red-600', t: 'Cadastro bloqueado', d: 'Fale com a equipe Orkestria pelo WhatsApp (11) 98881-0083.' },
  }[cad.situacao];
  return (
    <div className="card p-6 sm:p-8">
      <s.Icon size={36} className={s.cor} aria-hidden />
      <h1 className="mt-4 text-2xl font-semibold">{s.t}</h1>
      <p className="mt-2 text-ink-soft">{s.d}</p>
      {cad.situacao === 'bloqueado' && cad.motivo && <div className="mt-4"><Aviso tom="erro">Motivo: {cad.motivo}</Aviso></div>}
      <dl className="mt-6 grid gap-3 border-t border-line pt-5 text-sm sm:grid-cols-2">
        <div><dt className="text-ink-soft">Balcão</dt><dd className="font-medium">{cad.nome}</dd></div>
        <div><dt className="text-ink-soft">CNPJ</dt><dd className="font-medium">{formatarCnpj(cad.cnpj)}</dd></div>
        <div className="sm:col-span-2"><dt className="text-ink-soft">Endereço</dt><dd className="font-medium">{cad.logradouro}, {cad.numero}{cad.complemento ? ` - ${cad.complemento}` : ''}{cad.bairro ? ` · ${cad.bairro}` : ''} · {formatarCep(cad.cep)}</dd></div>
        <div className="sm:col-span-2"><dt className="text-ink-soft">Horário</dt><dd className="font-medium">{textoHorario(cad.horario)}</dd></div>
        <div><dt className="text-ink-soft">Pacotes por dia</dt><dd className="font-medium">até {cad.capacidade_dia}</dd></div>
        <div><dt className="text-ink-soft">Serviços</dt><dd className="font-medium">{[cad.faz_retirada && 'Retirada', cad.faz_postagem && 'Postagem'].filter(Boolean).join(' e ')}</dd></div>
      </dl>
      {cad.situacao === 'pendente' && <button className="btn-ghost mt-5 -ml-3 text-sm" onClick={editar}><Pencil size={14} aria-hidden /> Corrigir dados</button>}
    </div>
  );
}

function Formulario({ cad, salvo, cancelar }: { cad: Cadastro | null; salvo: () => Promise<void>; cancelar?: () => void }) {
  const { perfil } = useAuth();
  const h = cad?.horario ?? { semana: ['09:00', '18:00'], sabado: ['09:00', '13:00'], domingo: null };
  const [f, setF] = useState({
    nome: cad?.nome ?? '', razao_social: cad?.razao_social ?? '', cnpj: cad?.cnpj ?? '', tipo: cad?.tipo ?? '',
    responsavel: cad?.responsavel ?? perfil?.nome ?? '', telefone: cad?.telefone ?? '', cep: cad?.cep ? formatarCep(cad.cep) : '',
    logradouro: cad?.logradouro ?? '', numero: cad?.numero ?? '', complemento: cad?.complemento ?? '', bairro: cad?.bairro ?? '',
    capacidade_dia: String(cad?.capacidade_dia ?? 20), faz_retirada: cad?.faz_retirada ?? true, faz_postagem: cad?.faz_postagem ?? false,
  });
  const [hor, setHor] = useState({
    semana: h.semana ?? ['09:00', '18:00'], sabado: h.sabado ?? ['09:00', '13:00'], domingo: h.domingo ?? ['09:00', '13:00'],
    abreSabado: !!h.sabado, abreDomingo: !!h.domingo,
  });
  const [aceito, setAceito] = useState(!!cad);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value });

  const aoMudarCep = async (v: string) => {
    const cep = formatarCep(v); setF(x => ({ ...x, cep }));
    if (soDigitos(cep).length === 8) {
      if (!cepCoberto(soDigitos(cep))) return setErro('Por enquanto só cadastramos balcões na cidade de São Paulo.');
      setErro('');
      const end = await buscarCep(soDigitos(cep));
      if (end) setF(x => ({ ...x, logradouro: end.logradouro || x.logradouro, bairro: end.bairro || x.bairro }));
    }
  };

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault(); setErro('');
    const cnpj = soDigitos(f.cnpj), tel = soDigitos(f.telefone), cep = soDigitos(f.cep);
    if (!cnpjValido(cnpj)) return setErro('Confira o CNPJ: os números não batem.');
    if (tel.length < 10) return setErro('Informe o WhatsApp com DDD.');
    if (!cepCoberto(cep)) return setErro('Por enquanto só cadastramos balcões na cidade de São Paulo.');
    if (!f.faz_retirada && !f.faz_postagem) return setErro('Escolha pelo menos um serviço.');
    if (hor.semana[0] >= hor.semana[1]) return setErro('O horário de fechamento precisa ser depois da abertura.');
    if (!aceito) return setErro('Para enviar, aceite os termos de parceria.');
    setSalvando(true);
    const dados = {
      nome: f.nome.trim(), razao_social: f.razao_social.trim() || null, cnpj, tipo: f.tipo, responsavel: f.responsavel.trim(), telefone: tel,
      cep, logradouro: f.logradouro.trim(), numero: f.numero.trim(), complemento: f.complemento.trim() || null, bairro: f.bairro.trim() || null,
      horario: { semana: hor.semana, sabado: hor.abreSabado ? hor.sabado : null, domingo: hor.abreDomingo ? hor.domingo : null },
      capacidade_dia: Math.max(1, Math.min(1000, Number(f.capacidade_dia) || 20)), faz_retirada: f.faz_retirada, faz_postagem: f.faz_postagem,
      email: perfil?.email ?? null,
    };
    const { error } = cad
      ? await supabase.from('pontos_retirada').update(dados).eq('id', cad.id)
      : await supabase.from('pontos_retirada').insert({ ...dados, usuario_id: perfil!.id, termos_versao: TERMOS_PONTO_VERSAO });
    setSalvando(false);
    if (error) return setErro(error.message.includes('cnpj_key') ? 'Já existe um balcão cadastrado com esse CNPJ.' : error.message.includes('CNPJ') || error.message.includes('São Paulo') ? error.message : 'Não foi possível salvar. Confira os dados e tente de novo.');
    await salvo();
  };

  const faixa = (k: 'semana' | 'sabado' | 'domingo', rotulo: string) => (
    <div className="flex items-center gap-2">
      <span className="w-24 text-sm">{rotulo}</span>
      <input type="time" className="input !w-28" aria-label={`${rotulo}: abre`} value={hor[k][0]} onChange={e => setHor({ ...hor, [k]: [e.target.value, hor[k][1]] })} />
      <span className="text-sm text-ink-soft">às</span>
      <input type="time" className="input !w-28" aria-label={`${rotulo}: fecha`} value={hor[k][1]} onChange={e => setHor({ ...hor, [k]: [hor[k][0], e.target.value] })} />
    </div>
  );

  return (
    <>
      <div className="flex items-center gap-3"><Store size={28} className="text-route" aria-hidden /><h1 className="text-2xl font-semibold">{cad ? 'Dados do balcão' : 'Cadastre seu balcão de retirada'}</h1></div>
      <p className="mt-2 text-ink-soft">Seu comércio recebe pacotes da Orkestria e os moradores do bairro retiram com você. A equipe confere o cadastro e fala com você pelo WhatsApp.</p>
      {cad?.situacao === 'em_ajuste' && cad.motivo && (
        <div className="mt-4 rounded-xl border-2 border-orange-300 bg-orange-50 p-4">
          <p className="font-semibold text-orange-900">O que precisa ser ajustado</p>
          <p className="mt-1 text-orange-900">{cad.motivo}</p>
        </div>
      )}

      <form onSubmit={salvar} className="mt-6 grid gap-5">
        <section className="card grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">O comércio</h2>
          <label className="field sm:col-span-2">Nome do balcão (como aparece no mapa)<input required value={f.nome} onChange={set('nome')} placeholder="Ex.: Papelaria Vila Mariana" /></label>
          <label className="field">CNPJ<input required inputMode="numeric" value={f.cnpj} onChange={set('cnpj')} /></label>
          <label className="field">Razão social<input value={f.razao_social} onChange={set('razao_social')} /></label>
          <label className="field">Tipo de comércio
            <select required value={f.tipo} onChange={set('tipo')}><option value="">Escolha</option>{Object.entries(TIPOS_PONTO).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          </label>
          <label className="field">Responsável<input required value={f.responsavel} onChange={set('responsavel')} /></label>
          <label className="field sm:col-span-2">WhatsApp do balcão, com DDD<input required inputMode="tel" value={f.telefone} onChange={set('telefone')} /></label>
        </section>

        <section className="card grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">Endereço</h2>
          <label className="field">CEP<input required inputMode="numeric" value={f.cep} onChange={e => aoMudarCep(e.target.value)} /></label>
          <label className="field">Número<input required value={f.numero} onChange={set('numero')} /></label>
          <label className="field sm:col-span-2">Rua<input required value={f.logradouro} onChange={set('logradouro')} /></label>
          <label className="field">Complemento<input value={f.complemento} onChange={set('complemento')} /></label>
          <label className="field">Bairro<input value={f.bairro} onChange={set('bairro')} /></label>
        </section>

        <section className="card grid gap-3 p-5">
          <h2 className="font-semibold">Horário de atendimento</h2>
          {faixa('semana', 'Seg a sex')}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-route" checked={hor.abreSabado} onChange={e => setHor({ ...hor, abreSabado: e.target.checked })} /> Abre aos sábados</label>
          {hor.abreSabado && faixa('sabado', 'Sábado')}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-route" checked={hor.abreDomingo} onChange={e => setHor({ ...hor, abreDomingo: e.target.checked })} /> Abre aos domingos</label>
          {hor.abreDomingo && faixa('domingo', 'Domingo')}
        </section>

        <section className="card grid gap-4 p-5 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">O que o balcão faz</h2>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-route" checked={f.faz_retirada} onChange={set('faz_retirada')} /><span><strong>Retirada</strong><span className="block text-ink-soft">Guarda pacotes até o destinatário buscar</span></span></label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-route" checked={f.faz_postagem} onChange={set('faz_postagem')} /><span><strong>Postagem</strong><span className="block text-ink-soft">Recebe pacotes de lojas para envio</span></span></label>
          <label className="field">Quantos pacotes por dia consegue guardar<input type="number" min={1} max={1000} value={f.capacidade_dia} onChange={set('capacidade_dia')} /></label>
        </section>

        {!cad && (
          <section className="card p-5">
            <div className="space-y-2 rounded-lg bg-paper p-4 text-sm text-ink-soft">
              <p><strong className="text-ink">Parceria.</strong> O balcão é um parceiro independente, sem exclusividade. Pode continuar atendendo outras empresas.</p>
              <p><strong className="text-ink">Mapa público.</strong> Depois de aprovado, o nome, o endereço e o horário do balcão aparecem no mapa de pontos de retirada do site da Orkestria.</p>
              <p><strong className="text-ink">Guarda dos pacotes.</strong> O balcão guarda os pacotes com cuidado e só entrega ao destinatário com o código de retirada.</p>
              <p><strong className="text-ink">Remuneração.</strong> O valor por pacote e as regras de prazo são combinados no contrato de parceria, enviado antes do primeiro pacote.</p>
              <p>Esta é a versão inicial dos termos.</p>
            </div>
            <label className="mt-4 flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-0.5 h-5 w-5 accent-route" checked={aceito} onChange={e => setAceito(e.target.checked)} />
              Li e aceito os termos de parceria e autorizo a Orkestria a mostrar meu balcão no mapa público depois da aprovação.
            </label>
          </section>
        )}

        {erro && <Aviso tom="erro">{erro}</Aviso>}
        <div className="flex flex-wrap gap-3">
          <button className="btn-signal flex-1 py-3" disabled={salvando}>{salvando ? 'Enviando…' : cad ? 'Salvar e reenviar para análise' : 'Enviar cadastro'}</button>
          {cancelar && <button type="button" className="btn-ghost" onClick={cancelar}>Cancelar</button>}
        </div>
      </form>
    </>
  );
}
