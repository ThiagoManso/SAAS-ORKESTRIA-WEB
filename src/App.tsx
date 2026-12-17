import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Menu, X, MapPinned, Webhook, Route, Users, Zap, CalendarClock, CalendarCheck2, PackageOpen,
  Undo2, Store, ShoppingBag, Factory, Building2, Network, Truck, BrainCircuit, Clock4, Shuffle,
  ShieldCheck, MessageCircle, Mail, Check,
  ArrowUpRight, LogIn,
} from 'lucide-react';
import RouteMap from './components/RouteMap';
import { QuoteForm, TrackForm, PartnerButton } from './components/Forms';
import PontosMapa from './components/PontosMapa';
import Simulador from './components/Simulador';
import { Reveal, Marquee, Faq, CodeTabs } from './components/Blocks';
import { CONTACT, sendContact, LINKS } from './config';

const WA = `https://wa.me/${CONTACT.whatsapp}`;

const Logo = ({ light = false }: { light?: boolean }) => (
  <a href="#topo" className="flex items-center gap-3" aria-label="Orkestria OS, início">
    <svg viewBox="0 0 100 100" className="h-9 w-9" aria-hidden="true">
      <path d="M 50 15 A 35 35 0 0 0 15 50" fill="none" stroke="#7B5CFF" strokeWidth="9" strokeLinecap="round" />
      <path d="M 85 50 A 35 35 0 0 1 50 85" fill="none" stroke="#2D9CFF" strokeWidth="9" strokeLinecap="round" />
      <circle cx="85" cy="38" r="6" fill="#2D9CFF" />
      <circle cx="15" cy="62" r="6" fill="#7B5CFF" />
    </svg>
    <span className={`font-display text-xl tracking-tight ${light ? 'text-white' : ''}`}>
      <span className="font-normal">Orkestria</span> <span className="font-bold">OS</span>
    </span>
  </a>
);

const NAV = [
  ['Serviços', '#servicos'],
  ['Como funciona', '#como-funciona'],
  ['API', '#api'],
  ['Planos', '#planos'],
  ['Para motoristas', '#simulador'],
  ['Dúvidas', '#duvidas'],
];

const SERVICES = [
  { icon: Zap, name: 'Mesmo dia', when: 'Pedido até o horário de corte, entregue no mesmo dia.', who: 'Lojas e e-commerces locais' },
  { icon: CalendarCheck2, name: 'Dia seguinte', when: 'Coletado hoje, entregue amanhã.', who: 'E-commerce e indústria' },
  { icon: CalendarClock, name: 'Agendada', when: 'Na janela de horário que o seu cliente escolher.', who: 'Itens de valor e B2B' },
  { icon: PackageOpen, name: 'Coleta programada', when: 'Todos os dias ou quando você pedir.', who: 'Quem despacha com frequência' },
  { icon: Undo2, name: 'Logística reversa', when: 'Buscamos trocas e devoluções na casa do cliente.', who: 'Moda e eletrônicos' },
  { icon: Store, name: 'Ponto de retirada', when: 'Seu cliente retira numa loja parceira perto dele.', who: 'Quem quer menos entregas perdidas' },
];

const STEPS = [
  ['Você cria o pedido', 'Pela API, pela integração com a sua loja ou pelo painel.'],
  ['A gente coleta', 'Na sua porta, com frota própria ou motorista parceiro.'],
  ['Triagem no hub', 'Cada volume é etiquetado, lido e separado por região.'],
  ['A IA monta as rotas', 'Paradas em sequência, com hora prevista para cada uma.'],
  ['Entregue e comprovado', 'Foto e assinatura na entrega, aviso automático ao seu cliente.'],
];

const AI = [
  { icon: Route, t: 'Roteirização', d: 'Ordena as paradas de cada motorista considerando trânsito, janelas de entrega e capacidade do veículo.' },
  { icon: Clock4, t: 'Hora prevista em tempo real', d: 'O seu cliente sabe quando a entrega chega, e o seu SAC recebe menos ligações.' },
  { icon: Shuffle, t: 'Quem leva cada pedido', d: 'Distribui as entregas entre frota própria e parceiros pela proximidade e pelo custo.' },
  { icon: ShieldCheck, t: 'Menos entrega perdida', d: 'Identifica endereços com risco de ausência e oferece reagendamento ou ponto de retirada.' },
];

const AUDIENCE = [
  { icon: ShoppingBag, t: 'E-commerce', d: 'Frete competitivo, prazo curto e rastreio que responde o "cadê meu pedido" por você.' },
  { icon: Factory, t: 'Indústrias e gráficas', d: 'Coleta programada e entrega expressa para volumes pequenos e urgentes.' },
  { icon: Store, t: 'Varejo com loja física', d: 'Entregas a partir da loja e retirada em pontos parceiros.' },
  { icon: Building2, t: 'Marketplaces', d: 'Cotação, etiqueta e rastreio integrados para todos os vendedores.' },
  { icon: Network, t: 'Transportadoras regionais', d: 'Use o software Orkestria na sua frota ou receba carga como parceira.' },
  { icon: Truck, t: 'Motoristas parceiros', d: 'Rotas prontas no app e pagamento por entrega, com suporte durante o dia.' },
];

const INTEGRATIONS = ['Shopify', 'Nuvemshop', 'VTEX', 'WooCommerce', 'Tray', 'Bling', 'Tiny', 'API REST', 'Webhooks'];

const PLANS = [
  { name: 'Sob demanda', for: 'Para começar sem compromisso', featured: false,
    items: ['Pagamento por entrega', 'Coleta quando você pedir', 'Rastreio com link para o cliente', 'Painel web'] },
  { name: 'Volume', for: 'Para quem despacha todo dia', featured: true,
    items: ['Preço menor por entrega', 'Coleta diária programada', 'Integração com a sua loja ou ERP', 'Gerente de conta', 'Relatórios de prazo e ocorrências'] },
  { name: 'Software Orkestria', for: 'Para transportadoras e frotas próprias', featured: false,
    items: ['Roteirização com IA na sua frota', 'App do motorista', 'Rastreio e comprovante de entrega', 'Mensalidade por veículo'] },
];

const FAQ: [string, string][] = [
  ['Em quais cidades vocês entregam?', 'Começamos por uma região e ampliamos conforme o volume de entregas cresce. Peça uma cotação com o seu CEP de coleta e de entrega que respondemos se já atendemos.'],
  ['Como é cobrado o frete?', 'Por entrega, conforme a região, o peso e o tipo de serviço. Quem tem volume mensal recorrente entra no plano Volume, com preço menor por entrega.'],
  ['Preciso de integração para começar?', 'Não. Você pode criar pedidos pelo painel. A integração pela API ou pela plataforma da sua loja vem quando fizer sentido para a sua operação.'],
  ['Como o meu cliente acompanha a entrega?', 'Ele recebe um link de rastreio com o status, a hora prevista e o comprovante com foto quando o pacote é entregue.'],
  ['E se o cliente não estiver em casa?', 'O motorista registra a ocorrência e o cliente pode reagendar ou retirar o pacote num ponto de retirada parceiro.'],
];

const CODE = [
  { label: 'Cotação', code: `POST /api/v1/cotacoes
Authorization: Bearer ork_test_…
{
  "cep": "04538-133",
  "peso_kg": 1.4
}

200 OK
{
  "atendido": true,
  "valor_centavos": 1590,
  "prazo": "dia seguinte à coleta"
}` },
  { label: 'Criar entrega', code: `POST /api/v1/pedidos
{
  "referencia": "NF-1001",
  "destinatario": { "nome": "Ana Souza" },
  "endereco": { "cep": "04538-133", "numero": "1200" },
  "volumes": [{ "peso_kg": 1.4 }]
}

201 Created
{
  "codigo_rastreio": "OR8F3K2QXT",
  "status": "criado",
  "etiqueta_url": "…/pedidos/…/etiqueta",
  "rastreio_url": "…/r/OR8F3K2QXT"
}` },
  { label: 'Webhook', code: `POST https://sualoja.com.br/frete
X-Orkestria-Evento: pedido.entregue
X-Orkestria-Assinatura: sha256=…
{
  "evento": "pedido.entregue",
  "codigo_rastreio": "OR8F3K2QXT",
  "referencia": "NF-1001",
  "status": "entregue",
  "entregue_em": "2026-12-18T14:20:00-03:00"
}` },
];

function StepsTrack() {
  const reduce = useReducedMotion();
  return (
    <ol className="relative mt-14 grid gap-10 md:grid-cols-5 md:gap-6">
      <div aria-hidden className="absolute left-5 right-[18%] top-5 hidden h-[3px] rounded bg-route/15 md:block">
        <motion.div
          className="track-fill h-full rounded bg-gradient-to-r from-route to-ia"
          initial={reduce ? false : { scaleX: 0 }}
          whileInView={{ scaleX: 1 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 1.6, ease: 'easeInOut' }}
        />
      </div>
      {STEPS.map(([t, d], i) => (
        <li key={t} className="relative">
          <Reveal delay={i * 0.18}>
            <span className={`relative z-10 grid h-10 w-10 place-items-center rounded-full font-display font-semibold ring-4 ring-paper ${i === 3 ? 'bg-ia text-white' : 'bg-ink text-paper'}`}>{i + 1}</span>
            <h3 className="mt-4 text-lg font-semibold">{t}</h3>
            <p className="mt-1.5 text-ink-soft">{d}</p>
          </Reveal>
        </li>
      ))}
    </ol>
  );
}

export default function App() {
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const talk = (plan: string) => sendContact(`Quero falar sobre o plano ${plan}`, ['Nome:', 'Empresa:', 'Entregas por mês:']);

  return (
    <div id="topo" className="min-h-screen">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 btn-signal z-50">Pular para o conteúdo</a>

      <header className={`sticky top-0 z-40 border-b bg-paper/85 backdrop-blur transition-shadow ${scrolled ? 'border-line shadow-[0_8px_30px_-18px_rgba(15,27,45,0.35)]' : 'border-transparent'}`}>
        <div className="wrap flex h-16 items-center justify-between gap-6">
          <Logo />
          <nav aria-label="Principal" className="hidden lg:flex gap-7 text-sm font-medium text-ink-soft">
            {NAV.map(([t, h]) => (
              <a key={h} href={h} className="relative py-1 hover:text-ink after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-route after:transition-transform hover:after:scale-x-100">{t}</a>
            ))}
          </nav>
          <div className="flex items-center gap-4">
            <a href="#rastreio" className="hidden md:inline-flex text-sm font-semibold text-ink-soft hover:text-ink">Rastrear</a>
            <a href={LINKS.entrar} className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-ink-soft hover:text-ink"><LogIn size={16} aria-hidden />Entrar</a>
            <a href="#cotacao" className="btn-signal hidden sm:inline-flex py-2 text-sm">Cotar frete</a>
            <button className="lg:hidden p-2" aria-expanded={menu} aria-controls="menu-movel" aria-label={menu ? 'Fechar menu' : 'Abrir menu'} onClick={() => setMenu(!menu)}>
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && (
          <nav id="menu-movel" aria-label="Menu" className="lg:hidden border-t border-line bg-paper">
            <div className="wrap flex flex-col py-3">
              {[...NAV, ['Rastrear', '#rastreio']].map(([t, h]) => <a key={h} href={h} onClick={() => setMenu(false)} className="py-2.5 font-medium">{t}</a>)}
              <a href={LINKS.entrar} className="py-2.5 font-medium">Entrar</a>
              <a href="#cotacao" onClick={() => setMenu(false)} className="btn-signal mt-2">Cotar frete</a>
            </div>
          </nav>
        )}
      </header>

      <main id="conteudo">
        {/* Topo */}
        <section className="relative overflow-hidden">
          <div aria-hidden className="hero-bg absolute inset-0" />
          <div aria-hidden className="glow-blob absolute -right-24 top-10 h-72 w-72 rounded-full bg-ia/25" />
          <div className="wrap relative grid items-center gap-12 pt-14 pb-16 md:pt-20 lg:grid-cols-[1fr_1.05fr]">
            <div>
              <motion.p
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}
                className="inline-flex items-center gap-2 rounded-full border border-ia/25 bg-white/70 px-3.5 py-1.5 text-sm font-medium text-ink"
              >
                <BrainCircuit size={16} className="text-ia" aria-hidden /> Logística de última milha com IA
              </motion.p>
              <motion.h1
                initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.08 }}
                className="mt-6 text-[2.6rem] leading-[1.04] md:text-6xl font-bold"
              >
                Entrega de última milha, com rota pensada por IA.
              </motion.h1>
              <motion.p
                initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.16 }}
                className="lead mt-6"
              >
                A Orkestria coleta na sua empresa e entrega na porta do seu cliente.
                Integre pela API, acompanhe cada pacote em tempo real e pague por entrega.
              </motion.p>
              <motion.div
                initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.24 }}
                className="mt-8 flex flex-wrap gap-3"
              >
                <a href="#cotacao" className="btn-signal">Cotar frete</a>
                <a href="#api" className="btn-line bg-white/70">Ver a API</a>
              </motion.div>
              <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-3 text-sm text-ink-soft max-w-md">
                <li className="flex items-center gap-2"><MapPinned size={18} className="text-route" aria-hidden />Mesmo dia e dia seguinte</li>
                <li className="flex items-center gap-2"><Webhook size={18} className="text-route" aria-hidden />API e webhooks</li>
                <li className="flex items-center gap-2"><Route size={18} className="text-ia" aria-hidden />Roteirização com IA</li>
                <li className="flex items-center gap-2"><Users size={18} className="text-route" aria-hidden />Frota própria e parceiros</li>
              </ul>
            </div>
            <motion.div initial={{ opacity: 0, y: 30, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.8, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}>
              <RouteMap />
            </motion.div>
          </div>

          <div className="relative border-y border-line bg-white/70 py-6">
            <p className="wrap mb-3 text-center text-sm text-ink-soft">Integrações em preparação com as plataformas que a sua loja já usa</p>
            <Marquee items={INTEGRATIONS} />
          </div>
        </section>

        {/* Serviços */}
        <section id="servicos" className="section bg-white">
          <div className="wrap">
            <Reveal>
              <h2 className="h2">Um serviço para cada tipo de entrega</h2>
              <p className="lead mt-4">Começamos por uma região e crescemos com densidade de entregas, para manter o prazo e o preço.</p>
            </Reveal>
            <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {SERVICES.map((s, i) => (
                <li key={s.name} className="h-full">
                  <Reveal delay={(i % 3) * 0.08} className="h-full">
                    <div className="label-card lift flex h-full flex-col hover:border-route">
                      <div className="flex items-start justify-between">
                        <span className="icon-chip bg-route/10 text-route"><s.icon size={22} aria-hidden /></span>
                        <div className="barcode w-20 opacity-80" aria-hidden />
                      </div>
                      <h3 className="mt-5 text-xl font-semibold">{s.name}</h3>
                      <p className="mt-2 text-ink">{s.when}</p>
                      <div className="mt-auto pt-5"><p className="border-t border-dashed border-ink/25 pt-3 text-sm text-ink-soft">Indicado para: {s.who}</p></div>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Como funciona */}
        <section id="como-funciona" className="section">
          <div className="wrap">
            <Reveal><h2 className="h2">Do seu estoque à porta do cliente em cinco passos</h2></Reveal>
            <StepsTrack />
          </div>
        </section>

        {/* IA */}
        <section className="section relative overflow-hidden bg-ink text-paper">
          <div aria-hidden className="glow-blob absolute -left-20 top-1/3 h-80 w-80 rounded-full bg-ia/30" />
          <div aria-hidden className="glow-blob absolute right-0 -bottom-20 h-72 w-72 rounded-full bg-route/25" style={{ animationDelay: '-6s' }} />
          <div className="wrap relative grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
            <Reveal>
              <h2 className="h2 !text-white">A inteligência fica com a gente. O resultado chega no seu frete.</h2>
              <p className="lead mt-5 !text-[#B7C2D3]">
                Cada rota é planejada antes de o motorista sair. Quanto mais entregas a rede faz, mais precisa fica a previsão.
              </p>
            </Reveal>
            <div className="grid gap-5 sm:grid-cols-2">
              {AI.map((a, i) => (
                <Reveal key={a.t} delay={i * 0.1} className="h-full">
                  <div className="lift h-full rounded-2xl border border-white/10 bg-white/[0.04] p-6 hover:border-ia/60">
                    <span className="icon-chip bg-ia/20 text-[#B9A8FF]"><a.icon size={22} aria-hidden /></span>
                    <h3 className="mt-5 font-display text-lg font-semibold !text-white">{a.t}</h3>
                    <p className="mt-2 text-[#B7C2D3]">{a.d}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* API */}
        <section id="api" className="section">
          <div className="wrap grid gap-12 lg:grid-cols-2 lg:items-center">
            <Reveal>
              <h2 className="h2">Integre em poucos passos</h2>
              <p className="lead mt-4">
                Uma API REST simples para cotar, criar entregas, acompanhar cada pacote e receber avisos automáticos. Documentação aberta e chaves de teste para integrar sem risco.
              </p>
              <ul className="mt-8 grid gap-3 sm:grid-cols-2">
                {['Cotação por CEP no checkout', 'Pedidos um a um ou em lote', 'Etiqueta com código de barras e QR', 'Coleta agendada', 'Rastreio com link público', 'Avisos por webhook'].map(t => (
                  <li key={t} className="flex items-start gap-2.5"><Check size={18} className="mt-0.5 shrink-0 text-route" aria-hidden />{t}</li>
                ))}
              </ul>
              <a href={LINKS.desenvolvedores} className="mt-8 inline-flex items-center gap-2 font-semibold text-route underline-offset-4 hover:underline">
                Ver a documentação da API <ArrowUpRight size={18} aria-hidden />
              </a>
            </Reveal>
            <Reveal delay={0.1}><CodeTabs tabs={CODE} /></Reveal>
          </div>
        </section>

        {/* Para quem */}
        <section id="para-quem" className="section bg-white">
          <div className="wrap">
            <Reveal><h2 className="h2">Feito para quem vende e precisa entregar</h2></Reveal>
            <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {AUDIENCE.map((a, i) => (
                <Reveal key={a.t} delay={(i % 3) * 0.08} className="h-full">
                  <div className="group lift h-full rounded-2xl border border-line bg-paper/60 p-6 hover:border-route/60 hover:bg-white">
                    <span className="icon-chip bg-ink text-signal transition-colors group-hover:bg-route group-hover:text-white"><a.icon size={22} aria-hidden /></span>
                    <h3 className="mt-5 font-display text-xl font-semibold">{a.t}</h3>
                    <p className="mt-2 text-ink-soft">{a.d}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Planos */}
        <section id="planos" className="section">
          <div className="wrap">
            <Reveal>
              <h2 className="h2">Escolha como quer trabalhar com a gente</h2>
              <p className="lead mt-4">O preço depende da região e do volume. Conte como é a sua operação e enviamos a proposta.</p>
            </Reveal>
            <div className="mt-14 grid gap-6 lg:grid-cols-3 lg:items-stretch">
              {PLANS.map((p, i) => (
                <Reveal key={p.name} delay={i * 0.1} className="h-full">
                  <div className={`lift relative flex h-full flex-col rounded-2xl p-8 ${p.featured ? 'bg-ink text-paper ring-2 ring-signal' : 'border border-line bg-white'}`}>
                    {p.featured && <span className="absolute -top-3.5 left-8 rounded-full bg-signal px-3 py-1 text-xs font-bold text-ink">Recomendado para volume</span>}
                    <h3 className={`font-display text-2xl font-semibold ${p.featured ? '!text-white' : ''}`}>{p.name}</h3>
                    <p className={`mt-1 ${p.featured ? 'text-[#B7C2D3]' : 'text-ink-soft'}`}>{p.for}</p>
                    <ul className="mt-7 mb-8 space-y-3">
                      {p.items.map(it => (
                        <li key={it} className="flex items-start gap-2.5">
                          <Check size={18} className={`mt-0.5 shrink-0 ${p.featured ? 'text-signal' : 'text-route'}`} aria-hidden />{it}
                        </li>
                      ))}
                    </ul>
                    <button onClick={() => talk(p.name)} className={`${p.featured ? 'btn-signal' : 'btn-line'} mt-auto w-full`}>Falar com vendas</button>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Simulador de diária */}
        <section id="simulador" className="section bg-white">
          <div className="wrap">
            <Reveal>
              <h2 className="h2">Simule quanto você pode ganhar dirigindo</h2>
              <p className="lead mt-4">Escolha o seu veículo, informe os km que roda no dia e veja a diária e o ganho líquido depois do combustível.</p>
            </Reveal>
            <div className="mt-10"><Simulador /></div>
          </div>
        </section>

        {/* Cotação */}
        <section id="cotacao" className="section">
          <div className="wrap grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <Reveal>
              <h2 className="h2">Cote o frete da sua operação</h2>
              <p className="lead mt-4">Conte de onde sai e para onde vai. Respondemos com preço por entrega e prazo para a sua região.</p>
              <div className="mt-8 space-y-3 text-ink-soft">
                <a href={WA} target="_blank" rel="noopener" className="flex items-center gap-3 hover:text-ink"><MessageCircle size={20} className="text-[#1FAF57]" aria-hidden />(11) 98881-0083</a>
                <a href={`mailto:${CONTACT.email}`} className="flex items-center gap-3 hover:text-ink"><Mail size={20} className="text-route" aria-hidden />{CONTACT.email}</a>
              </div>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="rounded-2xl border border-line bg-paper/60 p-6 md:p-8"><QuoteForm /></div>
            </Reveal>
          </div>
        </section>

        {/* Rastreio + parceiros */}
        <section id="rastreio" className="section">
          <div className="wrap grid gap-6 lg:grid-cols-3">
            <Reveal className="h-full">
              <div className="h-full rounded-2xl bg-ink p-6 md:p-8 text-paper">
                <h2 className="text-2xl font-semibold !text-white">Rastreie seu pedido</h2>
                <p className="mt-2 mb-5 text-[#B7C2D3]">Digite o código que você recebeu da loja.</p>
                <TrackForm />
              </div>
            </Reveal>
            <Reveal delay={0.08} className="h-full">
              <div className="lift h-full rounded-2xl bg-white border border-line p-6 md:p-8">
                <span className="icon-chip bg-signal/25 text-ink"><Truck size={22} aria-hidden /></span>
                <h2 className="mt-5 text-2xl font-semibold">Dirija com a Orkestria</h2>
                <p className="mt-2 mb-5 text-ink-soft">Rotas prontas no app, pagamento por entrega e suporte durante o dia.</p>
                <PartnerButton kind="motorista" />
              </div>
            </Reveal>
            <Reveal delay={0.16} className="h-full">
              <div className="lift h-full rounded-2xl bg-white border border-line p-6 md:p-8">
                <span className="icon-chip bg-signal/25 text-ink"><Store size={22} aria-hidden /></span>
                <h2 className="mt-5 text-2xl font-semibold">Seja um ponto de retirada</h2>
                <p className="mt-2 mb-5 text-ink-soft">Receba pacotes na sua loja e ganhe por volume retirado, com mais gente passando na sua porta.</p>
                <PartnerButton kind="ponto" />
              </div>
            </Reveal>
          </div>
        </section>

        {/* Balcões de retirada */}
        <section id="pontos" className="section bg-white">
          <div className="wrap">
            <Reveal>
              <h2 className="h2 max-w-[24ch]">Balcões de retirada perto do seu cliente</h2>
              <p className="lead mt-4 max-w-[60ch]">Quando ninguém pode receber em casa, o pacote fica num comércio do bairro. Veja onde estão os balcões Orkestria.</p>
            </Reveal>
            <div className="mt-10"><PontosMapa /></div>
          </div>
        </section>

        {/* Dúvidas */}
        <section id="duvidas" className="section bg-white">
          <div className="wrap grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <Reveal>
              <h2 className="h2">Perguntas frequentes</h2>
              <p className="lead mt-4">Não achou a sua dúvida? Chame no WhatsApp que a gente responde.</p>
            </Reveal>
            <Reveal delay={0.1}><Faq items={FAQ} /></Reveal>
          </div>
        </section>

        {/* Chamada final */}
        <section className="py-16 md:py-20">
          <div className="wrap">
            <Reveal>
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ia to-route px-8 py-14 text-center md:px-16">
                <div aria-hidden className="absolute inset-0 opacity-20 [background-image:linear-gradient(white_1px,transparent_1px),linear-gradient(90deg,white_1px,transparent_1px)] [background-size:40px_40px]" />
                <h2 className="relative mx-auto max-w-[22ch] text-3xl md:text-5xl font-bold !text-white">Sua próxima entrega pode sair com rota planejada por IA.</h2>
                <p className="relative mx-auto mt-4 max-w-[52ch] text-lg text-white/85">Conte para onde você entrega e receba uma proposta para a sua região.</p>
                <div className="relative mt-8 flex flex-wrap justify-center gap-3">
                  <a href="#cotacao" className="btn-signal">Cotar frete</a>
                  <a href={WA} target="_blank" rel="noopener" className="inline-flex items-center gap-2 rounded-lg border border-white/40 px-5 py-3 font-semibold text-white hover:bg-white/10">
                    <MessageCircle size={18} aria-hidden /> Falar no WhatsApp
                  </a>
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      <footer className="bg-ink text-[#B7C2D3]">
        <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
          <div>
            <Logo light />
            <p className="mt-4 max-w-[34ch]">Entregas de última milha com roteirização por IA e integração via API.</p>
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold !text-white">Serviços</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {['Mesmo dia', 'Dia seguinte', 'Agendada', 'Logística reversa', 'Ponto de retirada'].map(t => <li key={t}><a href="#servicos" className="hover:text-white">{t}</a></li>)}
            </ul>
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold !text-white">Empresa</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href="#como-funciona" className="hover:text-white">Como funciona</a></li>
              <li><a href="#api" className="hover:text-white">API</a></li>
              <li><a href="#planos" className="hover:text-white">Planos</a></li>
              <li><a href="#simulador" className="hover:text-white">Simulador do motorista</a></li>
              <li><a href="#rastreio" className="hover:text-white">Parcerias</a></li>
              <li><a href="#duvidas" className="hover:text-white">Dúvidas</a></li>
            </ul>
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold !text-white">Acessos</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href={LINKS.entrar} className="hover:text-white">Entrar na plataforma</a></li>
              <li><a href={LINKS.criarEmpresa} className="hover:text-white">Criar conta de empresa</a></li>
              <li><a href={LINKS.motorista} className="hover:text-white">Seja motorista parceiro</a></li>
              <li><a href={LINKS.ponto} className="hover:text-white">Seja um ponto de retirada</a></li>
              <li><a href={LINKS.rastreio} className="hover:text-white">Rastrear encomenda</a></li>
              <li><a href={LINKS.desenvolvedores} className="hover:text-white">Desenvolvedores (API)</a></li>
            </ul>
          </div>
          <div>
            <h2 className="font-display text-sm font-semibold !text-white">Contato</h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li><a href={WA} target="_blank" rel="noopener" className="hover:text-white">(11) 98881-0083</a></li>
              <li><a href={`mailto:${CONTACT.email}`} className="hover:text-white break-all">{CONTACT.email}</a></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="wrap py-6 text-sm">© {new Date().getFullYear()} Orkestria OS</p>
        </div>
      </footer>

      <a href={WA} target="_blank" rel="noopener" className="wa-float" aria-label="Falar no WhatsApp">
        <MessageCircle size={26} aria-hidden />
      </a>
    </div>
  );
}
