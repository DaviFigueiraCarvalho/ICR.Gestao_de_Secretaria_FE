/** Busca e filtro do front num lugar só: o que roda no navegador e o que vai para a API. */
import { buildPaginatedListEndpoint } from "./paginated-list-query";

export const SELECT_PAGE_SIZE = 10;

/** Sem acento, sem caixa e sem espaço nas pontas: "  JOÃO " vira "joao". */
export const normalizeText = (value: unknown): string =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Algum dos campos contém o termo? Termo vazio aceita tudo. */
export const matchesSearch = (query: string, ...fields: unknown[]): boolean => {
  const term = normalizeText(query);
  return !term || fields.some(field => normalizeText(field).includes(term));
};

/** Página de um seletor cujas opções já estão no navegador. */
export const searchLocalPage = <T extends { name: string }>(items: T[], page: number, query: string): T[] =>
  items
    .filter(item => matchesSearch(query, item.name))
    .slice((page - 1) * SELECT_PAGE_SIZE, page * SELECT_PAGE_SIZE);

/** Página de um seletor buscada na API (que também tolera erro de digitação). */
export async function searchPage<T>(
  fetchApi: <R>(path: string) => Promise<R>,
  path: string,
  page: number,
  query: string,
  filters?: Record<string, number | undefined>
): Promise<T[]> {
  const result = await fetchApi<T[]>(
    buildPaginatedListEndpoint(path, {
      pageNumber: page,
      pageQuantity: SELECT_PAGE_SIZE,
      querySearch: query,
      filters,
    })
  );
  return Array.isArray(result) ? result : [];
}

/** Junta os resultados novos ao que a tela já carregou, sem repetir id. */
export const mergeById = <T extends { id: number }>(previous: T[], next: T[]): T[] =>
  Array.from(new Map([...previous, ...next].map(item => [item.id, item])).values());
