import React, { useEffect, useState } from 'react';
import { Users, Building2, Truck, Package, Tags } from 'lucide-react';
import TorrePedidos from './torre/TorrePedidos';
import TorrePrecos from './torre/TorrePrecos';
import Shell, { Aviso } from '../components/Shell';
import { useAuth } from '../lib/auth';
import { supabase, Perfil, Papel, soDigitos } from '../lib/supabase';

type Empresa = { id: string; razao_social: string; cnpj: string; coleta_cep: string; plano: string; ativo: boolean };
type Motorista = { id: string; nome: string; cpf: string; telefone: string; veiculo_tipo: string; veiculo_placa: string | null; situacao: string; criado_em: string };

const PAPEIS: [Papel, string][] = [['cliente', 'Cliente'], ['motorista', 'Motorista'], ['operacao', 'Operação'], ['admin', 'Admin']];
const fmtCnpj = (c: string) => c.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');

export default function Torre() {
  const [aba, setAba] = useState<'pedidos' | 'usuarios' | 'empresas' | 'motoristas' | 'precos'>('pedidos');
  const abas = [['pedidos', 'Pedidos', Package], ['usuarios', 'Usuários', Users], ['empresas', 'Empresas', Building2], ['motoristas', 'Motoristas', Truck], ['precos', 'Preços', Tags]] as const;
  return (
    <Shell>
      <h1 className="text-3xl font-semibold">Torre de controle</h1>
      <div role="tablist" aria-label="Seções" className="mt-6 flex gap-1 overflow-x-auto border-b border-line">
        {abas.map(([k, t, Icon]) => (
          <button key={k} role="tab" aria-selected={aba === k} onClick={() => setAba(k)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold ${aba === k ? 'border-route text-ink' : 'border-transparent text-ink-soft hover:text-ink'}`}>
            <Icon size={16} aria-hidden />{t}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {aba === 'pedidos' && <TorrePedidos />}
        {aba === 'precos' && <TorrePrecos />}
        {aba === 'usuarios' && <Usuarios />}
        {aba === 'empresas' && <Empresas />}
        {aba === 'motoristas' && <Motoristas />}
      </div>
    </Shell>
  );
}

function Usuarios() {
  const { perfil: eu } = useAuth();
  const [lista, setLista] = useState<Perfil[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [msg, setMsg] = useState('');
  const carregar = () => {
    supabase.from('perfis').select('id, nome, email, papel, cliente_id').order('criado_em', { ascending: false }).then(({ data }) => setLista((data as Perfil[]) ?? []));
    supabase.from('clientes').select('id, razao_social, cnpj, coleta_cep, plano, ativo').order('razao_social').then(({ data }) => setEmpresas((data as Empresa[]) ?? []));
  };
  useEffect(carregar, []);

  const alterar = async (id: string, campos: Partial<Perfil>) => {
    const { error } = await supabase.from('perfis').update(campos).eq('id', id);
    setMsg(error ? 'Não foi possível salvar a alteração.' : 'Alteração salva.');
    carregar();
  };

  return (
    <div className="card overflow-x-auto">
      {msg && <div className="p-4 pb-0"><Aviso tom={msg.startsWith('Não') ? 'erro' : 'ok'}>{msg}</Aviso></div>}
      <table className="tbl">
        <thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Empresa</th></tr></thead>
        <tbody>
          {lista.map(p => (
            <tr key={p.id}>
              <td className="font-semibold">{p.nome}</td>
              <td className="text-ink-soft">{p.email}</td>
              <td>
                <select aria-label={`Papel de ${p.email}`} className="input py-1.5 text-sm" value={p.papel} disabled={p.id === eu?.id}
                  onChange={e => alterar(p.id, { papel: e.target.value as Papel })}>
                  {PAPEIS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </td>
              <td>
                {p.papel === 'cliente' ? (
                  <select aria-label={`Empresa de ${p.email}`} className="input py-1.5 text-sm" value={p.cliente_id ?? ''}
                    onChange={e => alterar(p.id, { cliente_id: e.target.value || null })}>
                    <option value="">Sem empresa</option>
                    {empresas.map(c => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
                  </select>
                ) : <span className="text-ink-soft">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Empresas() {
  const [lista, setLista] = useState<Empresa[]>([]);
  const [f, setF] = useState({ razao_social: '', nome_fantasia: '', cnpj: '', coleta_cep: '', coleta_logradouro: '', coleta_numero: '', coleta_bairro: '' });
  const [msg, setMsg] = useState<{ tom: 'erro' | 'ok'; t: string } | null>(null);
  const carregar = () => supabase.from('clientes').select('id, razao_social, cnpj, coleta_cep, plano, ativo').order('criado_em', { ascending: false }).then(({ data }) => setLista((data as Empresa[]) ?? []));
  useEffect(() => { carregar(); }, []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const cnpj = soDigitos(f.cnpj), cep = soDigitos(f.coleta_cep);
    if (cnpj.length !== 14) return setMsg({ tom: 'erro', t: 'O CNPJ precisa ter 14 números.' });
    if (cep.length !== 8) return setMsg({ tom: 'erro', t: 'O CEP precisa ter 8 números.' });
    const { error } = await supabase.from('clientes').insert({ ...f, cnpj, coleta_cep: cep, nome_fantasia: f.nome_fantasia || null, coleta_bairro: f.coleta_bairro || null });
    if (error) return setMsg({ tom: 'erro', t: error.message.includes('duplicate') ? 'Já existe uma empresa com esse CNPJ.' : 'Não foi possível cadastrar a empresa.' });
    setMsg({ tom: 'ok', t: `${f.razao_social} cadastrada. Agora ligue o usuário dela na aba Usuários.` });
    setF({ razao_social: '', nome_fantasia: '', cnpj: '', coleta_cep: '', coleta_logradouro: '', coleta_numero: '', coleta_bairro: '' });
    carregar();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
      <form onSubmit={salvar} className="card grid gap-4 p-6 sm:grid-cols-2 self-start">
        <h2 className="sm:col-span-2 text-lg font-semibold">Nova empresa</h2>
        <label className="field sm:col-span-2">Razão social<input required value={f.razao_social} onChange={set('razao_social')} /></label>
        <label className="field">Nome fantasia<input value={f.nome_fantasia} onChange={set('nome_fantasia')} /></label>
        <label className="field">CNPJ<input required inputMode="numeric" value={f.cnpj} onChange={set('cnpj')} /></label>
        <label className="field">CEP de coleta<input required inputMode="numeric" value={f.coleta_cep} onChange={set('coleta_cep')} /></label>
        <label className="field">Bairro<input value={f.coleta_bairro} onChange={set('coleta_bairro')} /></label>
        <label className="field">Rua<input required value={f.coleta_logradouro} onChange={set('coleta_logradouro')} /></label>
        <label className="field">Número<input required value={f.coleta_numero} onChange={set('coleta_numero')} /></label>
        {msg && <div className="sm:col-span-2"><Aviso tom={msg.tom}>{msg.t}</Aviso></div>}
        <button className="btn-signal sm:col-span-2">Cadastrar empresa</button>
      </form>
      <div className="card overflow-x-auto self-start">
        {lista.length === 0 ? <p className="p-6 text-ink-soft">Nenhuma empresa cadastrada ainda.</p> : (
          <table className="tbl">
            <thead><tr><th>Empresa</th><th>CNPJ</th><th>CEP coleta</th><th>Plano</th></tr></thead>
            <tbody>{lista.map(c => <tr key={c.id}><td className="font-semibold">{c.razao_social}</td><td>{fmtCnpj(c.cnpj)}</td><td>{c.coleta_cep.replace(/(\d{5})(\d{3})/, '$1-$2')}</td><td>{c.plano === 'volume' ? 'Volume' : 'Sob demanda'}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function Motoristas() {
  const [lista, setLista] = useState<Motorista[]>([]);
  const carregar = () => supabase.from('motoristas').select('id, nome, cpf, telefone, veiculo_tipo, veiculo_placa, situacao, criado_em').order('criado_em', { ascending: false }).then(({ data }) => setLista((data as Motorista[]) ?? []));
  useEffect(() => { carregar(); }, []);
  const mudar = async (id: string, situacao: string) => {
    await supabase.from('motoristas').update({ situacao, aprovado_em: situacao === 'aprovado' ? new Date().toISOString() : null }).eq('id', id);
    carregar();
  };
  const cor: Record<string, string> = { pendente: 'bg-amber-100 text-amber-900', aprovado: 'bg-emerald-100 text-emerald-900', bloqueado: 'bg-red-100 text-red-900' };

  return (
    <div className="card overflow-x-auto">
      {lista.length === 0 ? <p className="p-6 text-ink-soft">Nenhum motorista cadastrado ainda. Eles se cadastram pelo app, escolhendo "Sou motorista parceiro".</p> : (
        <table className="tbl">
          <thead><tr><th>Nome</th><th>Telefone</th><th>Veículo</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {lista.map(m => (
              <tr key={m.id}>
                <td className="font-semibold">{m.nome}</td>
                <td>{m.telefone}</td>
                <td>{m.veiculo_tipo}{m.veiculo_placa ? ` · ${m.veiculo_placa}` : ''}</td>
                <td><span className={`chip ${cor[m.situacao]}`}>{m.situacao}</span></td>
                <td className="text-right whitespace-nowrap">
                  {m.situacao !== 'aprovado' && <button className="btn-line py-1.5" onClick={() => mudar(m.id, 'aprovado')}>Aprovar</button>}
                  {m.situacao !== 'bloqueado' && <button className="btn-ghost py-1.5" onClick={() => mudar(m.id, 'bloqueado')}>Bloquear</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
