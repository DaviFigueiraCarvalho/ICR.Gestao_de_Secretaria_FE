import { useEffect } from 'react';
import { CircleAlert as CircleAlertIcon, Filter as FilterIcon, LayoutDashboard as LayoutDashboardIcon, RefreshCw as RefreshCwIcon } from 'lucide-react';
import ICRLayout from '../components/ICRLayout';
import DashboardSummaryCard from '../components/DashboardSummaryCard';
import SmartSelect, { SmartSelectOption } from '../components/SmartSelect';
import PermissionDeniedError from '../components/PermissionDeniedError';
import { Badge } from '@/components/ui/badge';
import { useTheme } from '../contexts/ThemeContext';
import { isPermissionError } from '@/lib/utils';
import { useDashboardScope } from '../hooks/useDashboardScope';

interface DashboardSection {
  title: string;
  scopes: Array<'national' | 'federation' | 'area' | 'church'>;
  cards: Array<{ label: string; value: number | string }>;
}

const formatNumber = (value: number | string): string => {
  if (typeof value === 'number') {
    return new Intl.NumberFormat('pt-BR').format(value);
  }

  return value;
};

export default function Home() {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const {
    scopeLevel,
    selectedScopeType,
    setSelectedScopeType,
    selectedFederationId,
    setSelectedFederationId,
    selectedChurchId,
    setSelectedChurchId,
    federationOptions,
    churchOptions,
    scopeOptions,
    dashboard,
    classesData,
    rolesData,
    selectedScopeLabel,
    scopeNote,
    isViewReady,
    isLoading,
    userChurchId,
    userFederationId,
  } = useDashboardScope();

  // Temporary debug logs - remove after investigation
  console.log('🏠 [Home] scopeLevel:', scopeLevel);
  console.log('🏠 [Home] selectedScopeType:', selectedScopeType);
  console.log('🏠 [Home] selectedChurchId:', selectedChurchId);
  console.log('🏠 [Home] dashboard data:', dashboard.data);
  console.log('🏠 [Home] dashboard keys:', dashboard.data ? Object.keys(dashboard.data) : []);

  const currentDashboard = dashboard.data;

  useEffect(() => {
    // Only apply fallbacks for non-local users
    // Local users should use the churchId/federationId from user context (set by useDashboardScope)
    if (scopeLevel === 'local') return;

    if (selectedScopeType === 'church') {
      if (typeof selectedChurchId !== 'number') {
        setSelectedChurchId(userChurchId ?? churchOptions[0]?.id);
      }
      return;
    }

    if (typeof selectedFederationId === 'number') return;

    const fallbackFederationId = userFederationId ?? federationOptions[0]?.id;
    if (typeof fallbackFederationId === 'number') {
      setSelectedFederationId(fallbackFederationId);
    }
  }, [
    churchOptions,
    federationOptions,
    scopeLevel,
    selectedChurchId,
    selectedFederationId,
    selectedScopeType,
    setSelectedChurchId,
    setSelectedFederationId,
    userChurchId,
    userFederationId,
  ]);

  const handleScopeTypeChange = (value: string) => {
    const nextScopeType = value as 'national' | 'federation' | 'area' | 'church';
    setSelectedScopeType(nextScopeType);

    if (nextScopeType === 'national') {
      setSelectedFederationId(undefined);
      setSelectedChurchId(undefined);
      return;
    }

    if (nextScopeType === 'church') {
      setSelectedFederationId(undefined);
      // Sempre prioriza a igreja vinculada ao usuário autenticado.
      if (typeof userChurchId === 'number') {
        setSelectedChurchId(userChurchId);
      } else {
        setSelectedChurchId(churchOptions[0]?.id);
      }
      return;
    }

    setSelectedFederationId(userFederationId ?? federationOptions[0]?.id);
    setSelectedChurchId(undefined);
  };

  const handleContextFilterChange = (value: string) => {
    const nextId = value ? Number(value) : undefined;

    if (selectedScopeType === 'church') {
      const nextChurchId = Number.isFinite(nextId ?? Number.NaN) ? nextId : undefined;
      setSelectedChurchId(nextChurchId);
      return;
    }

    const nextFederationId = Number.isFinite(nextId ?? Number.NaN) ? nextId : undefined;
    setSelectedFederationId(nextFederationId);
    setSelectedChurchId(undefined);
  };

  const sections: DashboardSection[] = [
    {
      scopes: ['national'],
      title: 'Areas, Igrejas e Comunidades Missionárias',
      cards: [
        { label: 'Total de Áreas', value: currentDashboard?.totalFederations ?? 0 },
        { label: 'Igrejas', value: currentDashboard?.totalChurches ?? 0 },
        { label: 'Comunidades Missionárias', value: currentDashboard?.totalMissionaryCommunities ?? 0 },
      ],
    },
    {
      scopes: ['federation', 'area'],
      title: 'Igrejas e Comunidades Missionárias por Área',
      cards: [
        { label: 'Igrejas', value: currentDashboard?.totalChurches ?? 0 },
        { label: 'Comunidades Missionárias', value: currentDashboard?.totalMissionaryCommunities ?? 0 },
      ],
    },
    {
      scopes: ['national'],
      title: 'Familias Células e Membros Totais',
      cards: [
        { label: 'Famílias', value: currentDashboard?.totalFamilies ?? 0 },
        { label: 'Células', value: currentDashboard?.totalCells ?? 0 },
        { label: 'Membros', value: currentDashboard?.totalMembers ?? 0 },
      ],
    },
    {
      scopes: ['federation', 'area'],
      title: 'Familias Células e Membros Por Área',
      cards: [
        { label: 'Famílias', value: currentDashboard?.totalFamilies ?? 0 },
        { label: 'Células', value: currentDashboard?.totalCells ?? 0 },
        { label: 'Membros', value: currentDashboard?.totalMembers ?? 0 },
      ],
    },
    {
      scopes: ['church'],
      title: 'Familias Células e Membros Locais',
      cards: [
        { 
          label: 'Famílias', 
          value: currentDashboard?.localFamilies ?? currentDashboard?.totalFamilies ?? 0 
        },
        { 
          label: 'Células', 
          value: currentDashboard?.localCells ?? currentDashboard?.totalCells ?? 0 
        },
        { 
          label: 'Membros', 
          value: currentDashboard?.localMembers ?? currentDashboard?.totalMembers ?? 0 
        },
      ],
    },
  ];

  const visibleSections = sections.filter((section) => section.scopes.includes(selectedScopeType));
  const hasLoadedContent = Boolean(currentDashboard || classesData.data || rolesData.data);

  if (isLoading && !hasLoadedContent) {
    return (
      <ICRLayout>
        <div className="flex items-center justify-center h-64">
          <div role="status" className="flex flex-col items-center gap-3">
            <RefreshCwIcon aria-hidden className="size-6 animate-spin motion-reduce:animate-none text-brand" />
            <p className="text-muted-foreground">Carregando painel…</p>
          </div>
        </div>
      </ICRLayout>
    );
  }

  if (dashboard.error && !currentDashboard) {
    if (isPermissionError(new Error(dashboard.error))) {
      return (
        <ICRLayout>
          <PermissionDeniedError message={dashboard.error} />
        </ICRLayout>
      );
    }

    return (
      <ICRLayout>
        <div className="flex items-center justify-center h-64">
          <div className="flex flex-col items-center gap-3 text-center">
            <CircleAlertIcon aria-hidden className="size-10 text-destructive" />
            <p className="text-muted-foreground">{dashboard.error}</p>
            <p className="text-muted-foreground text-sm">Verifique sua conexão com a API</p>
          </div>
        </div>
      </ICRLayout>
    );
  }

  const showViewPrompt = !isViewReady && !isLoading;
  const contextFilterOptions = selectedScopeType === 'church' ? churchOptions : federationOptions;
  const contextFilterLabel = selectedScopeType === 'church' ? 'Igreja' : 'Área';
  const contextFilterValue = selectedScopeType === 'church'
    ? (selectedChurchId?.toString() ?? churchOptions[0]?.id?.toString() ?? '')
    : (selectedFederationId?.toString() ?? userFederationId?.toString() ?? federationOptions[0]?.id?.toString() ?? '');
  const selectedScopeOption = scopeOptions.find((option) => option.value === selectedScopeType) || null;
  const selectedContextOption = contextFilterOptions.find((option) => String(option.id) === contextFilterValue) || null;

  const fetchSelectOptions = (
    options: SmartSelectOption[],
    page: number,
    query: string,
    searchable: boolean,
  ) => {
    const normalizedQuery = searchable ? query.trim().toLocaleLowerCase('pt-BR') : '';
    const filteredOptions = normalizedQuery
      ? options.filter((option) => option.name.toLocaleLowerCase('pt-BR').includes(normalizedQuery))
      : options;
    const pageSize = 10;
    return Promise.resolve(filteredOptions.slice((page - 1) * pageSize, page * pageSize));
  };

  return (
    <ICRLayout>
      <div className="space-y-6">
        <h2 className="text-foreground text-2xl font-semibold text-center lg:text-left">
          {selectedScopeLabel}
        </h2>

        {scopeLevel !== 'local' && (
          <div className={`${isLight ? 'bg-card border border-border' : 'bg-card'} rounded-xl px-5 py-5 space-y-4`}>
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className={`text-foreground text-xl font-semibold`}>
                  Filtro do dashboard
                </h2>
                <p className={`text-muted-foreground text-sm`}>
                  Uma única visão por vez. Troque o escopo e o filtro contextual abaixo se alinham automaticamente.
                </p>
              </div>
              <Badge
                variant="outline"
                className={`${isLight ? 'border-primary/30 text-foreground' : 'border-input text-foreground'} w-fit`}
              >
                Visão atual: {selectedScopeLabel}
              </Badge>
            </div>

            <div className={`grid gap-3 ${selectedScopeType === 'national' ? 'lg:grid-cols-1' : 'lg:grid-cols-2'}`}>
              <div>
                <SmartSelect
                  label="Visão"
                  selectedId={selectedScopeType}
                  selectedItem={selectedScopeOption ? { id: selectedScopeOption.value, name: selectedScopeOption.label } : null}
                  onSelect={(id) => handleScopeTypeChange(String(id))}
                  fetchItems={(page, query) => fetchSelectOptions(
                    scopeOptions.map((option) => ({ id: option.value, name: option.label })),
                    page,
                    query,
                    false,
                  )}
                  searchable={false}
                />
              </div>

              {selectedScopeType !== 'national' && (
                <div>
                  <SmartSelect
                    label={contextFilterLabel}
                    selectedId={contextFilterValue}
                    selectedItem={selectedContextOption ? { id: selectedContextOption.id, name: selectedContextOption.name } : null}
                    onSelect={(id) => handleContextFilterChange(String(id))}
                    fetchItems={(page, query) => fetchSelectOptions(
                      contextFilterOptions.map((option) => ({ id: option.id, name: option.name })),
                      page,
                      query,
                      selectedScopeType === 'church',
                    )}
                    searchable={selectedScopeType === 'church'}
                  />
                </div>
              )}
            </div>

            {scopeNote && (
              <p className={`text-muted-foreground text-xs`}>
                {scopeNote}
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 xl:grid-cols-3">
          <DashboardSummaryCard
            title="Classes"
            data={classesData.data}
            loading={classesData.loading}
            error={classesData.error}
            emptyMessage="Sem classes para esta visão"
            className="xl:col-span-1"
          />
          <DashboardSummaryCard
            title="Funções / Cargos"
            data={rolesData.data}
            loading={rolesData.loading}
            error={rolesData.error}
            emptyMessage="Sem funções ou cargos para esta visão"
            columns={2}
            className="xl:col-span-2"
          />
        </div>

        {showViewPrompt ? (
          <div className={`${isLight ? 'bg-card border border-border' : 'bg-card'} rounded-xl px-6 py-10 text-center`}>
            <FilterIcon aria-hidden className="size-12 text-muted-foreground mb-3 block" />
            <p className="text-muted-foreground">Selecione uma federação, área ou igreja para carregar a visão correspondente.</p>
          </div>
        ) : (
          visibleSections.map((section) => (
            <div
              key={section.title}
              className={`${
                isLight
                  ? 'bg-card border border-border '
                  : 'bg-card'
              } rounded-xl px-6 py-5`}
            >
              <h2 className={`text-foreground text-2xl text-center mb-4`}>
                {section.title}
              </h2>
              <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${section.cards.length}, 1fr)` }}>
                {section.cards.map((card) => (
                  <div
                    key={card.label}
                    className={`${isLight ? 'bg-primary shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]' : 'bg-primary'} rounded-lg p-4 text-primary-foreground`}
                  >
                    <div className="text-lg leading-tight mb-2">{card.label}</div>
                    <div className="text-5xl font-bold">{formatNumber(card.value)}</div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}

        {!showViewPrompt && visibleSections.length === 0 && !isLoading && (
          <div className={`${isLight ? 'bg-card border border-border' : 'bg-card'} rounded-xl px-6 py-10 text-center`}>
            <LayoutDashboardIcon aria-hidden className="size-12 text-muted-foreground mb-3 block" />
            <p className="text-muted-foreground">Nenhum dado disponível no momento</p>
          </div>
        )}
      </div>
    </ICRLayout>
  );
}
