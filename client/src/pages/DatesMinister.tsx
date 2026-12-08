import { useEffect, useMemo, useState } from 'react';
import { useRealtimeRefresh } from '../contexts/RealtimeContext';
import { Church as ChurchIcon, CircleAlert as CircleAlertIcon, RefreshCw as RefreshCwIcon } from 'lucide-react';
import ICRLayout from '../components/ICRLayout';
import { useICRApi } from '../hooks/useICRApi';
import { useTheme } from '../contexts/ThemeContext';
import { isPermissionError } from '@/lib/utils';
import { parseDateOnly } from '../lib/date-utils';
import PermissionDeniedError from '../components/PermissionDeniedError';
import { downloadTablePdf } from '../lib/pdf-export';
import { getMinisterRolePrefix } from '../lib/member-roles';

import { fetchAllPages } from '../lib/fetch-all-pages';
interface MinisterBirthday {
  id?: number;
  name: string;
  type: string;
  memberWifeName?: string;
  churchName?: string;
  birthday?: string;
  date?: string;
  weddingDate?: string;
  memberRole?: number;
  memberRoleName?: string;
}

interface DateItem {
  id?: number;
  name: string;
  type: 'birthday' | 'wedding';
  date?: string;
  churchName?: string;
}

type TabType = 'all' | 'birthday' | 'wedding';

const MONTHS = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const TABS: { id: TabType; label: string; type?: string }[] = [
  { id: 'all', label: 'Todas as Datas' },
  { id: 'birthday', label: 'Aniversários', type: 'birthday' },
  { id: 'wedding', label: 'Casamentos', type: 'wedding' },
];

const getDisplayName = (item: MinisterBirthday): string => {
  const prefix = getMinisterRolePrefix(item.memberRole);

  // Se for casamento, mostrar "Pr. Nome e Nome da Esposa" ou "Pb. Nome e Nome da Esposa"
  if ((item.type === 'WEDDING' || item.type === 'wedding') && item.memberWifeName) {
    return `${prefix}${item.name} e ${item.memberWifeName}`;
  }

  return `${prefix}${item.name}`;
};

const getDayOfMonth = (rawDate?: string): number => {
  const date = parseDateOnly(rawDate);
  const day = Number(date.split('-')[2]);
  return Number.isFinite(day) && day >= 1 && day <= 31 ? day : Number.MAX_SAFE_INTEGER;
};

const getDayString = (rawDate?: string): string => {
  const day = getDayOfMonth(rawDate);
  return day === Number.MAX_SAFE_INTEGER ? '—' : String(day).padStart(2, '0');
};

export default function DatasPastores() {
  const { fetchApi } = useICRApi();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [data, setData] = useState<MinisterBirthday[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [activeTab, setActiveTab] = useState<TabType>('all');

  const load = async (month: number, tab: TabType) => {
    setIsLoading(true);
    setError(null);
    try {
      let result: MinisterBirthday[] = [];

      if (tab === 'all') {
        // Carregar todos os tipos
        const [birthdays, weddings] = await Promise.all([
          fetchAllPages<MinisterBirthday>(fetchApi, `/api/ministers/birthdays/month/${month}`).catch(() => []),
          fetchAllPages<MinisterBirthday>(fetchApi, `/api/ministers/weddings/month/${month}`).catch(() => []),
        ]);
        result = [...(Array.isArray(birthdays) ? birthdays : []), ...(Array.isArray(weddings) ? weddings : [])];
      } else if (tab === 'birthday') {
        const response = await fetchAllPages<MinisterBirthday>(fetchApi, `/api/ministers/birthdays/month/${month}`);
        result = Array.isArray(response) ? response : [];
      } else if (tab === 'wedding') {
        const response = await fetchAllPages<MinisterBirthday>(fetchApi, `/api/ministers/weddings/month/${month}`);
        result = Array.isArray(response) ? response : [];
      }

      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar datas');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    load(selectedMonth, activeTab);
  }, [selectedMonth, activeTab]);

  useRealtimeRefresh(['ministers'], () => { void load(selectedMonth, activeTab); });

  const displayItems = useMemo<DateItem[]>(() => data
    .map((item) => ({
      id: item.id,
      name: getDisplayName(item),
      type: (item.type.toLowerCase() === 'wedding' ? 'wedding' : 'birthday') as DateItem['type'],
      date: item.birthday || item.weddingDate || item.date,
      churchName: item.churchName,
    }))
    .sort((a, b) => getDayOfMonth(a.date) - getDayOfMonth(b.date)), [data]);

  const handleDownloadPdf = () => {
    const activeTabLabel = TABS.find((tab) => tab.id === activeTab)?.label ?? '';
    downloadTablePdf({
      fileName: `datas-ministros-${MONTHS[selectedMonth - 1].toLowerCase()}.pdf`,
      title: 'Datas de Pastores e Presbíteros',
      subtitle: `${activeTabLabel} - ${MONTHS[selectedMonth - 1]}`,
      columns: [
        { header: 'Nome', widthFraction: 0.4, align: 'left' },
        { header: 'Igreja', widthFraction: 0.35, align: 'left' },
        { header: 'Dia', widthFraction: 0.1, align: 'center' },
        { header: 'Tipo', widthFraction: 0.15, align: 'center' },
      ],
      rows: displayItems.map((item) => [
        item.name,
        item.churchName || '—',
        getDayString(item.date),
        item.type === 'birthday' ? 'Aniversário' : 'Casamento',
      ]),
    });
  };

  const getTypeLabel = (type: string) => {
    const types: Record<string, string> = {
      'BIRTHDAY': 'Aniversário',
      'birthday': 'Aniversário',
      'WEDDING': 'Casamento',
      'wedding': 'Casamento',
    };
    return types[type] || type;
  };

  const getTypeColor = (type: string) => {
    const types: Record<string, string> = {
      'BIRTHDAY': 'bg-blue-500/20 text-blue-400',
      'birthday': 'bg-blue-500/20 text-blue-400',
      'WEDDING': 'bg-pink-500/20 text-pink-400',
      'wedding': 'bg-pink-500/20 text-pink-400',
    };
    return types[type] || 'bg-gray-500/20 text-gray-400';
  };

  if (error && !isLoading) {
    if (isPermissionError(new Error(error))) {
      return (
        <ICRLayout title="Datas de Pastores">
          <PermissionDeniedError message={error} />
        </ICRLayout>
      );
    }
    return (
      <ICRLayout title="Datas de Pastores">
        <div className="flex items-center justify-center h-64">
          <div className="flex flex-col items-center gap-3 text-center">
            <CircleAlertIcon aria-hidden className="size-10 text-destructive" />
            <p className="text-muted-foreground">{error}</p>
          </div>
        </div>
      </ICRLayout>
    );
  }

  return (
    <ICRLayout title="Datas de Pastores">
      {/* Seletor de Mês */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <label className="text-foreground/80 text-sm">Mês:</label>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(Number(e.target.value))}
            className={`${isLight ? 'bg-card border-border text-foreground' : 'bg-card border-input text-foreground'} border rounded-lg px-4 py-2 focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40`}
          >
            {MONTHS.map((month, idx) => (
              <option key={idx} value={idx + 1}>
                {month}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={displayItems.length === 0}
          className="rounded-xl bg-primary px-4 py-2 text-sm text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
        >
          Baixar PDF
        </button>
      </div>

      {/* Abas */}
      <div className="mb-6 flex gap-0 border-b border-input">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-6 py-3 font-semibold transition-all ${ activeTab === tab.id
              ? 'text-brand border-b-2 border-primary'
              : `${isLight ? 'text-muted-foreground hover:text-brand' : 'text-muted-foreground hover:text-foreground/80'}`
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Conteúdo */}
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div role="status" className="flex flex-col items-center gap-3">
            <RefreshCwIcon aria-hidden className="size-6 animate-spin motion-reduce:animate-none text-brand" />
            <p className="text-muted-foreground">Carregando datas…</p>
          </div>
        </div>
      ) : displayItems.length === 0 ? (
        <div className="flex items-center justify-center h-64">
          <p className="text-muted-foreground">Nenhuma data encontrada para {MONTHS[selectedMonth - 1]}</p>
        </div>
      ) : (
        <>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-input">
                <th className="px-4 py-3 text-left text-sm font-semibold text-foreground/80">Nome</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-foreground/80">Igreja</th>
                <th className="px-4 py-3 text-center text-sm font-semibold text-foreground/80">Dia</th>
                <th className="px-4 py-3 text-center text-sm font-semibold text-foreground/80">Tipo</th>
              </tr>
            </thead>
            <tbody>
              {displayItems.map((item, idx) => (
                <tr
                  key={`${item.type}-${item.id ?? idx}`}
                  className={`border-b transition-colors ${
                    item.type === 'birthday'
                      ? isLight ? 'border-border hover:bg-muted' : 'border-border hover:bg-muted'
                      : isLight ? 'border-border bg-[#fdf1f7]' : 'border-border bg-pink-500/5'
                  }`}
                >
                  <td className="px-4 py-3 font-medium text-foreground">{item.name}</td>
                  <td className="px-4 py-3 text-sm text-foreground/80">{item.churchName || '—'}</td>
                  <td className="px-4 py-3 text-center text-lg font-semibold text-brand">{getDayString(item.date)}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`inline-block rounded-full px-3 py-1 text-xs font-medium ${
                      item.type === 'birthday'
                        ? isLight ? 'bg-[#d9eaff] text-[#225d98]' : 'bg-blue-500/30 text-blue-200'
                        : isLight ? 'bg-[#f8dbe9] text-[#8f2f63]' : 'bg-pink-500/30 text-pink-200'
                    }`}>
                      {item.type === 'birthday' ? 'Aniversário' : 'Casamento'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="hidden">
          {data.map((item, idx) => (
            <div key={idx} className="bg-card rounded-lg p-4 border border-border hover:border-ring transition-colors">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-foreground font-semibold">{getDisplayName(item)}</h3>
                    <span className={`text-xs px-2 py-1 rounded ${getTypeColor(item.type)}`}>
                      {getTypeLabel(item.type)}
                    </span>
                  </div>
                  {item.memberWifeName && (item.type === 'BIRTHDAY' || item.type === 'birthday') && (
                    <p className="text-muted-foreground text-sm">Esposa: {item.memberWifeName}</p>
                  )}
                  <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                    <ChurchIcon aria-hidden className="size-5" />
                    {item.churchName || 'Igreja não informada'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-brand font-medium">
                    {getDayString(item.birthday || item.weddingDate || item.date)}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
        </>
      )}
    </ICRLayout>
  );
}
