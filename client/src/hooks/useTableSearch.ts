import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { fetchAllPages } from '../lib/fetch-all-pages';
import { searchParamFor } from '../lib/paginated-list-query';

/**
 * Busca de tabela feita na API (ignora acento e tolera erro de digitação).
 * Devolve null sem termo: a tela mostra a lista completa que já tem.
 * Mudou `reloadKey` (a lista foi recarregada), a busca é refeita.
 */
export function useTableSearch<T>(
  fetchApi: <R>(path: string) => Promise<R>,
  path: string,
  reloadKey: unknown,
) {
  const [term, setTerm] = useState('');
  const [matches, setMatches] = useState<T[] | null>(null);

  useEffect(() => {
    const search = term.trim();
    if (!search) {
      setMatches(null);
      return;
    }

    let outdated = false;
    const timeout = window.setTimeout(async () => {
      try {
        const result = await fetchAllPages<T>(fetchApi, `${path}?${new URLSearchParams({ [searchParamFor(path)]: search })}`);
        if (!outdated) setMatches(result);
      } catch (err) {
        if (!outdated) toast.error(err instanceof Error ? err.message : 'Erro ao buscar');
      }
    }, 300);

    return () => {
      outdated = true;
      window.clearTimeout(timeout);
    };
  }, [fetchApi, path, term, reloadKey]);

  return { matches, setTerm };
}
