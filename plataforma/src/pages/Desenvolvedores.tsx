import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { Logo } from '../components/Shell';

const BASE = 'https://orkestria-plataforma.vercel.app/api/v1';

function Codigo({ children }: { children: string }) {
  const [ok, setOk] = useState(false);
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-lg bg-ink p-4 text-[13px] leading-relaxed text-white"><code>{children}</code></pre>
      <button className="absolute right-2 top-2 rounded-md bg-white/10 p-1.5 text-white hover:bg-white/20" aria-label="Copiar exemplo"
        onClick={() => { navigator.clipboard.writeText(children); setOk(true); setTimeout(() => setOk(false), 1500); }}>
        {ok ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
      </button>
    </div>
  );
}

function Rota({ metodo, caminho, children }: { metodo: string; caminho: string; children: React.ReactNode }) {
  const cor = metodo === 'GET' ? 'bg-route/15 text-route' : 'bg-ia/15 text-ia';
  const id = (metodo + caminho).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <section id={id} className="scroll-mt-20 border-t border-line py-8">
      <h3 className="flex flex-wrap items-center gap-3 font-mono text-base">
        <span className={`rounded px-2 py-0.5 text-sm font-bold ${cor}`}>{metodo}</span>{caminho}
      </h3>
      <div className="mt-3 space-y-3 text-ink-soft [&_strong]:text-ink">{children}</div>
    </section>
  );
}

const SECOES = [
  ['comecar', 'Começar'], ['autenticacao', 'Autenticação'], ['rotas', 'Rotas'], ['webhooks', 'Webhooks'], ['erros', 'Erros'],
];

export default function Desenvolvedores() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <a href="https://www.orkestriaos.com.br" aria-label="Ir para o site"><Logo /></a>
          <a href="/entrar" className="btn-line text-sm">Entrar no painel</a>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-10 lg:grid-cols-[180px_1fr]">
        <nav className="hidden lg:block" aria-label="Seções">
          <ul className="sticky top-24 space-y-2 text-sm">
            {SECOES.map(([id, t]) => <li key={id}><a className="text-ink-soft hover:text-ink" href={`#${id}`}>{t}</a></li>)}
          </ul>
        </nav>

        <main className="min-w-0 max-w-3xl">
          <h1 className="text-4xl font-semibold">API da Orkestria</h1>
          <p className="mt-3 text-lg text-ink-soft">Crie pedidos de entrega, baixe etiquetas e acompanhe cada pacote direto do seu sistema. A API usa JSON e responde em português.</p>

          <section id="comecar" className="scroll-mt-20 py-8">
            <h2 className="text-2xl font-semibold">Começar</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-ink-soft">
              <li>Entre no painel e abra <strong className="text-ink">Integração</strong>.</li>
              <li>Crie uma chave de <strong className="text-ink">teste</strong>. Pedidos feitos com ela não são coletados nem cobrados.</li>
              <li>Faça sua primeira chamada. Quando tudo funcionar, troque pela chave de produção.</li>
            </ol>
            <p className="mt-4 text-ink-soft">Endereço base:</p>
            <Codigo>{BASE}</Codigo>
            <p className="mt-4 text-ink-soft">Área atendida hoje: CEPs da capital de São Paulo, com entrega em 1 ou 2 dias úteis após a coleta, conforme a região do CEP.</p>
          </section>

          <section id="autenticacao" className="scroll-mt-20 border-t border-line py-8">
            <h2 className="text-2xl font-semibold">Autenticação</h2>
            <p className="mt-3 text-ink-soft">Envie a chave no cabeçalho <code className="font-mono text-ink">Authorization</code> de toda chamada. Chaves começam com <code className="font-mono text-ink">ork_test_</code> ou <code className="font-mono text-ink">ork_live_</code>. Guarde a chave só no servidor, nunca no navegador ou no app.</p>
            <Codigo>{`curl ${BASE}/cotacoes \\
  -H "Authorization: Bearer ork_test_SUA_CHAVE" \\
  -H "Content-Type: application/json" \\
  -d '{"cep": "04538-133", "peso_kg": 3, "valor_nota": 350}'`}</Codigo>
          </section>

          <section id="rotas" className="scroll-mt-20">
            <h2 className="border-t border-line pt-8 text-2xl font-semibold">Rotas</h2>

            <Rota metodo="POST" caminho="/cotacoes">
              <p>Preço e prazo para um CEP e peso, sem criar pedido. Com <strong>valor_nota</strong> (em reais), o preço inclui ad valorem (0,8%) e GRIS (0,2%) sobre a nota. Acima de 30 kg, soma-se um valor por kg adicional.</p>
              <Codigo>{`// resposta
{ "atendido": true, "valor_centavos": 1180, "frete_centavos": 830, "ad_valorem_centavos": 280, "gris_centavos": 70,
  "icms_centavos": 0, "regiao": "Região A", "prazo_dias": 1, "prazo": "1 dia útil após a coleta" }

// fora da área
{ "atendido": false, "motivo": "CEP fora da área de cobertura" }`}</Codigo>
            </Rota>

            <Rota metodo="POST" caminho="/pedidos">
              <p>Cria um pedido. Rua e bairro são opcionais: se faltarem, buscamos pelo CEP. Cada item de <strong>volumes</strong> é uma caixa e ganha sua própria etiqueta. Use <strong>referencia</strong> com o número do seu pedido ou nota: ela não se repete, o que evita pedidos em dobro.</p>
              <Codigo>{`{
  "referencia": "NF-1001",
  "valor_nota": 350.00,
  "destinatario": { "nome": "Ana Souza", "telefone": "11988887777", "email": "ana@email.com" },
  "endereco": { "cep": "04538133", "numero": "3477", "complemento": "Sala 10" },
  "volumes": [ { "peso_kg": 1.2 }, { "peso_kg": 2, "altura_cm": 20, "largura_cm": 30, "comprimento_cm": 40 } ],
  "observacao": "Portaria 24h"
}`}</Codigo>
              <p>Resposta <strong>201</strong> com o pedido criado:</p>
              <Codigo>{`{
  "id": "479580ae-…",
  "codigo_rastreio": "OR634SVJPN",
  "status": "criado",
  "valor_centavos": 1180,
  "preco": { "frete_centavos": 830, "ad_valorem_centavos": 280, "gris_centavos": 70, "icms_centavos": 0, "valor_nota_centavos": 35000 },
  "regiao": "Região A", "prazo_dias": 1,
  "volumes": [ { "codigo_barras": "OR634SVJPN-01", "peso_kg": 1.2 }, … ],
  "rastreio_url": "https://orkestria-plataforma.vercel.app/r/OR634SVJPN",
  "etiqueta_url": "${BASE}/pedidos/479580ae-…/etiqueta",
  …
}`}</Codigo>
            </Rota>

            <Rota metodo="POST" caminho="/pedidos/lote">
              <p>Até 100 pedidos de uma vez, no formato <code className="font-mono">{'{ "pedidos": [ … ] }'}</code>. Cada pedido é tratado em separado: os válidos são criados e os outros voltam com o motivo do erro.</p>
              <Codigo>{`{ "criados": 98, "com_erro": 2, "resultados": [ { "indice": 0, "ok": true, "pedido": { … } }, { "indice": 7, "ok": false, "erro": { … } } ] }`}</Codigo>
            </Rota>

            <Rota metodo="GET" caminho="/pedidos">
              <p>Lista seus pedidos, do mais novo para o mais antigo. Filtros opcionais: <strong>status</strong>, <strong>referencia</strong>, <strong>desde</strong> (data ISO) e <strong>limite</strong> (até 200).</p>
            </Rota>

            <Rota metodo="GET" caminho="/pedidos/{id ou código}">
              <p>Um pedido com o histórico completo de status em <strong>eventos</strong>.</p>
            </Rota>

            <Rota metodo="GET" caminho="/pedidos/{id}/etiqueta">
              <p>PDF com uma etiqueta 10 × 15 cm por volume, pronta para impressora térmica. Traz código de barras e QR code de rastreio.</p>
            </Rota>

            <Rota metodo="POST" caminho="/pedidos/{id}/cancelar">
              <p>Cancela o pedido enquanto ele não foi coletado (status <strong>criado</strong> ou <strong>aguardando_coleta</strong>).</p>
            </Rota>

            <Rota metodo="POST" caminho="/coletas">
              <p>Pede a coleta dos pedidos prontos. Sem a lista <strong>pedidos</strong>, entram todos os que estão com status <strong>criado</strong>.</p>
              <Codigo>{`{ "data": "2026-12-18", "janela_inicio": "14:00", "janela_fim": "18:00", "pedidos": ["479580ae-…"] }`}</Codigo>
            </Rota>

            <Rota metodo="GET" caminho="/rastreio/{código}">
              <p>Rastreio público, sem chave. Mostra só o que o destinatário pode ver.</p>
            </Rota>

            <div className="border-t border-line py-8">
              <h3 className="font-semibold text-ink">Status de um pedido</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="tbl">
                  <tbody>
                    {[['criado', 'Pedido recebido, aguardando pedido de coleta'], ['aguardando_coleta', 'Coleta agendada'], ['coletado', 'Pacote retirado no seu endereço'], ['no_hub', 'No centro de distribuição'], ['em_rota', 'Saiu para entrega'], ['entregue', 'Entregue ao destinatário'], ['ocorrencia', 'Algo impediu a entrega; nova tentativa ou contato'], ['devolvido', 'Voltou ao remetente'], ['cancelado', 'Cancelado']].map(([s, d]) => (
                      <tr key={s}><td className="font-mono text-sm">{s}</td><td className="text-ink-soft">{d}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          <section id="webhooks" className="scroll-mt-20 border-t border-line py-8">
            <h2 className="text-2xl font-semibold">Webhooks</h2>
            <p className="mt-3 text-ink-soft">Cadastre uma URL https em <strong className="text-ink">Integração</strong> e receba um POST a cada mudança de status. Eventos: <code className="font-mono text-ink">pedido.criado</code>, <code className="font-mono text-ink">pedido.coletado</code>, <code className="font-mono text-ink">pedido.em_rota</code>, <code className="font-mono text-ink">pedido.entregue</code>, <code className="font-mono text-ink">pedido.ocorrencia</code> e <code className="font-mono text-ink">pedido.cancelado</code>.</p>
            <Codigo>{`POST https://sualoja.com.br/orkestria/webhook
X-Orkestria-Evento: pedido.entregue
X-Orkestria-Envio: 1842
X-Orkestria-Assinatura: sha256=5d41402abc4b2a76…

{ "evento": "pedido.entregue", "id": "479580ae-…", "codigo_rastreio": "OR634SVJPN",
  "referencia": "NF-1001", "status": "entregue", "teste": false,
  "entregue_em": "2026-12-18T15:42:10Z", "ocorrido_em": "2026-12-18T15:42:10Z" }`}</Codigo>
            <p className="mt-4 text-ink-soft">Responda com qualquer status 2xx em até 8 segundos. Se falhar, tentamos de novo em 3, 9, 27 minutos e assim por diante, até 8 vezes. Use <strong className="text-ink">X-Orkestria-Envio</strong> para ignorar um aviso repetido.</p>
            <h3 className="mt-6 font-semibold">Conferir a assinatura</h3>
            <p className="mt-2 text-ink-soft">Calcule o HMAC-SHA256 do corpo exatamente como chegou, usando o segredo mostrado em Integração, e compare com o cabeçalho.</p>
            <Codigo>{`// Node.js (Express)
import crypto from 'node:crypto';

app.post('/orkestria/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  const esperado = 'sha256=' + crypto.createHmac('sha256', process.env.ORKESTRIA_SEGREDO)
    .update(req.body).digest('hex');
  const recebido = req.get('X-Orkestria-Assinatura') ?? '';
  if (recebido.length !== esperado.length ||
      !crypto.timingSafeEqual(Buffer.from(recebido), Buffer.from(esperado))) return res.sendStatus(401);
  const evento = JSON.parse(req.body);
  // atualize o pedido no seu sistema…
  res.sendStatus(200);
});`}</Codigo>
          </section>

          <section id="erros" className="scroll-mt-20 border-t border-line py-8">
            <h2 className="text-2xl font-semibold">Erros</h2>
            <p className="mt-3 text-ink-soft">Erros voltam sempre no mesmo formato, com um código fixo para o seu sistema e uma mensagem para pessoas.</p>
            <Codigo>{`{ "erro": { "codigo": "dados_invalidos", "mensagem": "Há campos inválidos no pedido.",
  "detalhes": ["endereco.cep fora da área de cobertura (capital de SP)"] } }`}</Codigo>
            <div className="mt-4 overflow-x-auto">
              <table className="tbl">
                <tbody>
                  {[['401', 'nao_autenticado, chave_invalida', 'Chave ausente, errada ou revogada'], ['404', 'nao_encontrado', 'Pedido ou rota não existe'], ['409', 'referencia_duplicada, nao_cancelavel', 'Conflito com o estado atual'], ['422', 'dados_invalidos', 'Campos faltando ou fora do permitido'], ['500', 'erro_interno', 'Falha do nosso lado; tente de novo']].map(([s, c, d]) => (
                    <tr key={s}><td className="font-mono">{s}</td><td className="font-mono text-sm">{c}</td><td className="text-ink-soft">{d}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-6 text-ink-soft">Dúvidas na integração: <a className="text-route underline" href="mailto:thiago.manso@orkestriaos.com.br">thiago.manso@orkestriaos.com.br</a> ou WhatsApp <a className="text-route underline" href="https://wa.me/5511988810083">(11) 98881-0083</a>.</p>
          </section>
        </main>
      </div>
    </div>
  );
}
