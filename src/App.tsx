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
  User
} from 'lucide-react';
import { motion } from 'motion/react';

const ToolCard = ({ icon: Icon, title, description, badge, color, delay }: { icon: any, title: string, description: string, badge: string, color: string, delay: number }) => (
  <motion.div 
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
      {/* Icon inspired by the uploaded image */}
      <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-[0_0_12px_rgba(123,92,255,0.3)]">
        <defs>
          <linearGradient id="gradPurpleInput" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7B5CFF" />
            <stop offset="100%" stopColor="#2D9CFF" />
          </linearGradient>
        </defs>
        {/* Top Arc */}
        <path 
          d="M 50 15 A 35 35 0 0 0 15 50" 
          fill="none" 
          stroke="url(#gradPurpleInput)" 
          strokeWidth="8" 
          strokeLinecap="round"
          className="group-hover:rotate-[-5deg] transition-transform origin-center duration-500"
        />
        {/* Bottom Arc */}
        <path 
          d="M 85 50 A 35 35 0 0 1 50 85" 
          fill="none" 
          stroke="#2D9CFF" 
          strokeWidth="8" 
          strokeLinecap="round"
          className="group-hover:rotate-[5deg] transition-transform origin-center duration-500"
        />
        {/* Dots */}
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

  return (
    <div className="min-h-screen bg-brand-bg text-white font-sans selection:bg-brand-purple/30 selection:text-white overflow-x-hidden flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 md:px-10 h-24 border-b border-white/5 bg-brand-bg/80 backdrop-blur-xl sticky top-0 z-50">
        <Logo />

        <nav className="hidden lg:flex gap-10 text-sm font-semibold tracking-wide text-gray-400">
          <a href="#" className="text-white border-b-2 border-brand-purple pb-1 transition-all">Dashboard</a>
          <a href="#" className="hover:text-white transition-all">Ferramentas</a>
          <a href="#" className="hover:text-white transition-all">Relatórios</a>
          <a href="#" className="hover:text-white transition-all">Inteligência Neural</a>
        </nav>

        <div className="flex items-center gap-6">
          <div className="hidden sm:block text-right">
            <p className="text-[10px] text-gray-500 font-mono uppercase tracking-widest">SYS_STATUS: ONLINE</p>
            <p className="text-sm text-brand-cyan font-semibold">v2.0.4-stable</p>
          </div>
          <div className="w-10 h-10 rounded-full bg-gray-800 border border-white/10 flex items-center justify-center cursor-pointer hover:bg-gray-700 transition-colors">
            <User className="w-5 h-5 text-gray-400" />
          </div>
          <button className="md:hidden" onClick={() => setIsMenuOpen(!isMenuOpen)}>
            {isMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col p-6 md:p-10 gap-12">
        {/* Banner Informative (SISTEMA INTEGRADO) */}
        <section className="max-w-4xl">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="inline-flex items-center px-3 py-1 rounded-full bg-brand-purple/10 border border-brand-purple/30 text-brand-purple text-xs font-bold uppercase tracking-widest mb-6">
              SISTEMA INTELIGENTE INTEGRADO
            </div>
            
            <h1 className="text-5xl md:text-7xl font-extrabold tracking-tighter leading-none mb-6">
              Orquestre. <span className="text-gradient">Gerencie.</span> <br />
              <span className="text-white">Evolua.</span>
            </h1>
            
            <p className="text-gray-400 text-lg md:text-xl max-w-2xl leading-relaxed mb-8">
              Centralize sua gestão de projetos, monitoramento de frota e inteligência operacional em um único hub futurista alimentado por IA.
            </p>
            
            <motion.button 
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="px-8 py-4 bg-brand-purple hover:bg-[#6a4eed] text-white rounded-xl font-bold text-sm transition-all flex items-center gap-2 shadow-[0_10px_30px_rgba(123,92,255,0.3)] group"
            >
              ACESSAR PLATAFORMA
              <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </motion.button>
          </motion.div>
        </section>

        {/* Cards Grid - 5 Columns on Desktop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <ToolCard 
            icon={LayoutDashboard}
            title="Gestão de Projetos"
            description="Planejamento, acompanhamento e controle rigoroso de entregas."
            badge="14 ATIVOS"
            color="#7B5CFF"
            delay={0.1}
          />
          <ToolCard 
            icon={Truck}
            title="Gestão de Frota"
            description="Monitoramento de veículos, rotas e performance em tempo real."
            badge="82 VEÍCULOS"
            color="#2D9CFF"
            delay={0.2}
          />
          <ToolCard 
            icon={BarChart3}
            title="Indicadores"
            description="Métricas e performance operacional em dashboards vivos."
            badge="+12.4% HOJE"
            color="#00D1B2"
            delay={0.3}
          />
          <ToolCard 
            icon={Sparkles}
            title="IA Assistente"
            description="Sugestões inteligentes para tomada de decisão otimizada."
            badge="READY"
            color="#7B5CFF"
            delay={0.4}
          />
          <ToolCard 
            icon={FileText}
            title="Relatórios"
            description="Geração automatizada de relatórios estratégicos e táticos."
            badge="AUTO-SYNC"
            color="#9CA3AF"
            delay={0.5}
          />
        </div>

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
    </div>
  );
}
