import { createContext, useContext, useEffect, useRef, ReactNode } from 'react';
import { useICRAuth } from './ICRAuthContext';
import { API_BASE } from '../lib/api-config';

/**
 * Tempo real: abre um stream SSE com a API (/api/v1/events). A API manda o nome do recurso que mudou
 * ("repasses", "churches"...) e as telas inscritas via useRealtimeRefresh refazem a própria consulta.
 * O evento nunca carrega dados, então cada tela continua buscando com o login do usuário.
 */
type Listener = (resource: string) => void;
const RealtimeContext = createContext<{ subscribe: (l: Listener) => () => void } | null>(null);

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { token } = useICRAuth();
  const listeners = useRef(new Set<Listener>());
  const emit = (resource: string) => listeners.current.forEach((l) => l(resource));

  useEffect(() => {
    if (!token) return;
    const ctrl = new AbortController();
    let retry = 2000;

    const run = async () => {
      let first = true;
      while (!ctrl.signal.aborted) {
        try {
          const res = await fetch(`${API_BASE}/api/v1/events`, {
            headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
            signal: ctrl.signal,
          });
          if (res.status === 401 || res.status === 403) return; // sessão inválida: o login cuida
          if (!res.ok || !res.body) throw new Error(`events ${res.status}`);
          retry = 2000;
          // reconectou: pode ter perdido eventos, então todas as telas atualizam
          if (!first) emit('*');
          first = false;

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let i: number;
            while ((i = buffer.indexOf('\n\n')) >= 0) {
              const block = buffer.slice(0, i);
              buffer = buffer.slice(i + 2);
              for (const line of block.split('\n')) if (line.startsWith('data: ')) emit(line.slice(6).trim());
            }
          }
        } catch {
          if (ctrl.signal.aborted) return;
        }
        await new Promise((r) => setTimeout(r, retry));
        retry = Math.min(retry * 2, 15000);
      }
    };
    run();
    return () => ctrl.abort();
  }, [token]);

  const subscribeRef = useRef((l: Listener) => {
    listeners.current.add(l);
    return () => { listeners.current.delete(l); };
  });
  return <RealtimeContext.Provider value={{ subscribe: subscribeRef.current }}>{children}</RealtimeContext.Provider>;
}

/** Chama `refresh` (com debounce) quando algum dos recursos mudar na API. Sem recursos = qualquer mudança. */
export function useRealtimeRefresh(resources: string[], refresh: () => void) {
  const ctx = useContext(RealtimeContext);
  const latest = useRef(refresh);
  latest.current = refresh;
  const key = resources.join(',');

  useEffect(() => {
    if (!ctx) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const off = ctx.subscribe((r) => {
      if (resources.length && r !== '*' && !resources.includes(r)) return;
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), 400);
    });
    return () => { off(); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, key]);
}
