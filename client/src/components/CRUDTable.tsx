import { useEffect, useMemo, useState, ReactNode } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, Eye, Inbox, Pencil, Plus, RefreshCw, Search, Trash2, Users, X, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { isPermissionError } from '@/lib/utils';
import PermissionDeniedError from './PermissionDeniedError';

export interface Column<T> {
  key: keyof T | string;
  label: string;
  render?: (item: T) => ReactNode;
  sortable?: boolean;
}

interface CRUDTableProps<T extends { id: number }> {
  title: string;
  data: T[];
  columns: Column<T>[];
  isLoading?: boolean;
  error?: string | null;
  onAdd?: () => void;
  onView?: (item: T) => void;
  viewLabel?: string;
  viewIcon?: string;
  onEdit?: (item: T) => void;
  onDelete?: (item: T) => void;
  onRefresh?: () => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  onSearch?: (searchTerm: string) => void;
  emptyMessage?: string;
  addLabel?: string;
  pagination?: boolean;
  pageSize?: number;
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  topContent?: ReactNode;
  serverPagination?: {
    currentPage: number;
    pageSize: number;
    hasNextPage: boolean;
    onPageChange: (page: number) => void;
    onPageSizeChange: (size: number) => void;
    pageSizeOptions?: number[];
  };
}

// Páginas antigas passam nomes de Material Icons em viewIcon; mapeamos para lucide.
const VIEW_ICONS: Record<string, LucideIcon> = { visibility: Eye, groups: Users };

const pagerSelectClass =
  'h-9 rounded-md border border-input bg-background px-2.5 text-sm text-foreground disabled:opacity-50 pointer-coarse:h-11';

function PagerButton({ className = '', ...props }: React.ComponentProps<'button'>) {
  return (
    <Button type="button" variant="outline" size="sm" className={className} {...props} />
  );
}

export default function CRUDTable<T extends { id: number }>({
  title,
  data,
  columns,
  isLoading,
  error,
  onAdd,
  onView,
  viewLabel = 'Ver',
  viewIcon = 'visibility',
  onEdit,
  onDelete,
  onRefresh,
  searchable = true,
  searchPlaceholder = 'Buscar...',
  onSearch,
  emptyMessage = 'Nenhum registro encontrado',
  addLabel = 'Adicionar',
  pagination = false,
  pageSize = 10,
  onPageSizeChange,
  pageSizeOptions,
  topContent,
  serverPagination,
}: CRUDTableProps<T>) {
  const [search, setSearch] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<T | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  // When onSearch callback exists, don't filter locally - search is done server-side
  const filteredData = !onSearch && searchable && search
    ? data.filter((item) =>
        Object.values(item as Record<string, unknown>).some((val) =>
          String(val).toLowerCase().includes(search.toLowerCase())
        )
      )
    : data;

  const totalPages = useMemo(() => {
    if (!pagination) return 1;
    return Math.max(1, Math.ceil(filteredData.length / pageSize));
  }, [filteredData.length, pageSize, pagination]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, data]);

  useEffect(() => {
    if (!pagination) return;
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, pagination, totalPages]);

  const paginatedData = useMemo(() => {
    if (!pagination) return filteredData;

    const startIndex = (currentPage - 1) * pageSize;
    return filteredData.slice(startIndex, startIndex + pageSize);
  }, [currentPage, filteredData, pageSize, pagination]);

  const showingStart = paginatedData.length === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const showingEnd = paginatedData.length === 0
    ? 0
    : Math.min((currentPage - 1) * pageSize + paginatedData.length, filteredData.length);
  const isServerPagination = Boolean(serverPagination);
  const localPageSizeOptions = useMemo(() => {
    const options = pageSizeOptions ?? [10, 25, 50, 100];
    const uniqueSorted = Array.from(new Set(options))
      .filter((size) => size > 0 && size <= 100)
      .sort((a, b) => a - b);

    if (pageSize <= 100 && !uniqueSorted.includes(pageSize)) {
      uniqueSorted.push(pageSize);
      uniqueSorted.sort((a, b) => a - b);
    }

    return uniqueSorted;
  }, [pageSize, pageSizeOptions]);
  const serverPageSizeOptions = useMemo(() => {
    const options = serverPagination?.pageSizeOptions ?? [10, 25, 50, 100];
    const uniqueSorted = Array.from(new Set(options))
      .filter((size) => size > 0 && size <= 100)
      .sort((a, b) => a - b);

    if (
      serverPagination?.pageSize &&
      serverPagination.pageSize <= 100 &&
      !uniqueSorted.includes(serverPagination.pageSize)
    ) {
      uniqueSorted.push(serverPagination.pageSize);
      uniqueSorted.sort((a, b) => a - b);
    }

    return uniqueSorted;
  }, [serverPagination?.pageSize, serverPagination?.pageSizeOptions]);

  const serverShowingStart = data.length === 0 || !serverPagination
    ? 0
    : (serverPagination.currentPage - 1) * serverPagination.pageSize + 1;
  const serverShowingEnd = data.length === 0 || !serverPagination
    ? 0
    : serverShowingStart + data.length - 1;
  const showPaginationControls = (pagination && filteredData.length > 0) || isServerPagination;

  const handleDelete = async (item: T) => {
    if (onDelete) {
      try {
        await onDelete(item);
        setDeleteConfirm(null);
        toast.success('Registro excluído com sucesso');
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Erro ao excluir');
      }
    }
  };

  const getCellValue = (item: T, col: Column<T>): ReactNode => {
    if (col.render) return col.render(item);
    const keys = String(col.key).split('.');
    let val: unknown = item;
    for (const k of keys) {
      val = (val as Record<string, unknown>)?.[k];
    }
    if (val === null || val === undefined) return '-';
    return String(val);
  };

  const renderPaginationControls = (wrapperClassName: string) => {
    if (isServerPagination && serverPagination) {
      return (
        <div className={wrapperClassName}>
          <p className="text-sm text-muted-foreground tabular-nums">
            Mostrando {serverShowingStart}–{serverShowingEnd} · Página {serverPagination.currentPage}
          </p>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <label htmlFor="crud-page-size-server" className="text-sm text-muted-foreground">Itens por página</label>
            <select
              id="crud-page-size-server"
              value={serverPagination.pageSize}
              onChange={(e) => serverPagination.onPageSizeChange(Number(e.target.value))}
              className={pagerSelectClass}
            >
              {serverPageSizeOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
            <PagerButton
              onClick={() => serverPagination.onPageChange(Math.max(1, serverPagination.currentPage - 1))}
              disabled={serverPagination.currentPage === 1}
            >
              Anterior
            </PagerButton>
            <PagerButton
              onClick={() => serverPagination.onPageChange(serverPagination.currentPage + 1)}
              disabled={!serverPagination.hasNextPage}
            >
              Próxima
            </PagerButton>
          </div>
        </div>
      );
    }

    return (
      <div className={wrapperClassName}>
        <p className="text-sm text-muted-foreground tabular-nums">
          Mostrando {showingStart}–{showingEnd} de {filteredData.length}
        </p>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <label htmlFor="crud-page-size" className="text-sm text-muted-foreground">Itens por página</label>
          <select
            id="crud-page-size"
            value={pageSize}
            onChange={(e) => {
              const nextSize = Number(e.target.value);
              if (onPageSizeChange) {
                onPageSizeChange(nextSize);
              }
              setCurrentPage(1);
            }}
            disabled={!onPageSizeChange}
            className={pagerSelectClass}
          >
            {localPageSizeOptions.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
          <PagerButton
            onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
            disabled={currentPage === 1}
          >
            Anterior
          </PagerButton>
          <span className="text-sm text-muted-foreground min-w-[6.5rem] text-center tabular-nums">
            Página {currentPage} de {totalPages}
          </span>
          <PagerButton
            onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
            disabled={currentPage >= totalPages}
          >
            Próxima
          </PagerButton>
        </div>
      </div>
    );
  };

  const hasActions = Boolean(onView || onEdit || onDelete);
  const ViewIcon = VIEW_ICONS[viewIcon] ?? Eye;
  const actionBtn =
    'grid size-9 place-items-center rounded-md text-muted-foreground transition-colors pointer-coarse:size-11 [&_svg]:size-[18px]';
  const hasSearch = search.length > 0;

  const clearSearch = () => {
    setSearch('');
    onSearch?.('');
  };

  return (
    <div>
      {/* Barra superior fixa: filtros, busca e ação principal */}
      <div className="sticky top-0 z-30 -mx-2 sm:-mx-4 lg:-mx-6 px-2 sm:px-4 lg:px-6 pt-2 sm:pt-3 lg:pt-4 mb-4 bg-background/95 border-b border-border">
        {topContent && <div className="mb-3">{topContent}</div>}

        <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {searchable && (
              <div className="relative">
                <Search aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (onSearch) {
                      onSearch(e.target.value);
                    }
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={`Buscar em ${title}`}
                  className="h-9 w-full sm:w-72 rounded-md border border-input bg-card pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40 pointer-coarse:h-11"
                />
                {hasSearch && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Limpar busca"
                    className="absolute right-1 top-1/2 -translate-y-1/2 grid size-7 place-items-center rounded text-muted-foreground hover:text-foreground"
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                )}
              </div>
            )}
            {onRefresh && (
              <Button type="button" variant="ghost" size="sm" onClick={onRefresh} className="text-muted-foreground">
                <RefreshCw aria-hidden />
                Atualizar
              </Button>
            )}
          </div>
          {onAdd && (
            <Button type="button" onClick={onAdd}>
              <Plus aria-hidden />
              {addLabel}
            </Button>
          )}
        </div>

        {showPaginationControls && renderPaginationControls('mb-3 flex items-center justify-between gap-3 flex-wrap')}
      </div>

      {/* Tabela */}
      <div className="bg-card border border-border rounded-xl overflow-hidden" aria-busy={isLoading || undefined}>
        {isLoading ? (
          <div role="status" aria-label="Carregando registros" className="divide-y divide-border">
            {Array.from({ length: 6 }).map((_, row) => (
              <div key={row} className="flex items-center gap-6 px-4 py-4">
                {columns.slice(0, 5).map((col, i) => (
                  <Skeleton key={String(col.key)} className={`h-4 ${i === 0 ? 'w-40' : 'w-24'} max-w-full`} />
                ))}
              </div>
            ))}
            <span className="sr-only">Carregando registros…</span>
          </div>
        ) : error ? (
          isPermissionError(new Error(error)) ? (
            <PermissionDeniedError message={error} compact={true} />
          ) : (
            <div role="alert" className="flex flex-col items-center gap-3 px-6 py-14 text-center">
              <AlertTriangle aria-hidden className="size-8 text-destructive" />
              <div>
                <p className="font-semibold text-foreground">Não foi possível carregar os dados</p>
                <p className="mt-1 text-sm text-muted-foreground max-w-md">{error}</p>
              </div>
              {onRefresh && (
                <Button type="button" variant="outline" size="sm" onClick={onRefresh}>
                  <RefreshCw aria-hidden />
                  Tentar novamente
                </Button>
              )}
            </div>
          )
        ) : filteredData.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <Inbox aria-hidden className="size-8 text-muted-foreground" />
            <div>
              <p className="font-semibold text-foreground">{emptyMessage}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {hasSearch
                  ? 'Nenhum resultado para essa busca. Revise o termo ou limpe a busca.'
                  : 'Quando houver registros, eles aparecerão aqui.'}
              </p>
            </div>
            {hasSearch ? (
              <Button type="button" variant="outline" size="sm" onClick={clearSearch}>Limpar busca</Button>
            ) : (
              onAdd && (
                <Button type="button" size="sm" onClick={onAdd}>
                  <Plus aria-hidden />
                  {addLabel}
                </Button>
              )
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <caption className="sr-only">{title}</caption>
              <thead>
                <tr className="border-b border-border bg-muted/60">
                  {columns.map((col) => (
                    <th
                      key={String(col.key)}
                      scope="col"
                      className="text-left px-4 py-3 text-xs font-semibold text-muted-foreground whitespace-nowrap"
                    >
                      {col.label}
                    </th>
                  ))}
                  {hasActions && (
                    <th scope="col" className="text-right px-4 py-3 text-xs font-semibold text-muted-foreground">
                      Ações
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {paginatedData.map((item) => (
                  <tr
                    key={item.id}
                    className="group border-b border-border last:border-b-0 transition-colors hover:bg-muted"
                  >
                    {columns.map((col) => (
                      <td key={String(col.key)} className="px-4 py-3 text-foreground align-middle">
                        {getCellValue(item, col)}
                      </td>
                    ))}
                    {hasActions && (
                      <td className="sticky right-0 bg-card group-hover:bg-muted px-2 py-2 text-right transition-colors">
                        <div className="flex items-center justify-end gap-0.5">
                          {onView && (
                            <button
                              type="button"
                              onClick={() => onView(item)}
                              className={`${actionBtn} hover:bg-accent hover:text-brand`}
                              title={viewLabel}
                              aria-label={viewLabel}
                            >
                              <ViewIcon aria-hidden />
                            </button>
                          )}
                          {onEdit && (
                            <button
                              type="button"
                              onClick={() => onEdit(item)}
                              className={`${actionBtn} hover:bg-accent hover:text-brand`}
                              title="Editar"
                              aria-label="Editar"
                            >
                              <Pencil aria-hidden />
                            </button>
                          )}
                          {onDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirm(item)}
                              className={`${actionBtn} hover:bg-destructive/10 hover:text-destructive`}
                              title="Excluir"
                              aria-label="Excluir"
                            >
                              <Trash2 aria-hidden />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showPaginationControls && renderPaginationControls('mt-4 flex items-center justify-between gap-3 flex-wrap')}

      {/* Confirmação de exclusão */}
      <AlertDialog open={deleteConfirm !== null} onOpenChange={(open) => { if (!open) setDeleteConfirm(null); }}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este registro?</AlertDialogTitle>
            <AlertDialogDescription>
              O registro será removido de {title.toLowerCase()} e não poderá ser recuperado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteConfirm(null)}>
              Manter registro
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => deleteConfirm && handleDelete(deleteConfirm)}
            >
              <Trash2 aria-hidden />
              Excluir
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
