const PAGE_SIZE = 100;

/** Lê uma listagem paginada da API página a página até a última (menos que PAGE_SIZE itens). */
export async function fetchAllPages<T>(
  fetchApi: <R>(path: string) => Promise<R>,
  path: string,
  pageSize = PAGE_SIZE
): Promise<T[]> {
  const sep = path.includes("?") ? "&" : "?";
  const all: T[] = [];

  for (let pageNumber = 1; ; pageNumber++) {
    const page = await fetchApi<T[]>(
      `${path}${sep}pageNumber=${pageNumber}&pageQuantity=${pageSize}`
    );
    if (!Array.isArray(page)) return all;
    all.push(...page);
    if (page.length < pageSize) return all;
  }
}
