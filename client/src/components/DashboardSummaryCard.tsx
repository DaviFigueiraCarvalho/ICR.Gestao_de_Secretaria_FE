import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

type DashboardSummaryCardProps = {
  title: string;
  data: unknown;
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  columns?: 1 | 2 | 3;
  className?: string;
};

type DashboardSummaryItem = {
  label: string;
  value: number | string;
};

function formatNumber(value: number): string {
  return new Intl.NumberFormat('pt-BR').format(value);
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;

  if (typeof value === 'string') {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function getItemLabel(row: Record<string, unknown>, index: number): string {
  const label =
    row.name ??
    row.className ??
    row.roleName ??
    row.title ??
    row.label ??
    row.description;

  if (typeof label === 'string' && label.trim()) return label.trim();
  if (typeof label === 'number' && Number.isFinite(label)) return String(label);

  return `Item ${index + 1}`;
}

function getItemValue(row: Record<string, unknown>): number | string {
  const value =
    row.count ??
    row.total ??
    row.value ??
    row.quantity ??
    row.items;

  const numericValue = toNumber(value);
  return numericValue !== null ? numericValue : (typeof value === 'string' && value.trim() ? value.trim() : 0);
}

function resolveItems(data: unknown): DashboardSummaryItem[] {
  if (!Array.isArray(data)) return [];

  return data.map((item, index) => {
    if (!item || typeof item !== 'object') {
      return { label: `Item ${index + 1}`, value: 0 };
    }

    const row = item as Record<string, unknown>;
    return {
      label: getItemLabel(row, index),
      value: getItemValue(row),
    };
  });
}

export default function DashboardSummaryCard({
  title,
  data,
  loading = false,
  error = null,
  emptyMessage = 'Sem dados para esta visão',
  columns = 1,
  className = '',
}: DashboardSummaryCardProps) {
  const items = resolveItems(data);
  const directValue = Array.isArray(data) ? null : toNumber(data);
  const hasItemList = items.length > 0;

  const gridCols = columns === 2 ? "md:grid-cols-2" : columns === 3 ? "md:grid-cols-3" : "grid-cols-1";

  return (
    <Card className={cn("gap-4 overflow-hidden", className)}>
      <CardHeader className="px-5">
        <CardTitle className="text-base text-foreground">{title}</CardTitle>
      </CardHeader>
      <CardContent className="px-5">
        {loading ? (
          <div role="status" aria-label={`Carregando ${title}`} className="space-y-3">
            <Skeleton className="h-10 w-28" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-4/5" />
            <span className="sr-only">Carregando…</span>
          </div>
        ) : error ? (
          <div role="alert" className="space-y-1">
            <div className="text-3xl font-semibold leading-none text-muted-foreground" aria-hidden>—</div>
            <p className="text-sm text-muted-foreground">
              Não foi possível carregar esta visão. {error}
            </p>
          </div>
        ) : hasItemList ? (
          <>
            <ul className={cn("grid gap-x-8", gridCols)}>
              {items.map((item) => (
                <li
                  key={item.label}
                  className="flex items-baseline justify-between gap-3 border-b border-border py-2.5 last:border-b-0"
                >
                  <span className="text-sm text-foreground truncate">{item.label}</span>
                  <span className="shrink-0 text-base font-semibold text-foreground tabular-nums">
                    {typeof item.value === "number" ? formatNumber(item.value) : item.value}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Quantidade de cada categoria nesta visão</p>
          </>
        ) : directValue === null ? (
          <div className="space-y-1">
            <div className="text-3xl font-semibold leading-none text-muted-foreground" aria-hidden>—</div>
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
          </div>
        ) : (
          <div className="space-y-1">
            <div className="text-4xl font-semibold leading-none tracking-tight text-foreground tabular-nums">
              {formatNumber(directValue)}
            </div>
            <p className="text-sm text-muted-foreground">Atualizado conforme a visão selecionada</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
