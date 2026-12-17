import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Building2, Truck, Store } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth, destinoDoPapel } from '../lib/auth';
import { Logo, Aviso } from '../components/Shell';

export default function Entrar() {
  const { sessao, perfil, carregando } = useAuth();
  const qs = new URLSearchParams(window.location.search);
  const convite = qs.has('motorista') ? 'motorista' : qs.has('ponto') ? 'ponto' : qs.has('empresa') ? 'cliente' : null;
  const [modo, setModo] = useState<'entrar' | 'criar'>(convite ? 'criar' : 'entrar');
  const [tipo, setTipo] = useState<'cliente' | 'motorista' | 'ponto'>(convite ?? 'cliente');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [msg, setMsg] = useState<{ tom: 'erro' | 'ok'; t: string } | null>(null);

  if (!carregando && sessao && perfil) return <Navigate to={destinoDoPapel(perfil.papel)} replace />;

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setEnviando(true);
    if (modo === 'entrar') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
      if (error) setMsg({ tom: 'erro', t: error.message.includes('Invalid') ? 'E-mail ou senha incorretos.' : error.message.includes('not confirmed') ? 'Confirme seu e-mail pelo link que enviamos antes de entrar.' : error.message });
    } else {
      const { data, error } = await supabase.auth.signUp({
        email, password: senha,
        options: { data: { nome, papel: tipo }, emailRedirectTo: window.location.origin },
      });
      if (error) setMsg({ tom: 'erro', t: error.message.includes('already') ? 'Já existe uma conta com esse e-mail. Use "Entrar".' : error.message.includes('Password') ? 'A senha precisa ter pelo menos 6 caracteres.' : error.message });
      else if (!data.session) setMsg({ tom: 'ok', t: `Conta criada. Enviamos um link de confirmação para ${email}. Abra o e-mail e depois entre aqui.` });
    }
    setEnviando(false);
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-ink p-12 text-white">
        <Logo light />
        <div>
          <h1 className="text-4xl font-bold !text-white max-w-[16ch] leading-tight">Sua operação de última milha num só lugar.</h1>
          <p className="mt-4 max-w-[44ch] text-[#B7C2D3]">Clientes acompanham pedidos, motoristas recebem a rota do dia e a equipe Orkestria comanda tudo pela torre de controle.</p>
        </div>
        <a href="https://www.orkestriaos.com.br" className="text-sm text-[#8796AC] hover:text-white">← Voltar para orkestriaos.com.br</a>
      </div>

      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="lg:hidden mb-8 flex items-center justify-between"><a href="https://www.orkestriaos.com.br" aria-label="Ir para o site"><Logo /></a><a href="https://www.orkestriaos.com.br" className="text-sm text-ink-soft hover:text-ink">Voltar ao site</a></div>
          <h2 className="text-3xl font-semibold">{modo === 'entrar' ? 'Entrar' : 'Criar conta'}</h2>
          <p className="mt-2 text-ink-soft">
            {modo === 'entrar' ? 'Use o e-mail e a senha da sua conta Orkestria.' : 'Escolha como você vai usar a Orkestria.'}
          </p>

          <form onSubmit={enviar} className="mt-8 flex flex-col gap-4">
            {modo === 'criar' && (
              <>
                <div role="radiogroup" aria-label="Tipo de conta" className="grid grid-cols-3 gap-2">
                  {([['cliente', 'Sou empresa que envia', Building2], ['motorista', 'Sou motorista parceiro', Truck], ['ponto', 'Quero ser balcão de retirada', Store]] as const).map(([v, t, Icon]) => (
                    <button type="button" role="radio" aria-checked={tipo === v} key={v} onClick={() => setTipo(v)}
                      className={`card flex flex-col items-start gap-2 p-3 text-left text-[13px] leading-snug font-semibold transition-colors ${tipo === v ? '!border-route ring-2 ring-route/30' : 'hover:border-ink/30'}`}>
                      <Icon size={20} className="text-route" aria-hidden />{t}
                    </button>
                  ))}
                </div>
                <label className="field">{tipo === 'ponto' ? 'Nome do responsável' : 'Seu nome'}<input required autoComplete="name" value={nome} onChange={e => setNome(e.target.value)} /></label>
              </>
            )}
            <label className="field">E-mail<input required type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} /></label>
            <label className="field">Senha<input required type="password" minLength={6} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} value={senha} onChange={e => setSenha(e.target.value)} /></label>
            {msg && <Aviso tom={msg.tom}>{msg.t}</Aviso>}
            <button className="btn-signal py-3 text-base" disabled={enviando}>{enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}</button>
          </form>

          <p className="mt-6 text-sm text-ink-soft">
            {modo === 'entrar' ? 'Ainda não tem conta? ' : 'Já tem conta? '}
            <button className="font-semibold text-route hover:underline" onClick={() => { setModo(modo === 'entrar' ? 'criar' : 'entrar'); setMsg(null); }}>
              {modo === 'entrar' ? 'Criar conta' : 'Entrar'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
