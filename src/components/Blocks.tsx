import { ReactNode, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Plus, Copy, Check } from 'lucide-react';

// Entrada suave ao rolar a página (desligada para quem prefere menos movimento).
type RevealProps = { children: ReactNode; delay?: number; className?: string };
export function Reveal({ children, delay = 0, className = '' }: RevealProps & { key?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

// Faixa contínua com nomes (integrações).
export function Marquee({ items }: { items: string[] }) {
  const row = [...items, ...items];
  return (
    <div className="marquee" aria-label={items.join(', ')}>
      <div className="marquee-track" aria-hidden="true">
        {row.map((t, i) => (
          <span key={i} className="mx-8 whitespace-nowrap font-display text-lg font-semibold text-ink/45">{t}</span>
        ))}
      </div>
    </div>
  );
}

// Perguntas frequentes em sanfona.
export function Faq({ items }: { items: [string, string][] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-white">
      {items.map(([q, a], i) => {
        const isOpen = open === i;
        return (
          <div key={q}>
            <h3>
              <button
                className="flex w-full items-center justify-between gap-6 px-6 py-5 text-left font-display text-lg font-semibold"
                aria-expanded={isOpen}
                aria-controls={`faq-${i}`}
                onClick={() => setOpen(isOpen ? null : i)}
              >
                {q}
                <Plus aria-hidden className={`shrink-0 text-route transition-transform duration-300 ${isOpen ? 'rotate-45' : ''}`} />
              </button>
            </h3>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  id={`faq-${i}`}
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  className="overflow-hidden"
                >
                  <p className="px-6 pb-6 text-ink-soft max-w-[65ch]">{a}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

// Exemplos de código em abas, com botão de copiar.
export function CodeTabs({ tabs }: { tabs: { label: string; code: string }[] }) {
  const [i, setI] = useState(0);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(tabs[i].code); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* sem permissão */ }
  };
  return (
    <figure className="code-card overflow-hidden rounded-2xl bg-ink">
      <div className="flex items-center justify-between border-b border-white/10 pr-3">
        <div role="tablist" aria-label="Exemplos da API" className="flex">
          {tabs.map((t, k) => (
            <button
              key={t.label}
              role="tab"
              aria-selected={i === k}
              onClick={() => setI(k)}
              className={`relative px-5 py-3.5 text-sm font-semibold transition-colors ${i === k ? 'text-white' : 'text-[#8796AC] hover:text-white'}`}
            >
              {t.label}
              {i === k && <motion.span layoutId="code-tab" className="absolute inset-x-3 -bottom-px h-0.5 bg-signal" />}
            </button>
          ))}
        </div>
        <button onClick={copy} className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-[#B7C2D3] hover:bg-white/10">
          {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <pre className="overflow-x-auto p-6 text-[13px] leading-relaxed text-[#E3E9F0]" role="tabpanel"><code>{tabs[i].code}</code></pre>
    </figure>
  );
}
