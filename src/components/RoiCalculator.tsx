import React, { useState } from 'react';
import { Calculator, TrendingUp, Clock, DollarSign, ArrowRight, Sparkles, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';

interface RoiCalculatorProps {
  onOpenDemo: () => void;
}

export default function RoiCalculator({ onOpenDemo }: RoiCalculatorProps) {
  const [vehicles, setVehicles] = useState(15);
  const [deliveriesPerDay, setDeliveriesPerDay] = useState(40);
  const [fuelCostPerVehicle, setFuelCostPerVehicle] = useState(2500);

  // IA Roteirização reduz em média 21% do gasto de combustível e 32% do tempo operacional
  const monthlyFuelTotal = vehicles * fuelCostPerVehicle;
  const fuelSavingsMonthly = Math.round(monthlyFuelTotal * 0.21);
  const annualSavings = fuelSavingsMonthly * 12;
  const hoursSavedMonthly = Math.round(vehicles * 18); // 18 horas salvas por veículo/mês

  return (
    <section className="py-24 relative overflow-hidden bg-slate-950 text-white border-y border-white/10" id="calculadora">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-brand-purple/20 via-slate-950 to-slate-950 pointer-events-none" />

      <div className="max-w-6xl mx-auto px-4 relative z-10">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-cyan/10 border border-brand-cyan/20 text-brand-cyan text-xs font-bold uppercase tracking-wider mb-4">
            <Sparkles size={14} />
            <span>Simulador Interativo de Retorno</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
            Calcule quanto sua frota perde hoje sem IA
          </h2>
          <p className="text-gray-400 mt-4 text-base leading-relaxed">
            Ajuste os controles abaixo e veja a projeção real de economia ao sequenciar rotas com o algoritmo inteligente do Orkestria OS.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Controles de Parâmetros */}
          <div className="lg:col-span-6 bg-white/5 border border-white/10 rounded-3xl p-6 sm:p-8 space-y-8 backdrop-blur-md">
            <div>
              <div className="flex justify-between items-center mb-3">
                <label className="text-sm font-semibold text-gray-300">
                  Número de Veículos ativos
                </label>
                <span className="text-lg font-extrabold text-brand-cyan font-mono">
                  {vehicles} {vehicles === 1 ? 'veículo' : 'veículos'}
                </span>
              </div>
              <input
                type="range"
                min="2"
                max="100"
                value={vehicles}
                onChange={e => setVehicles(Number(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-brand-cyan"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>2 veículos</span>
                <span>50</span>
                <span>100+</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-3">
                <label className="text-sm font-semibold text-gray-300">
                  Média de entregas ou paradas por dia
                </label>
                <span className="text-lg font-extrabold text-brand-cyan font-mono">
                  {deliveriesPerDay} paradas/dia
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="200"
                value={deliveriesPerDay}
                onChange={e => setDeliveriesPerDay(Number(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-brand-cyan"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>5 paradas</span>
                <span>100</span>
                <span>200+</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-3">
                <label className="text-sm font-semibold text-gray-300">
                  Custo médio de combustível/mês por veículo
                </label>
                <span className="text-lg font-extrabold text-brand-cyan font-mono">
                  R$ {fuelCostPerVehicle.toLocaleString('pt-BR')}
                </span>
              </div>
              <input
                type="range"
                min="1000"
                max="8000"
                step="250"
                value={fuelCostPerVehicle}
                onChange={e => setFuelCostPerVehicle(Number(e.target.value))}
                className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-brand-cyan"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>R$ 1.000</span>
                <span>R$ 4.500</span>
                <span>R$ 8.000</span>
              </div>
            </div>
          </div>

          {/* Resultado de ROI */}
          <div className="lg:col-span-6 bg-gradient-to-br from-slate-900 via-slate-900 to-brand-purple/20 border border-brand-cyan/30 rounded-3xl p-6 sm:p-8 relative overflow-hidden shadow-2xl">
            <div className="absolute top-0 right-0 w-40 h-40 bg-brand-cyan/10 rounded-full blur-3xl pointer-events-none" />

            <div className="flex items-center gap-2 text-brand-cyan text-xs font-bold uppercase tracking-wider mb-6">
              <TrendingUp size={16} />
              <span>Projeção Real de Retorno</span>
            </div>

            <div className="space-y-6">
              <div className="p-5 bg-white/5 border border-white/10 rounded-2xl">
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-1">
                  Economia estimada por mês
                </p>
                <div className="text-3xl sm:text-4xl font-extrabold text-white font-mono flex items-baseline gap-2">
                  <span>R$ {fuelSavingsMonthly.toLocaleString('pt-BR')}</span>
                  <span className="text-sm font-normal text-emerald-400">(-21% comb.)</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                  <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1">
                    <Clock size={14} className="text-brand-cyan" />
                    <span>Tempo Salvo</span>
                  </div>
                  <p className="text-2xl font-bold font-mono text-white">
                    {hoursSavedMonthly}h<span className="text-xs text-gray-400 font-normal"> / mês</span>
                  </p>
                </div>

                <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                  <div className="flex items-center gap-1.5 text-gray-400 text-xs mb-1">
                    <DollarSign size={14} className="text-emerald-400" />
                    <span>Ganho Anual</span>
                  </div>
                  <p className="text-2xl font-bold font-mono text-emerald-400">
                    R$ {annualSavings.toLocaleString('pt-BR')}
                  </p>
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={onOpenDemo}
                  className="w-full py-4 bg-gradient-to-r from-brand-cyan to-blue-600 rounded-xl font-bold hover:opacity-90 transition-all shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 text-base group"
                >
                  <span>Ativar Demo de 7 Dias com sua Frota</span>
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </button>
                <div className="flex items-center justify-center gap-2 mt-3 text-xs text-gray-400">
                  <ShieldCheck size={14} className="text-brand-cyan" />
                  <span>Ambiente Isolado por CNPJ • Sem Cartão de Crédito</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
