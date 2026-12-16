import { useState } from 'react';
import { Menu, X, MapPinned, Webhook, Route, Users } from 'lucide-react';
import RouteMap from './components/RouteMap';
import { QuoteForm, TrackForm, PartnerButton } from './components/Forms';

const Logo = () => (
  <a href="#topo" className="flex items-center gap-3" aria-label="Orkestria OS, início">
    <svg viewBox="0 0 100 100" className="h-9 w-9" aria-hidden="true">
      <path d="M 50 15 A 35 35 0 0 0 15 50" fill="none" stroke="#7B5CFF" strokeWidth="9" strokeLinecap="round" />
      <path d="M 85 50 A 35 35 0 0 1 50 85" fill="none" stroke="#2D9CFF" strokeWidth="9" strokeLinecap="round" />
      <circle cx="85" cy="38" r="6" fill="#2D9CFF" />
      <circle cx="15" cy="62" r="6" fill="#7B5CFF" />
    </svg>
    <span className="font-display text-xl tracking-tight">
      <span className="font-normal">Orkestria</span> <span className="font-bold">OS</span>
    </span>
  </a>
);

const NAV = [
  ['Serviços', '#servicos'],
  ['Como funciona', '#como-funciona'],
  ['API', '#api'],
  ['Para quem', '#para-quem'],
  ['Rastreio', '#rastreio'],
];

const SERVICES = [
  { name: 'Mesmo dia', when: 'Pedido até o horário de corte, entregue no mesmo dia', who: 'Lojas e e-commerces locais' },
  { name: 'Dia seguinte', when: 'Coletado hoje, entregue amanhã', who: 'E-commerce e indústria' },
  { name: 'Agendada', when: 'Na janela de horário que o seu cliente escolher', who: 'Itens de valor e B2B' },
  { name: 'Coleta programada', when: 'Todos os dias ou quando você pedir', who: 'Quem despacha com frequência' },
  { name: 'Logística reversa', when: 'Buscamos trocas e devoluções na casa do cliente', who: 'Moda e eletrônicos' },
  { name: 'Ponto de retirada', when: 'Seu cliente retira numa loja parceira perto dele', who: 'Quem quer menos entregas perdidas' },
];

const STEPS = [
  ['Você cria o pedido', 'Pela API, pela integração com a sua loja ou pelo painel.'],
  ['A gente coleta', 'Na sua porta, com frota própria ou motorista parceiro.'],
  ['Triagem no hub', 'Cada volume é etiquetado, lido e separado por região.'],
  ['A IA monta as rotas', 'Paradas em sequência, com hora prevista para cada uma.'],
  ['Entregue e comprovado', 'Foto e assinatura na entrega, aviso automático ao seu cliente.'],
];

const AI = [
  ['Roteirização', 'Ordena as paradas de cada motorista considerando trânsito, janelas de entrega e capacidade do veículo.'],
  ['Hora prevista em tempo real', 'O seu cliente sabe quando a entrega chega, e o seu SAC recebe menos ligações.'],
  ['Quem leva cada pedido', 'Distribui as entregas entre frota própria e parceiros pela proximidade e pelo custo.'],
  ['Menos entrega perdida', 'Identifica endereços com risco de ausência e oferece reagendamento ou ponto de retirada.'],
];

const AUDIENCE = [
  ['E-commerce', 'Frete competitivo, prazo curto e rastreio que responde o "cadê meu pedido" por você.'],
  ['Indústrias e gráficas', 'Coleta programada e entrega expressa para volumes pequenos e urgentes.'],
  ['Varejo com loja física', 'Entregas a partir da loja e retirada em pontos parceiros.'],
  ['Marketplaces', 'Cotação, etiqueta e rastreio integrados para todos os vendedores.'],
  ['Transportadoras regionais', 'Use o software Orkestria na sua frota ou receba carga como parceira.'],
];

const RESOURCES = [
  ['Cotação', 'preço e prazo por CEP, para mostrar no checkout'],
  ['Pedidos', 'criar, consultar e cancelar entregas, uma a uma ou em lote'],
  ['Etiquetas', 'código de barras e QR code para cada volume'],
  ['Coletas', 'agendar a busca no seu endereço'],
  ['Rastreio', 'status, histórico e link público para o consumidor'],
  ['Webhooks', 'aviso automático a cada mudança de status'],
];

const SNIPPET = `POST /v1/pedidos
{
  "servico": "dia_seguinte",
  "coleta":  { "cep": "06454-000" },
  "destino": {
    "nome": "Ana Souza",
    "cep": "04538-133",
    "numero": "1200"
  },
  "volumes": [{ "peso_kg": 1.4 }],
  "webhook": "https://sualoja.com.br/frete"
}

201 Created
{
  "id": "ork_8F3K2Q",
  "status": "aguardando_coleta",
  "rastreio": "https://orkestriaos.com.br/r/8F3K2Q"
}`;

export default function App() {
  const [menu, setMenu] = useState(false);

  return (
    <div id="topo" className="min-h-screen">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 btn-signal z-50">Pular para o conteúdo</a>

      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
        <div className="wrap flex h-16 items-center justify-between gap-6">
          <Logo />
          <nav aria-label="Principal" className="hidden lg:flex gap-7 text-sm font-medium text-ink-soft">
            {NAV.map(([t, h]) => <a key={h} href={h} className="hover:text-ink">{t}</a>)}
          </nav>
          <div className="flex items-center gap-3">
            <a href="#cotacao" className="btn-signal hidden sm:inline-flex py-2 text-sm">Cotar frete</a>
            <button className="lg:hidden p-2" aria-expanded={menu} aria-controls="menu-movel" aria-label={menu ? 'Fechar menu' : 'Abrir menu'} onClick={() => setMenu(!menu)}>
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        {menu && (
          <nav id="menu-movel" aria-label="Menu" className="lg:hidden border-t border-line bg-paper">
            <div className="wrap flex flex-col py-3">
              {NAV.map(([t, h]) => <a key={h} href={h} onClick={() => setMenu(false)} className="py-2.5 font-medium">{t}</a>)}
              <a href="#cotacao" onClick={() => setMenu(false)} className="btn-signal mt-2">Cotar frete</a>
            </div>
          </nav>
        )}
      </header>

      <main id="conteudo">
        {/* Topo */}
        <section className="wrap grid items-center gap-12 pt-14 pb-20 md:pt-20 lg:grid-cols-[1fr_1.05fr]">
          <div>
            <h1 className="text-[2.6rem] leading-[1.04] md:text-6xl font-bold">
              Entrega de última milha, com rota pensada por IA.
            </h1>
            <p className="lead mt-6">
              A Orkestria coleta na sua empresa e entrega na porta do seu cliente.
              Integre pela API, acompanhe cada pacote em tempo real e pague por entrega.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#cotacao" className="btn-signal">Cotar frete</a>
              <a href="#api" className="btn-line">Ver a API</a>
            </div>
            <ul className="mt-10 grid grid-cols-2 gap-x-6 gap-y-3 text-sm text-ink-soft max-w-md">
              <li className="flex items-center gap-2"><MapPinned size={18} className="text-route" aria-hidden />Mesmo dia e dia seguinte</li>
              <li className="flex items-center gap-2"><Webhook size={18} className="text-route" aria-hidden />API e webhooks</li>
              <li className="flex items-center gap-2"><Route size={18} className="text-ia" aria-hidden />Roteirização com IA</li>
              <li className="flex items-center gap-2"><Users size={18} className="text-route" aria-hidden />Frota própria e parceiros</li>
            </ul>
          </div>
          <RouteMap />
        </section>

        {/* Serviços */}
        <section id="servicos" className="section bg-white border-y border-line">
          <div className="wrap">
            <h2 className="h2">Um serviço para cada tipo de entrega</h2>
            <p className="lead mt-4">Começamos por uma região e crescemos com densidade de entregas, para manter o prazo e o preço.</p>
            <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {SERVICES.map(s => (
                <li key={s.name} className="label-card flex flex-col">
                  <div className="barcode w-24" aria-hidden />
                  <h3 className="mt-4 text-xl font-semibold">{s.name}</h3>
                  <p className="mt-2 text-ink">{s.when}</p>
                  <div className="mt-auto pt-5"><p className="border-t border-dashed border-ink/25 pt-3 text-sm text-ink-soft">Indicado para: {s.who}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Como funciona */}
        <section id="como-funciona" className="section">
          <div className="wrap">
            <h2 className="h2">Do seu estoque à porta do cliente em cinco passos</h2>
            <ol className="mt-12 grid gap-8 md:grid-cols-5 md:gap-5 relative">
              <div aria-hidden className="hidden md:block absolute left-5 right-[18%] top-5 h-[3px] bg-route/30" />
              {STEPS.map(([t, d], i) => (
                <li key={t} className="relative">
                  <span className={`relative z-10 grid h-10 w-10 place-items-center rounded-full font-display font-semibold ${i === 3 ? 'bg-ia text-white' : 'bg-ink text-paper'}`}>{i + 1}</span>
                  <h3 className="mt-4 text-lg font-semibold">{t}</h3>
                  <p className="mt-1.5 text-ink-soft">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* IA */}
        <section className="section bg-ink text-paper">
          <div className="wrap grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <h2 className="h2 !text-white">A inteligência fica com a gente. O resultado chega no seu frete.</h2>
              <p className="lead mt-5 !text-[#B7C2D3]">
                Cada rota é planejada antes de o motorista sair. Quanto mais entregas a rede faz, mais precisa fica a previsão.
              </p>
            </div>
            <dl className="grid gap-8 sm:grid-cols-2">
              {AI.map(([t, d]) => (
                <div key={t} className="border-l-2 border-ia pl-5">
                  <dt className="font-display text-lg font-semibold text-white">{t}</dt>
                  <dd className="mt-2 text-[#B7C2D3]">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* API */}
        <section id="api" className="section">
          <div className="wrap grid gap-12 lg:grid-cols-2 lg:items-start">
            <div>
              <h2 className="h2">Integre em dias, não em meses</h2>
              <p className="lead mt-4">
                Uma API REST simples para criar entregas, acompanhar cada pacote e receber avisos automáticos. Documentação e ambiente de testes para os primeiros clientes.
              </p>
              <dl className="mt-10 divide-y divide-line border-y border-line">
                {RESOURCES.map(([t, d]) => (
                  <div key={t} className="grid grid-cols-[8rem_1fr] gap-4 py-3.5">
                    <dt className="font-semibold">{t}</dt>
                    <dd className="text-ink-soft">{d}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-8 text-sm text-ink-soft">
                Integrações em preparação: Shopify, Nuvemshop, VTEX, WooCommerce, Tray, Bling e Tiny.
              </p>
            </div>
            <figure className="rounded-2xl bg-ink p-6 md:p-8 overflow-x-auto">
              <figcaption className="mb-4 text-sm text-[#B7C2D3]">Criar uma entrega</figcaption>
              <pre className="text-[13px] leading-relaxed text-[#E3E9F0]"><code>{SNIPPET}</code></pre>
            </figure>
          </div>
        </section>

        {/* Para quem */}
        <section id="para-quem" className="section bg-white border-y border-line">
          <div className="wrap">
            <h2 className="h2">Feito para quem vende e precisa entregar</h2>
            <dl className="mt-12 grid gap-x-12 gap-y-8 md:grid-cols-2">
              {AUDIENCE.map(([t, d]) => (
                <div key={t}>
                  <dt className="font-display text-xl font-semibold">{t}</dt>
                  <dd className="mt-2 text-ink-soft">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* Cotação */}
        <section id="cotacao" className="section">
          <div className="wrap grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <h2 className="h2">Cote o frete da sua operação</h2>
              <p className="lead mt-4">Conte de onde sai e para onde vai. Respondemos com preço por entrega e prazo para a sua região.</p>
            </div>
            <div className="rounded-2xl bg-white p-6 md:p-8 border border-line">
              <QuoteForm />
            </div>
          </div>
        </section>

        {/* Rastreio + parceiros */}
        <section id="rastreio" className="section pt-0">
          <div className="wrap grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl bg-ink p-6 md:p-8 text-paper">
              <h2 className="text-2xl font-semibold !text-white">Rastreie seu pedido</h2>
              <p className="mt-2 mb-5 text-[#B7C2D3]">Digite o código que você recebeu da loja.</p>
              <TrackForm />
            </div>
            <div className="rounded-2xl bg-white border border-line p-6 md:p-8">
              <h2 className="text-2xl font-semibold">Dirija com a Orkestria</h2>
              <p className="mt-2 mb-5 text-ink-soft">Rotas prontas no app, pagamento por entrega e suporte durante o dia.</p>
              <PartnerButton kind="motorista" />
            </div>
            <div className="rounded-2xl bg-white border border-line p-6 md:p-8">
              <h2 className="text-2xl font-semibold">Seja um ponto de retirada</h2>
              <p className="mt-2 mb-5 text-ink-soft">Receba pacotes na sua loja e ganhe por volume retirado, com mais gente passando na sua porta.</p>
              <PartnerButton kind="ponto" />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="wrap flex flex-col gap-6 py-10 md:flex-row md:items-center md:justify-between text-sm text-ink-soft">
          <Logo />
          <p>Entregas de última milha com roteirização por IA e integração via API.</p>
          <p>© {new Date().getFullYear()} Orkestria OS</p>
        </div>
      </footer>
    </div>
  );
}
