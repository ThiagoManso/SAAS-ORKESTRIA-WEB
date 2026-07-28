import React, { useState } from 'react';
import { X, Briefcase, ShieldCheck, Mail, Lock, User, CheckCircle2, ArrowRight, AlertCircle, Clock } from 'lucide-react';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

interface DemoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SECTORS = [
  'Logística e Distribuição',
  'Frota Própria e Serviços',
  'Supermercados e Varejo',
  'Transporte Rodoviário de Cargas',
  'Outros'
];

export default function DemoModal({ isOpen, onClose }: DemoModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [companyCnpj, setCompanyCnpj] = useState('');
  const [sector, setSector] = useState(SECTORS[0]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  if (!isOpen) return null;

  const handleCnpjChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.replace(/\D/g, '').slice(0, 14);
    if (value.length > 2) value = value.replace(/^(\d{2})(\d)/, '$1.$2');
    if (value.length > 5) value = value.replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3');
    if (value.length > 8) value = value.replace(/\.(\d{3})(\d)/, '.$1/$2');
    if (value.length > 12) value = value.replace(/(\d{4})(\d)/, '$1-$2');
    setCompanyCnpj(value);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name || !email || !password || !companyName || !companyCnpj) {
      setError('Por favor, preencha todos os campos obrigatórios.');
      return;
    }

    setLoading(true);
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const newUser = userCredential.user;
      const cleanCnpj = companyCnpj.replace(/\D/g, '');

      await setDoc(doc(db, 'system_users', newUser.uid), {
        name,
        email,
        sector,
        role: 'internal_user',
        status: 'pending_approval',
        permissions: ['dashboard', 'routes', 'drivers', 'vehicles', 'map', 'requests'],
        companyName,
        companyCnpj,
        companyId: cleanCnpj,
        isDemo: true,
        tutorialSeen: false,
        createdAt: Date.now()
      });

      setSuccess(true);
    } catch (err: any) {
      console.error('Erro no cadastro Demo:', err);
      if (err.code === 'auth/email-already-in-use') {
        setError('Esse e-mail já está em uso em nosso sistema.');
      } else if (err.code === 'auth/weak-password') {
        setError('A senha deve ter pelo menos 6 caracteres.');
      } else {
        setError('Ocorreu um erro no servidor. Tente novamente mais tarde.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-white/10 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl relative text-white animate-in fade-in zoom-in-95 duration-200">
        <button
          onClick={onClose}
          className="absolute top-6 right-6 text-gray-400 hover:text-white transition-colors"
        >
          <X size={22} />
        </button>

        {success ? (
          <div className="p-8 text-center space-y-6">
            <div className="w-16 h-16 bg-brand-cyan/20 rounded-full flex items-center justify-center mx-auto text-brand-cyan border border-brand-cyan/30">
              <CheckCircle2 size={36} />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-cyan">
                Solicitação Recebida
              </span>
              <h3 className="text-2xl font-bold mt-1">Ambiente 7 Dias em Preparação!</h3>
            </div>
            <p className="text-gray-300 text-sm leading-relaxed max-w-sm mx-auto">
              Parabéns, <strong>{name}</strong>! Recebemos o pedido de teste grátis da <strong>{companyName}</strong>. Nossa equipe está validando seu CNPJ para garantir isolamento de dados e aprovação em instantes.
            </p>
            <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-xs text-gray-400 space-y-1">
              <div className="flex items-center justify-center gap-1.5 text-brand-cyan font-bold">
                <Clock size={16} />
                <span>Liberação com 7 Dias Gratuitos</span>
              </div>
              <p>Assim que liberado, basta fazer login com o e-mail cadastrado em nosso portal.</p>
            </div>
            <button
              onClick={onClose}
              className="w-full py-3.5 bg-gradient-to-r from-brand-cyan to-blue-600 rounded-xl font-bold hover:opacity-90 transition-opacity"
            >
              Concluir & Voltar
            </button>
          </div>
        ) : (
          <div className="p-8">
            <div className="mb-6">
              <span className="text-xs font-bold uppercase tracking-wider text-brand-cyan">
                Versão Demonstrativa Completa
              </span>
              <h3 className="text-2xl font-bold mt-1">Ativar Teste Grátis de 7 Dias</h3>
              <p className="text-sm text-gray-400 mt-1">
                Acesso exclusivo para sua empresa por CNPJ. Sem cartão de crédito.
              </p>
            </div>

            {error && (
              <div className="mb-6 p-4 bg-red-500/20 border border-red-500/40 rounded-xl text-red-200 text-xs flex items-center gap-2">
                <AlertCircle size={16} className="flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1 flex items-center gap-1.5">
                  <Briefcase size={14} className="text-brand-cyan" /> Nome da Empresa (Razão Social)
                </label>
                <input
                  type="text"
                  value={companyName}
                  onChange={e => setCompanyName(e.target.value)}
                  placeholder="Ex: Minha Frota Logística Ltda"
                  required
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:border-brand-cyan focus:ring-1 focus:ring-brand-cyan outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1 flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-brand-cyan" /> CNPJ
                  </label>
                  <input
                    type="text"
                    value={companyCnpj}
                    onChange={handleCnpjChange}
                    placeholder="00.000.000/0001-00"
                    required
                    maxLength={18}
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:border-brand-cyan focus:ring-1 focus:ring-brand-cyan outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1">
                    Setor de Atuação
                  </label>
                  <select
                    value={sector}
                    onChange={e => setSector(e.target.value)}
                    className="w-full px-4 py-3 bg-slate-800 border border-white/10 rounded-xl text-white focus:border-brand-cyan focus:ring-1 focus:ring-brand-cyan outline-none transition-all"
                  >
                    {SECTORS.map(sec => (
                      <option key={sec} value={sec} className="bg-slate-900 text-white">
                        {sec}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-300 mb-1 flex items-center gap-1.5">
                  <User size={14} className="text-brand-cyan" /> Seu Nome Completo
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="João da Silva"
                  required
                  className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:border-brand-cyan focus:ring-1 focus:ring-brand-cyan outline-none transition-all"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1 flex items-center gap-1.5">
                    <Mail size={14} className="text-brand-cyan" /> E-mail Corporativo
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="voce@empresa.com.br"
                    required
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:border-brand-cyan focus:ring-1 focus:ring-brand-cyan outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-300 mb-1 flex items-center gap-1.5">
                    <Lock size={14} className="text-brand-cyan" /> Senha de Acesso
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    required
                    minLength={6}
                    className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:border-brand-cyan focus:ring-1 focus:ring-brand-cyan outline-none transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-6 py-4 bg-gradient-to-r from-brand-cyan to-blue-600 rounded-xl font-bold hover:opacity-90 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {loading ? (
                  <span>Cadastrando Empresa...</span>
                ) : (
                  <>
                    <span>Ativar 7 Dias Grátis Agora</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
