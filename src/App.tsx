/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  LayoutDashboard, 
  Truck, 
  BarChart3, 
  Sparkles, 
  FileText, 
  ChevronRight,
  Menu,
  X,
  User,
  ShieldCheck,
  Calculator,
  ArrowRight
} from 'lucide-react';
import { motion } from 'motion/react';
import DemoModal from './components/DemoModal';
import RoiCalculator from './components/RoiCalculator';

const ToolCard = ({ icon: Icon, title, description, badge, color, delay, onClick }: { icon: any, title: string, description: string, badge: string, color: string, delay: number, onClick?: () => void }) => (
  <motion.div 
    onClick={onClick}
    initial={{ opacity: 0, y: 20 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ delay, duration: 0.5 }}
    whileHover={{ y: -5 }}
    className={`bg-white/5 border border-white/10 rounded-2xl p-6 transition-all flex flex-col group relative overflow-hidden h-full cursor-pointer hover:border-[${color}]/50`}
    style={{ borderColor: `rgba(255, 255, 255, 0.1)` }}
  >
    <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 transition-colors`} 
         style={{ backgroundColor: `${color}20`, color: color }}>
      <Icon className="w-6 h-6" />
    </div>
    
    <h3 className="text-lg font-bold mb-2 text-white group-hover:text-white transition-colors">{title}</h3>
    <p className="text-sm text-gray-400 leading-tight mb-auto group-hover:text-gray-300 transition-colors">{description}</p>
    
    <div className="mt-4 text-xs font-mono font-bold tracking-wider" style={{ color: color }}>
      {badge}
    </div>

    {title === "IA Assistente" && (
      <div className="absolute top-4 right-4">
        <span className="flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-purple opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-purple"></span>
        </span>
      </div>
    )}
  </motion.div>
);

const Logo = () => (
  <div className="flex items-center gap-4 group cursor-pointer">
    <div className="relative w-12 h-12 flex items-center justify-center">
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_0_12px_rgba(123,92,255,0.3)]">
        <defs>
          <linearGradient id="gradPurpleInput" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7B5CFF" />
            <stop offset="100%" stopColor="#2D9CFF" />
          </linearGradient>
        </defs>
        <path 
          d="M 50 15 A 35 35 0 0 0 15 50" 
          fill="none" 
          stroke="url(#gradPurpleInput)" 
          strokeWidth="8" 
          strokeLinecap="round"
          className="group-hover:rotate-[-5deg] transition-transform origin-center duration-500"
        />
        <path 
          d="M 85 50 A 35 35 0 0 1 50 85" 
          fill="none" 
          stroke="#2D9CFF" 
          strokeWidth="8" 
          strokeLinecap="round"
          className="group-hover:rotate-[5deg] transition-transform origin-center duration-500"
        />
        <circle cx="85" cy="38" r="5.5" fill="#2D9CFF" className="group-hover:scale-125 transition-transform duration-300" />
        <circle cx="15" cy="62" r="5.5" fill="#7B5CFF" className="group-hover:scale-125 transition-transform duration-300" />
      </svg>
    </div>
    <div className="flex flex-col justify-center -space-y-1">
      <div className="flex items-baseline">
        <span className="text-3xl font-light tracking-tight text-white/90 font-display">Orkestria</span>
        <span className="text-3xl font-black tracking-tight text-brand-blue font-display ml-1.5">OS</span>
      </div>
      <div className="text-[8px] md:text-[9px] font-bold tracking-[0.2em] text-gray-500 uppercase">
        Orquestre. Gerencie. Evolua.
      </div>
    </div>
  </div>
);

export default function App() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isDemoOpen, setIsDemoOpen] = useState(false);

  return (
    <div className="min-h-screen bg-brand-bg text-white font-sans selection:bg-brand-purple/30 selection:text-white overflow-x-hidden flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 md:px-10 h-24 border-b border-white/5 bg-brand-bg/80 backdrop-blur-xl sticky top-0 z-50">
        <Logo />

        <nav className="hidden lg:flex gap-10 text-sm font-semibold tracking-wide text-gray-400">
          <a href="#" className="text-white border-b-2 border-brand-purple pb-1 transition-all">Torre de Controle</a>
          <a href="#calculadora" className="hover:text-white transition-all">Calculadora ROI</a>
          <a href="#modulos" className="hover:text-white transition-all">Módulos & IA</a>
          <a href="#vantagens" className="hover:text-white transition-all">Segurança CNPJ</a>
        </nav>

        <div className="flex items-center gap-4">
          <div className="hidden xl:block text-right">
            <p className="text-[10px] text-gray-500 font-mono uppercase tracking-widest">SaaS MULTI-TENANT</p>
            <p className="text-sm text-emerald-400 font-semibold">100% Online</p>
          </div>

          <a
            href="http://localhost:5173"
            target="_blank"
            rel="noreferrer"
            className="hidden sm:inline-flex px-4 py-2 rounded-xl border border-white/10 hover:border-white/30 text-xs font-bold transition-all text-gray-300 hover:text-white"
          >
            Login Clientes
          </a>

          <button
            onClick={() => setIsDemoOpen(true)}
            className="px-5 py-2.5 bg-gradient-to-r from-brand-cyan to-blue-600 rounded-xl text-xs font-bold text-white hover:opacity-90 transition-all shadow-md shadow-cyan-500/20"
          >
            Testar Demo 7 Dias
          </button>

          <button className="md:hidden" onClick={() => setIsMenuOpen(!isMenuOpen)}>
            {isMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col gap-16">
        <section className="p-6 md:p-10 max-w-5xl mx-auto w-full pt-12">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-purple/10 border border-brand-purple/30 text-brand-purple text-xs font-bold uppercase tracking-widest mb-6">
              <ShieldCheck size={14} />
              <span>SISTEMA INTELIGENTE DE GESTÃO DE FROTA</span>
            </div>
            
            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tighter leading-none mb-6">
              Orquestre sua frota. <span className="text-gradient">Reduza custos.</span> <br />
              <span className="text-white">Evolua com IA.</span>
            </h1>
            
            <p className="text-gray-400 text-lg md:text-xl max-w-2xl leading-relaxed mb-8">
              O Orkestria OS é a plataforma SaaS all-in-one para transportadoras e frotas. Roteirização inteligente, controle de motoristas, acareação ao vivo e inspeção veicular com Inteligência Artificial.
            </p>
            
            <div className="flex flex-wrap items-center gap-4">
              <motion.button 
                onClick={() => setIsDemoOpen(true)}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="px-8 py-4 bg-gradient-to-r from-brand-cyan to-blue-600 hover:opacity-95 text-white rounded-xl font-bold text-sm transition-all flex items-center gap-2 shadow-[0_10px_30px_rgba(45,156,255,0.3)] group"
              >
                <span>TESTAR DEMO 7 DIAS GRÁTIS</span>
                <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </motion.button>

              <a 
                href="#calculadora"
                className="px-7 py-4 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-xl font-bold text-sm transition-all flex items-center gap-2"
              >
                <Calculator size={16} className="text-brand-cyan" />
                <span>Simular Economia</span>
              </a>
            </div>
          </motion.div>
        </section>

        {/* Cards Grid - 5 Columns on Desktop */}
        <section id="modulos" className="px-6 md:px-10 max-w-7xl mx-auto w-full">
          <div className="mb-8">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-cyan">
              Módulos Integrados
            </span>
            <h2 className="text-2xl sm:text-3xl font-bold mt-1">
              Tudo o que sua operação precisa em uma única tela
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <ToolCard 
              icon={LayoutDashboard}
              title="Torre de Controle"
              description="Visão tempo real da frota, entregas diárias e alertas de gargalo."
              badge="EM TEMPO REAL"
              color="#7B5CFF"
              delay={0.1}
              onClick={() => setIsDemoOpen(true)}
            />
            <ToolCard 
              icon={Truck}
              title="Gestão de Veículos"
              description="Checklist visual com Inteligência Artificial, manutenções e documentação."
              badge="INSPEÇÃO POR IA"
              color="#2D9CFF"
              delay={0.2}
              onClick={() => setIsDemoOpen(true)}
            />
            <ToolCard 
              icon={BarChart3}
              title="Rotas & Otimização"
              description="Roteirização algorítmica reduzindo em média 21% do consumo de combustível."
              badge="IA ROUTING"
              color="#00D1B2"
              delay={0.3}
              onClick={() => setIsDemoOpen(true)}
            />
            <ToolCard 
              icon={Sparkles}
              title="IA Assistente"
              description="Diagnósticos preditivos para evitar atrasos e reentregas em campo."
              badge="READY"
              color="#7B5CFF"
              delay={0.4}
              onClick={() => setIsDemoOpen(true)}
            />
            <ToolCard 
              icon={FileText}
              title="Acareação & Custos"
              description="Banco de demandas isolado por empresa/CNPJ e controle financeiro."
              badge="MULTI-TENANT"
              color="#9CA3AF"
              delay={0.5}
              onClick={() => setIsDemoOpen(true)}
            />
          </div>
        </section>

        {/* Simulador Interativo (ROI Calculator) */}
        <RoiCalculator onOpenDemo={() => setIsDemoOpen(true)} />

        {/* Seção de Isolamento por CNPJ e Segurança */}
        <section id="vantagens" className="px-6 md:px-10 max-w-5xl mx-auto w-full py-12">
          <div className="bg-gradient-to-r from-white/5 to-white/[0.02] border border-white/10 rounded-3xl p-8 md:p-12 flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="space-y-4 max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-bold uppercase">
                <ShieldCheck size={14} />
                <span>Segurança e Privacidade</span>
              </div>
              <h3 className="text-2xl md:text-3xl font-extrabold text-white">
                Isolamento de Dados 100% por CNPJ
              </h3>
              <p className="text-gray-400 text-sm leading-relaxed">
                Cada empresa possui seu próprio ambiente segregado. Seus motoristas, rotas e custos jamais serão acessados ou visualizados por terceiros. Além disso, ao acessar pela primeira vez, sua equipe recebe um <strong>Tutorial Interativo por Módulo</strong> para começar a operar sem dúvidas.
              </p>
            </div>
            <button
              onClick={() => setIsDemoOpen(true)}
              className="px-8 py-4 bg-brand-cyan hover:bg-cyan-500 text-white font-bold rounded-2xl transition-all shadow-lg shadow-cyan-500/20 flex-shrink-0"
            >
              Solicitar 7 Dias para Meu CNPJ
            </button>
          </div>
        </section>

        {/* Background Animation Element */}
        <div className="fixed bottom-0 right-0 w-[500px] h-[500px] bg-brand-purple/5 blur-[150px] -z-10 rounded-full" />
      </main>

      {/* Footer */}
      <footer className="px-6 md:px-10 py-8 border-t border-white/5 flex flex-col md:flex-row items-center justify-between gap-6 text-[10px] md:text-xs text-gray-500 uppercase tracking-widest mt-auto">
        <div className="flex flex-wrap justify-center md:justify-start gap-6">
          <span>© 2026 Orkestria OS</span>
          <span className="text-gray-700 hidden md:inline">|</span>
          <a href="#" className="hover:text-white transition-colors">Privacidade</a>
          <a href="#" className="hover:text-white transition-colors">Termos de Uso</a>
        </div>
        <div className="flex flex-col md:flex-row items-center gap-4">
          <span className="text-brand-purple font-bold">Inteligência que move operações.</span>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <span className="text-gray-600">Data Center: São Paulo (SP-01)</span>
          </div>
        </div>
      </footer>

      {/* Modal de Demo SaaS */}
      <DemoModal isOpen={isDemoOpen} onClose={() => setIsDemoOpen(false)} />
    </div>
  );
}

