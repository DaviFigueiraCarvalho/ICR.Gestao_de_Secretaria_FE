import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRealtimeRefresh } from '../contexts/RealtimeContext';
import { X as XIcon } from 'lucide-react';
import ICRLayout from '../components/ICRLayout';
import CRUDTable, { Column } from '../components/CRUDTable';
import SmartSelect from '../components/SmartSelect';
import MultiSelect from '../components/MultiSelect';
import AddressFormFields from '../components/AddressFormFields';
import { useICRAuth } from '../contexts/ICRAuthContext';
import { getScopeLevel } from '../lib/scope-access';
import { useICRApi, Church, Federation, Minister } from '../hooks/useICRApi';
import { settledValue } from '@/lib/utils';
import { buildPaginatedListEndpoint } from '../lib/paginated-list-query';
import { DEFAULT_COUNTRY_CODE, normalizePostalCode } from '../lib/country';
import { toast } from 'sonner';

import { fetchAllPages } from '../lib/fetch-all-pages';
interface IgrejaForm {
  name: string;
  federationId: number | '';
  ministerId: number | '';
  countryCode: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  city: string;
  state: string;
  countyOrRegion: string;
}

export default function Igrejas() {
  const { fetchApi } = useICRApi();
  const { user } = useICRAuth();
  const scopeLevel = getScopeLevel(user?.scope, user?.username);
  const isFederatedScope = scopeLevel === 'federated';
  const isLocalScope = scopeLevel === 'local';
  const [data, setData] = useState<Church[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<Church | null>(null);
  const [form, setForm] = useState<IgrejaForm>({
    name: '', federationId: '', ministerId: '',
    countryCode: DEFAULT_COUNTRY_CODE, postalCode: '', street: '', number: '', complement: '', city: '', state: '', countyOrRegion: '',
  });
  const [saving, setSaving] = useState(false);
  const [federations, setFederations] = useState<Federation[]>([]);
  const [ministers, setMinisters] = useState<Minister[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [selectedFederationId, setSelectedFederationId] = useState<number | undefined>(() =>
    isFederatedScope && typeof user?.federationId === 'number' ? user.federationId : undefined,
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const latestChurchesRequestRef = useRef(0);

  const usesSingleChurchEndpoint = isLocalScope && typeof user?.churchId === 'number';
  const churchesEndpoint = useMemo(() => {
    const path = typeof selectedFederationId === 'number'
      ? `/api/churches/federation/${selectedFederationId}`
      : '/api/churches';

    return buildPaginatedListEndpoint(path, {
      pageNumber: page,
      pageQuantity: pageSize,
      querySearch: debouncedSearchTerm,
    });
  }, [debouncedSearchTerm, page, pageSize, selectedFederationId]);

  const loadChurches = useCallback(async () => {
    const requestId = ++latestChurchesRequestRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const result = usesSingleChurchEndpoint
        ? await fetchApi<Church>(`/api/churches/${user?.churchId}`)
        : await fetchApi<Church[]>(churchesEndpoint);

      if (requestId !== latestChurchesRequestRef.current) return;

      const churchesData = usesSingleChurchEndpoint
        ? result && !Array.isArray(result) ? [result as Church] : []
        : Array.isArray(result) ? result : [];

      if (!usesSingleChurchEndpoint && page > 1 && churchesData.length === 0) {
        setPage((currentPage) => Math.max(1, currentPage - 1));
        return;
      }

      setData(churchesData);
      setHasNextPage(!usesSingleChurchEndpoint && churchesData.length === pageSize);
    } catch (err) {
      if (requestId === latestChurchesRequestRef.current) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar igrejas');
      }
    } finally {
      if (requestId === latestChurchesRequestRef.current) {
        setIsLoading(false);
      }
    }
  }, [churchesEndpoint, fetchApi, page, pageSize, user?.churchId, usesSingleChurchEndpoint]);

  useRealtimeRefresh(['churches'], () => { void loadChurches(); });

  useEffect(() => {
    void loadChurches();

    return () => {
      latestChurchesRequestRef.current += 1;
    };
  }, [loadChurches]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setPage(1);
      setDebouncedSearchTerm(searchTerm.trim());
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm]);

  useEffect(() => {
    const loadReferenceData = async () => {
      const federationsRequest = isLocalScope
        ? Promise.resolve<Federation[]>([])
        : fetchAllPages<Federation>(fetchApi, '/api/federations');

      const [federationsResult, ministersResult] = await Promise.allSettled([
        federationsRequest,
        fetchAllPages<Minister>(fetchApi, '/api/ministers'),
      ]);

      setFederations(settledValue(federationsResult) ?? []);
      setMinisters(settledValue(ministersResult) ?? []);
    };

    void loadReferenceData();
  }, [fetchApi, isLocalScope]);

  const openAdd = () => {
    setEditItem(null);
    setForm({ name: '', federationId: '', ministerId: '', countryCode: DEFAULT_COUNTRY_CODE, postalCode: '', street: '', number: '', complement: '', city: '', state: '', countyOrRegion: '' });
    setShowModal(true);
  };

  const openEdit = (item: Church) => {
    setEditItem(item);
    setForm({
      name: item.name,
      federationId: item.federationId || '',
      ministerId: item.ministerId || '',
      countryCode: item.address?.countryCode || DEFAULT_COUNTRY_CODE,
      postalCode: item.address?.postalCode || '',
      street: item.address?.street || '',
      number: item.address?.number || '',
      complement: item.address?.complement || '',
      city: item.address?.city || '',
      state: item.address?.state || '',
      countyOrRegion: item.address?.countyOrRegion || '',
    });
    setShowModal(true);
  };

const handleSave = async () => {
  // 1. Validações básicas no Front
  if (!form.name.trim()) { toast.error('Nome é obrigatório'); return; }
  if (!form.federationId) { toast.error('Area é obrigatória'); return; }

  // 2. Limpeza do CEP (Remove hífens e pontos) para evitar o erro de 8 dígitos do Backend
  const normalizedPostalCode = normalizePostalCode(form.countryCode, form.postalCode);

  if (form.countryCode === 'BR' && normalizedPostalCode.length > 0 && normalizedPostalCode.length !== 8) {
    toast.error('O CEP deve conter exatamente 8 números');
    return;
  }
  if (!normalizedPostalCode || !form.street || !form.number || !form.city || !form.state) {
    toast.error('Preencha CEP, número, rua, cidade e estado da igreja.');
    return;
  }

  setSaving(true);
  try {
    const address = {
      countryCode: form.countryCode,
      postalCode: normalizedPostalCode,
      street: form.street,
      number: form.number,
      complement: form.complement,
      city: form.city,
      state: form.state,
      countyOrRegion: form.countyOrRegion,
    };

    // Criação requer o endereço completo. Na edição, enviamos o endereço apenas
    // quando ele foi alterado, evitando recriar o value object ao trocar só a área.
    const body = {
      name: form.name,
      federationId: Number(form.federationId),
      ministerId: form.ministerId ? Number(form.ministerId) : 0,
    };

    if (editItem) {
      const previousAddress = editItem.address;
      const addressChanged =
        address.countryCode !== (previousAddress?.countryCode || DEFAULT_COUNTRY_CODE) ||
        address.postalCode !== normalizePostalCode(address.countryCode, previousAddress?.postalCode || '') ||
        address.street !== (previousAddress?.street || '') ||
        address.number !== (previousAddress?.number || '') ||
        address.complement !== (previousAddress?.complement || '') ||
        address.city !== (previousAddress?.city || '') ||
        address.state !== (previousAddress?.state || '') ||
        address.countyOrRegion !== (previousAddress?.countyOrRegion || '');

      await fetchApi(`/api/churches/${editItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...body, ...(addressChanged ? { address } : {}) }),
      });
      toast.success('Igreja atualizada com sucesso');
    } else {
      await fetchApi('/api/churches', {
        method: 'POST',
        body: JSON.stringify({ ...body, address })
      });
      toast.success('Igreja criada com sucesso');
    }

    setShowModal(false);
    await loadChurches();
  } catch (err) {
    console.error("Erro detalhado:", err);
    toast.error(err instanceof Error ? err.message : 'Erro ao salvar');
  } finally {
    setSaving(false);
  }
};
  const handleDelete = async (item: Church) => {
    await fetchApi(`/api/churches/${item.id}`, { method: 'DELETE' });
    await loadChurches();
  };

  const columns: Column<Church>[] = [
    { key: 'id', label: 'ID' },
    { key: 'name', label: 'Nome' },
    { key: 'federationName', label: 'Área', render: (item) => item.federationName || '-' },
    { key: 'ministerName', label: 'Ministro', render: (item) => item.ministerName || '-' },
    { key: 'city', label: 'Cidade', render: (item) => item.address?.city || '-' },
    { key: 'state', label: 'Estado', render: (item) => item.address?.state || '-' },
  ];

  const lockedFederationId = useMemo(() => {
    if (!isFederatedScope) return undefined;

    if (typeof user?.federationId === 'number') return user.federationId;

    if (typeof user?.memberId === 'number') {
      const ministerFromMember = ministers.find((minister) => minister.memberId === user.memberId);
      if (ministerFromMember?.id) {
        const federationFromMinister = federations.find((federation) => federation.ministerId === ministerFromMember.id);
        if (federationFromMinister?.id) return federationFromMinister.id;
      }
    }

    if (federations.length === 1) return federations[0].id;
    return federations[0]?.id;
  }, [federations, isFederatedScope, ministers, user?.federationId, user?.memberId]);

  useEffect(() => {
    if (!isFederatedScope || !lockedFederationId) return;

    setSelectedFederationId(lockedFederationId);
    setPage(1);
    setForm((prev) => ({ ...prev, federationId: lockedFederationId }));
  }, [isFederatedScope, lockedFederationId]);

  const setF = (key: keyof IgrejaForm, val: string | number) => setForm(prev => ({ ...prev, [key]: val }));
  const handlePageSizeChange = (size: number) => {
    const safeSize = Math.min(100, Math.max(1, size));
    setPageSize(safeSize);
    setPage(1);
  };

  const handleSearch = (value: string) => {
    setSearchTerm(value);
  };

  const handleFederationFilterChange = (ids: number[]) => {
    setSelectedFederationId(ids[ids.length - 1]);
    setPage(1);
  };

  const topFilters = !isFederatedScope && !isLocalScope ? (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <MultiSelect
        label="Filtro por Federação"
        selectedIds={typeof selectedFederationId === 'number' ? [selectedFederationId] : []}
        onChange={handleFederationFilterChange}
        maxSelections={1}
        placeholder="Todas as áreas"
        fetchItems={async (page, query) => {
          const result = await fetchApi<Federation[]>(`/api/federations?pageNumber=${page}&pageQuantity=10&search=${encodeURIComponent(query.trim())}`);
          return Array.isArray(result) ? result.map(f => ({ id: f.id, name: `${f.id} - ${f.name}` })) : [];
        }}
      />
    </div>
  ) : null;

  return (
    <ICRLayout title="Igrejas">
      <CRUDTable
        title="Igrejas"
        topContent={topFilters}
        data={data}
        searchable={!usesSingleChurchEndpoint}
        serverPagination={!usesSingleChurchEndpoint ? {
          currentPage: page,
          pageSize,
          hasNextPage,
          onPageChange: setPage,
          onPageSizeChange: handlePageSizeChange,
          pageSizeOptions: [10, 25, 50, 100],
        } : undefined}
        columns={columns}
        isLoading={isLoading}
        error={error}
        onAdd={openAdd}
        onEdit={openEdit}
        onDelete={handleDelete}
        onRefresh={loadChurches}
        searchPlaceholder="Buscar igreja..."
        onSearch={!usesSingleChurchEndpoint ? handleSearch : undefined}
        emptyMessage="Nenhuma igreja encontrada"
        addLabel="Nova Igreja"
      />

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-xl p-6 max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-foreground font-semibold text-lg">
                {editItem ? 'Editar Igreja' : 'Nova Igreja'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <XIcon aria-hidden className="size-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="text-foreground/80 text-sm block mb-1">Nome *</label>
                  <input type="text" value={form.name} onChange={e => setF('name', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                    placeholder="Nome da igreja" />
                </div>
                <SmartSelect
                  label="Area"
                  selectedId={form.federationId}
                  selectedItem={federations.find(f => f.id === form.federationId) ? { id: federations.find(f => f.id === form.federationId)!.id, name: federations.find(f => f.id === form.federationId)!.name } : null}
                  onSelect={(id) => {
                    if (isFederatedScope) return;
                    setF('federationId', typeof id === 'number' ? id : '');
                  }}
                  fetchItems={async (page, query) => {
                    const params = new URLSearchParams();
                    params.append('pageNumber', String(page));
                    params.append('pageQuantity', '10');
                    if (query) params.append('query', query);
                    const result = await fetchApi<Federation[]>(`/api/federations?${params}`);
                    return Array.isArray(result) ? result.map(f => ({ id: f.id, name: f.name })) : [];
                  }}
                  placeholder="Selecione uma área"
                  required
                  disabled={isFederatedScope}
                />
                <SmartSelect
                  label="Ministro"
                  clearable
                  selectedId={form.ministerId}
                  selectedItem={form.ministerId ? { id: form.ministerId, name: ministers.find(m => m.id === form.ministerId)?.memberName || (editItem?.ministerId === form.ministerId ? editItem.ministerName : '') || String(form.ministerId) } : null}
                  onSelect={(id) => setF('ministerId', typeof id === 'number' ? id : '')}
                  fetchItems={async (page, query) => {
                    const params = new URLSearchParams();
                    params.append('pageNumber', String(page));
                    params.append('pageQuantity', '10');
                    if (query) params.append('querySearch', query);
                    const result = await fetchApi<Minister[]>(`/api/ministers?${params}`);
                    return Array.isArray(result) ? result.map(m => ({ id: m.id, name: m.memberName || m.id.toString() })) : [];
                  }}
                  placeholder="Selecione um ministro"
                />
              </div>

              <div className="border-t border-border pt-4">
                <p className="text-muted-foreground text-xs mb-3">Endereço</p>
                <AddressFormFields
                  value={{
                    countryCode: form.countryCode,
                    postalCode: form.postalCode,
                    street: form.street,
                    number: form.number,
                    complement: form.complement,
                    city: form.city,
                    state: form.state,
                    countyOrRegion: form.countyOrRegion,
                  }}
                  onChange={(address) => {
                    setForm((previous) => ({ ...previous, ...address }));
                  }}
                  required
                />
              </div>
            </div>

            <div className="flex gap-3 justify-end mt-6">
              <button onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm">
                Cancelar
              </button>
              <button onClick={handleSave} disabled={saving}
                className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors text-sm font-medium disabled:opacity-50">
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ICRLayout>
  );
}
