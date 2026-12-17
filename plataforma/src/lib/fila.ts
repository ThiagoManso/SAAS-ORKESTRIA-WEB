// Fila de registros do motorista: tudo é gravado primeiro no celular (IndexedDB) e enviado quando houver internet.
// Cada registro tem um id próprio; o banco ignora repetições, então reenviar é seguro.
import { supabase } from './supabase';

export type Arquivo = { caminho: string; blob: Blob };
export type Acao = {
  id: string; tipo: 'coleta' | 'entrega' | 'ocorrencia'; parada: string; rota: string;
  rpc: string; args: Record<string, unknown>; arquivos: Arquivo[]; criado: number; erro?: string;
};

const BANCO = 'orkestria-motorista', LOJA = 'fila';
const abrir = () => new Promise<IDBDatabase>((ok, falha) => {
  const r = indexedDB.open(BANCO, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(LOJA, { keyPath: 'id' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => falha(r.error);
});
async function tx<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await abrir();
  return new Promise((ok, falha) => {
    const t = db.transaction(LOJA, modo); const req = f(t.objectStore(LOJA));
    req.onsuccess = () => ok(req.result); req.onerror = () => falha(req.error);
  });
}

export const listarFila = () => tx<Acao[]>('readonly', s => s.getAll() as IDBRequest<Acao[]>).then(l => l.sort((a, b) => a.criado - b.criado));
const salvar = (a: Acao) => tx('readwrite', s => s.put(a));
export const removerDaFila = (id: string) => tx('readwrite', s => s.delete(id));

const ouvintes = new Set<() => void>();
export const aoMudarFila = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
const avisar = () => ouvintes.forEach(f => f());

export async function enfileirar(a: Omit<Acao, 'criado'>) {
  await salvar({ ...a, criado: Date.now() });
  avisar();
  void processarFila();
}

let rodando = false;
export async function processarFila() {
  if (rodando || !navigator.onLine) return;
  rodando = true;
  try {
    for (const a of await listarFila()) {
      if (a.erro) continue;
      try {
        for (const arq of a.arquivos) {
          const up = await supabase.storage.from('comprovantes').upload(arq.caminho, arq.blob, { contentType: arq.blob.type });
          if (up.error && !/exists|duplicate|409/i.test(up.error.message)) throw Object.assign(new Error(up.error.message), { rede: true });
        }
        const { error } = await supabase.rpc(a.rpc, a.args);
        if (error) {
          // Erro de regra (ex.: parada já encerrada pela torre) não se resolve reenviando: fica marcado para o motorista ver.
          if (error.code === 'P0001' || error.code === '42501') { await salvar({ ...a, erro: error.message }); avisar(); continue; }
          throw Object.assign(new Error(error.message), { rede: true });
        }
        await removerDaFila(a.id); avisar();
      } catch {
        break; // sem conexão boa: tenta de novo mais tarde, na mesma ordem
      }
    }
  } finally { rodando = false; }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => void processarFila());
  setInterval(() => void processarFila(), 20000);
}
