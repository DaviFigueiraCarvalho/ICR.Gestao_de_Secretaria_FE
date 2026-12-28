import React, { useEffect, useRef, useState } from 'react';
import { useRealtimeRefresh } from '../contexts/RealtimeContext';
import { ExternalLink as ExternalLinkIcon, X as XIcon } from 'lucide-react';
import ICRLayout from '../components/ICRLayout';
import CRUDTable, { Column } from '../components/CRUDTable';
import SmartSelect from '../components/SmartSelect';
import MultiSelect from '../components/MultiSelect';
import AddressFormFields, { type AddressFormValue } from '../components/AddressFormFields';
import { useICRApi, Church, Minister, Member } from '../hooks/useICRApi';
import { settledValue } from '@/lib/utils';
import { PRESBITERO_ROLE, getMemberRoleValue } from '../lib/member-roles';
import { useLocation } from 'wouter';
import { DEFAULT_COUNTRY_CODE, normalizePostalCode } from '../lib/country';
import { toast } from 'sonner';
import { getMinisterCoverageBadgeClass, getMinisterCoverageLabel, resolveMinisterCoverageStatus, summarizeMinisterCoverage } from '../lib/minister-coverage';
import { useMemo } from 'react';
import { useSharedMinisterData } from '../hooks/useSharedMinisterData';
import { formatDateOnly } from '../lib/date-utils';

import { fetchAllPages } from '../lib/fetch-all-pages';
import { useTableSearch } from '../hooks/useTableSearch';
import { searchPage } from '../lib/search';
interface MinistroForm {
  memberId: number | '';
  cpf: string;
  email: string;
  cardValidity: string;
  presbiterOrdinationDate: string;
  ministerOrdinationDate: string;
  countryCode: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  city: string;
  state: string;
  countyOrRegion: string;
}

const normalizeCPF = (value: string): string => value.replace(/\D/g, '').slice(0, 11);
const RECEITA_CPF_URL = 'https://servicos.receita.fazenda.gov.br/servicos/cpf/consultasituacao/ConsultaPublica.asp';
const INSURANCE_FILTER_OPTIONS = [
  { id: 'all', name: 'Todos' },
  { id: 'insured', name: 'Segurados' },
  { id: 'uninsured', name: 'Não segurados' },
];
const getPhoneDisplay = (phone?: Minister['memberPhone'] | Member['cellPhone']): string => {
  if (!phone) return '-';
  return phone.displayFormat || phone.internationalFormat || phone.number || '-';
};

const formatCPF = (value: string): string => {
  const digits = normalizeCPF(value);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
};

export default function Ministros() {
  const { fetchApi } = useICRApi();
  const [location, setLocation] = useLocation();
  const isEmbedded = new URLSearchParams(location.split('?')[1] || '').get('embed') === '1';
  const todayDate = new Date().toISOString().split('T')[0];
  const [data, setData] = useState<Minister[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<Minister | null>(null);
  const [insurance, setInsurance] = useState(false);
  const [form, setForm] = useState<MinistroForm>({
    memberId: '', cpf: '', email: '', cardValidity: '',
    presbiterOrdinationDate: '', ministerOrdinationDate: '',
    countryCode: DEFAULT_COUNTRY_CODE, postalCode: '', street: '', number: '', complement: '', city: '', state: '', countyOrRegion: '',
  });
  const [saving, setSaving] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [selectedChurchId, setSelectedChurchId] = useState<number | undefined>();
  const [insuranceFilter, setInsuranceFilter] = useState<'all' | 'insured' | 'uninsured'>('all');
  const [selectedMinister, setSelectedMinister] = useState<Minister | null>(null);
  const handledPrefillRef = useRef<string | null>(null);
  const { data: sharedData, reload: reloadShared, invalidate: invalidateShared, isLoading: sharedLoading, error: sharedError } = useSharedMinisterData();
  const selectedMember = members.find((member) => member.id === form.memberId);
  const isSelectedMemberPresbitero = getMemberRoleValue(selectedMember?.role) === PRESBITERO_ROLE;

  const { matches, setTerm } = useTableSearch<Minister>(
    fetchApi,
    typeof selectedChurchId === 'number' ? `/api/ministers/church/${selectedChurchId}` : '/api/ministers',
    data,
  );

  const byInsurance = (ministers: Minister[]) => ministers.filter((minister) => {
    const isInsured = minister.insurance ?? minister.insured ?? minister.isInsured ?? minister.segurado ?? false;
    if (insuranceFilter === 'insured') return isInsured;
    if (insuranceFilter === 'uninsured') return !isInsured;
    return true;
  });
  // O resumo de cobertura olha a lista inteira; a busca só muda o que a tabela mostra
  const filteredData = useMemo(() => byInsurance(data), [data, insuranceFilter]);
  const tableData = useMemo(() => byInsurance(matches ?? data), [matches, data, insuranceFilter]);
  const coverageSummary = useMemo(() => summarizeMinisterCoverage(filteredData), [filteredData]);

  const load = async (churchId = selectedChurchId) => {
    setIsLoading(true);
    setError(null);
    try {
      const ministersEndpoint = typeof churchId === 'number'
        ? `/api/ministers/church/${churchId}`
        : '/api/ministers';
      const [ministersResult, membersResult] = await Promise.allSettled([
        fetchAllPages<Minister>(fetchApi, ministersEndpoint),
        fetchAllPages<Member>(fetchApi, '/api/members'),
      ]);

      if (ministersResult.status === 'rejected') {
        throw ministersResult.reason;
      }

      setData(Array.isArray(ministersResult.value) ? ministersResult.value : []);
      setMembers(settledValue(membersResult) ?? []);
      invalidateShared();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar ministros');
    } finally {
      setIsLoading(false);
    }
  };

    // Funções auxiliares para colar datas de forma segura - cada handler é independente
    const handlePasteDate = React.useCallback(async (fieldName: string) => {
      try {
        const text = await navigator.clipboard.readText();
        const { parseDateString } = await import('@/lib/date-utils');
        const parsedDate = parseDateString(text);
        if (parsedDate) {
          // Garante que APENAS este campo é atualizado, preservando todos os outros
          setForm((prev) => {
            // Retorna um novo objeto com todos os campos anteriores + campo atualizado
            return { ...prev, [fieldName]: parsedDate };
          });
        }
      } catch (err) {
        console.error('Erro ao colar data:', err);
      }
    }, []);

    const handleCardValidityPaste = React.useCallback(() => handlePasteDate('cardValidity'), [handlePasteDate]);
    const handlePresbiterPaste = React.useCallback(() => handlePasteDate('presbiterOrdinationDate'), [handlePasteDate]);
    const handlePastorPaste = React.useCallback(() => handlePasteDate('ministerOrdinationDate'), [handlePasteDate]);

  useEffect(() => { load(); }, []);

  useRealtimeRefresh(['ministers', 'members'], () => { void load(); });

  useEffect(() => {
    const [path, query = ''] = location.split('?');
    if (path !== '/ministers') return;

    const params = new URLSearchParams(query);
    const shouldOpenNew = params.get('openNew') === '1';
    const rawMemberId = params.get('memberId');
    const memberId = rawMemberId ? Number(rawMemberId) : NaN;

    if (!shouldOpenNew || !Number.isFinite(memberId) || memberId <= 0) {
      return;
    }

    const prefillKey = `${memberId}`;
    if (handledPrefillRef.current === prefillKey) {
      return;
    }
    handledPrefillRef.current = prefillKey;

    const prefillAndOpen = async () => {
      try {
        const exists = members.some((member) => member.id === memberId);
        if (!exists) {
          const fetchedMember = await fetchApi<Member>(`/api/members/${memberId}`);
          if (fetchedMember?.id) {
            setMembers((prev) => {
              if (prev.some((member) => member.id === fetchedMember.id)) return prev;
              return [...prev, fetchedMember];
            });
          }
        }
      } catch {
        toast.error('Nao foi possivel pre-selecionar o membro criado.');
      } finally {
        openAdd(memberId);
        setLocation('/ministers');
      }
    };

    prefillAndOpen();
  }, [location, members, fetchApi, setLocation]);

  const openAdd = (memberId?: number) => {
    setEditItem(null);
    setInsurance(false);
    setForm({ memberId: memberId ?? '', cpf: '', email: '', cardValidity: '', presbiterOrdinationDate: '', ministerOrdinationDate: '', countryCode: DEFAULT_COUNTRY_CODE, postalCode: '', street: '', number: '', complement: '', city: '', state: '', countyOrRegion: '' });
    setShowModal(true);
  };

  const openEdit = (item: Minister) => {
    setEditItem(item);
    setInsurance(item.insurance ?? item.insured ?? item.isInsured ?? item.segurado ?? false);
    setForm({
      memberId: item.memberId || '',
      cpf: item.cpf || '',
      email: item.email || '',
      cardValidity: item.cardValidity ? item.cardValidity.split('T')[0] : '',
      presbiterOrdinationDate: item.presbiterOrdinationDate ? item.presbiterOrdinationDate.split('T')[0] : '',
      ministerOrdinationDate: item.ministerOrdinationDate ? item.ministerOrdinationDate.split('T')[0] : '',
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
    if (!form.memberId) { toast.error('ID do membro é obrigatório'); return; }
    const normalizedCpf = normalizeCPF(form.cpf);
    const normalizedPostalCode = normalizePostalCode(form.countryCode, form.postalCode);
    if (normalizedCpf && normalizedCpf.length !== 11) {
      toast.error('CPF deve conter 11 dígitos');
      return;
    }
    if (form.countryCode === 'BR' && normalizedPostalCode && normalizedPostalCode.length !== 8) {
      toast.error('CEP deve conter 8 dígitos');
      return;
    }
    const hasAddress = Boolean(normalizedPostalCode || form.street || form.number || form.city || form.state);
    if (hasAddress && (!normalizedPostalCode || !form.street || !form.number || !form.city || !form.state)) {
      toast.error('Preencha CEP, número, rua, cidade e estado ou deixe o endereço vazio.');
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        memberId: Number(form.memberId),
        cpf: normalizedCpf,
        email: form.email,
        cardValidity: form.cardValidity || undefined,
        presbiterOrdinationDate: form.presbiterOrdinationDate || undefined,
        ministerOrdinationDate: form.ministerOrdinationDate || undefined,
        ...(hasAddress ? { address: {
          countryCode: form.countryCode,
          postalCode: normalizedPostalCode,
          street: form.street,
          number: form.number,
          complement: form.complement,
          city: form.city,
          state: form.state,
          countyOrRegion: form.countyOrRegion,
        } } : {}),
        insurance: insurance
      };
      if (editItem) {
        await fetchApi(`/api/ministers/${editItem.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        toast.success('Ministro atualizado com sucesso');
      } else {
        await fetchApi('/api/ministers', { method: 'POST', body: JSON.stringify(body) });
        toast.success('Ministro criado com sucesso');
      }
      setShowModal(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: Minister) => {
    await fetchApi(`/api/ministers/${item.id}`, { method: 'DELETE' });
    load();
  };

  const columns: Column<Minister>[] = [
    { key: 'id', label: 'ID' },
    { key: 'memberName', label: 'Nome', render: (item) => item.memberName || '-' },
    { key: 'phone', label: 'Telefone', render: (item) => getPhoneDisplay(item.memberPhone || item.member?.cellPhone) },
    { key: 'email', label: 'E-mail', render: (item) => item.email || '-' },
    { key: 'memberBirthday', label: 'Nascimento', render: (item) => formatDateOnly(item.memberBirthday) },
    { key: 'memberWeddingDate', label: 'Casamento', render: (item) => formatDateOnly(item.memberWeddingDate) },
    {
      key: 'coverage',
      label: 'Cobertura',
      render: (item) => (
        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium ${getMinisterCoverageBadgeClass(item)}`}>
          {getMinisterCoverageLabel(item)}
        </span>
      ),
    },
    {
      key: 'details',
      label: 'Card',
      render: (item) => (
        <button
          type="button"
          onClick={() => setSelectedMinister(item)}
          className="rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs text-foreground hover:border-ring hover:text-foreground transition-colors"
        >
          Ver card
        </button>
      ),
    },
  ];

  const setF = (key: keyof MinistroForm, val: string | number) => setForm(prev => ({ ...prev, [key]: val }));

  const setAddress = (address: AddressFormValue) => {
    setForm((current) => ({
      ...current,
      countryCode: address.countryCode ?? DEFAULT_COUNTRY_CODE,
      postalCode: address.postalCode ?? '',
      street: address.street ?? '',
      number: address.number ?? '',
      complement: address.complement ?? '',
      city: address.city ?? '',
      state: address.state ?? '',
      countyOrRegion: address.countyOrRegion ?? '',
    }));
  };

  const handleChurchFilterChange = (ids: number[]) => {
    const churchId = ids[ids.length - 1];
    setSelectedChurchId(churchId);
    void load(churchId);
  };

  const topContent = (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-muted/50 px-4 py-3">
          <p className="text-muted-foreground text-xs uppercase tracking-[0.2em]">Total</p>
          <p className="text-foreground text-2xl font-semibold">{coverageSummary.total}</p>
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3">
          <p className="text-emerald-200 text-xs uppercase tracking-[0.2em]">Segurados / elegíveis</p>
          <p className="text-foreground text-2xl font-semibold">{coverageSummary.covered}</p>
        </div>
        <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3">
          <p className="text-rose-200 text-xs uppercase tracking-[0.2em]">Não segurados</p>
          <p className="text-foreground text-2xl font-semibold">{coverageSummary.uncovered}</p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <MultiSelect
          label="Filtro por Igreja"
          selectedIds={typeof selectedChurchId === 'number' ? [selectedChurchId] : []}
          onChange={handleChurchFilterChange}
          maxSelections={1}
          placeholder="Todas as igrejas"
          fetchItems={async (page, query) => {
            const result = await searchPage<Church>(fetchApi, '/api/churches', page, query);
            return result.map((church) => ({ id: church.id, name: `${church.id} - ${church.name}` }));
          }}
        />
        <SmartSelect
          label="Seguro"
          selectedId={insuranceFilter}
          selectedItem={INSURANCE_FILTER_OPTIONS.find((option) => option.id === insuranceFilter) || null}
          onSelect={(id) => setInsuranceFilter(id === 'insured' || id === 'uninsured' ? id : 'all')}
          fetchItems={async () => INSURANCE_FILTER_OPTIONS}
          searchable={false}
          pageSize={INSURANCE_FILTER_OPTIONS.length}
        />
      </div>
    </div>
  );

  const ministerCard = selectedMinister ? (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-4">
        <div className="w-full max-w-2xl rounded-xl border border-border bg-muted shadow-2xl my-4 max-h-[calc(100vh-2rem)] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-border px-6 py-4 sticky top-0 bg-muted rounded-t-3xl z-10">
            <div>
              <p className="text-muted-foreground text-xs uppercase tracking-[0.2em]">Card do ministro</p>
              <h3 className="text-foreground text-2xl font-semibold">{selectedMinister.memberName || 'Ministro'}</h3>
            </div>
            <button onClick={() => setSelectedMinister(null)} className="text-muted-foreground hover:text-foreground transition-colors">
              <XIcon aria-hidden className="size-5" />
            </button>
          </div>

          <div className="grid gap-4 px-6 py-6 md:grid-cols-[1.2fr_0.8fr]">
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-muted/50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-muted-foreground text-xs uppercase tracking-[0.2em]">Status</p>
                    <p className="text-foreground text-lg">{getMinisterCoverageLabel(selectedMinister)}</p>
                  </div>
                  <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${getMinisterCoverageBadgeClass(selectedMinister)}`}>
                    {getMinisterCoverageLabel(selectedMinister)}
                  </span>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <InfoTile label="Telefone" value={getPhoneDisplay(selectedMinister.memberPhone || selectedMinister.member?.cellPhone)} />
                <InfoTile label="E-mail" value={selectedMinister.email || '-'} />
                <InfoTile label="Nascimento" value={formatDateOnly(selectedMinister.memberBirthday)} />
                <InfoTile label="Casamento" value={formatDateOnly(selectedMinister.memberWeddingDate)} />
                <InfoTile label="CPF" value={selectedMinister.cpf || '-'} />
                <InfoTile label="Validade da carteira" value={formatDateOnly(selectedMinister.cardValidity)} />
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-muted/50 p-4">
              <InfoTile label="Igreja" value={selectedMinister.churchMemberName || '-'} compact />
              <InfoTile label="Federação" value={selectedMinister.federationMemberName || '-'} compact />
              <InfoTile label="Ordenação Presbítero" value={formatDateOnly(selectedMinister.presbiterOrdinationDate)} compact />
              <InfoTile label="Ordenação a Pastor" value={formatDateOnly(selectedMinister.ministerOrdinationDate)} compact />
              <InfoTile label="Endereço" value={selectedMinister.address ? [selectedMinister.address.street, selectedMinister.address.number, selectedMinister.address.complement, selectedMinister.address.city, selectedMinister.address.state, selectedMinister.address.countyOrRegion].filter(Boolean).join(', ') : '-'} compact />
              <InfoTile label="Código postal" value={selectedMinister.address?.postalCode || '-'} compact />
            </div>
          </div>
        </div>
      </div>
    </div>
  ) : null;

  function InfoTile({ label, value, compact = false }: { label: string; value: string; compact?: boolean }) {
    return (
      <div className={`rounded-xl border border-border ${compact ? 'bg-black/10 px-3 py-2' : 'bg-black/10 p-4'}`}>
        <p className="text-muted-foreground text-[11px] uppercase tracking-[0.2em]">{label}</p>
        <p className={`text-foreground ${compact ? 'text-sm' : 'text-base'} break-words`}>{value}</p>
      </div>
    );
  }

  return (
    <div className={isEmbedded ? 'minister-embedded-page' : undefined}>
      {isEmbedded && (
        <style>{`
          .minister-embedded-page > .flex > aside,
          .minister-embedded-page > .flex > main > div:first-child,
          .minister-embedded-page > .flex > main > div:last-child > :not(.fixed),
          .minister-embedded-page > .flex > button { display: none; }
          .minister-embedded-page > .flex, .minister-embedded-page > .flex > main { height: 100vh; overflow: visible; background: transparent !important; }
        `}</style>
      )}
    <ICRLayout title="Pastores e Presbíteros">
      <CRUDTable
        title="Pastores e Presbíteros"
        data={tableData}
        onSearch={setTerm}
        columns={columns}
        isLoading={isLoading}
        error={error}
        onAdd={openAdd}
        onEdit={openEdit}
        onDelete={handleDelete}
        onRefresh={load}
        searchPlaceholder="Buscar ministro..."
        emptyMessage="Nenhum ministro encontrado"
        addLabel="Novo Ministro"
        topContent={topContent}
      />

      {ministerCard}

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-xl p-6 max-w-lg w-full shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-foreground font-semibold text-lg">
                {editItem ? 'Editar Ministro' : 'Novo Ministro'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <XIcon aria-hidden className="size-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <SmartSelect
                  label="Membro *"
                  selectedId={form.memberId}
                  selectedItem={members.find(m => m.id === form.memberId) ? { id: members.find(m => m.id === form.memberId)!.id, name: members.find(m => m.id === form.memberId)!.name } : null}
                  onSelect={(id) => setF('memberId', typeof id === 'number' ? id : '')}
                  fetchItems={async (page, query) => {
                    const result = await searchPage<Member>(fetchApi, '/api/members', page, query);
                    return result.map(m => ({ id: m.id, name: m.name }));
                  }}
                  placeholder="Selecione um membro"
                  required
                />
                <div>
                  <label className="text-foreground/80 text-sm block mb-1">CPF</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={14}
                    value={formatCPF(form.cpf)}
                    onChange={e => setF('cpf', normalizeCPF(e.target.value))}
                    className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                    placeholder="000.000.000-00"
                  />
                  <a href={RECEITA_CPF_URL} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-brand hover:text-foreground">
                    <ExternalLinkIcon aria-hidden className="size-4" /> Consultar CPF na Receita Federal
                  </a>
                </div>
                <div className="col-span-2">
                  <label className="text-foreground/80 text-sm block mb-1">E-mail</label>
                  <input type="email" value={form.email} onChange={e => setF('email', e.target.value)}
                    className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                    placeholder="email@exemplo.com" />
                </div>
                <div>
                  <label className="text-foreground/80 text-sm block mb-1">Validade Carteira</label>
                  <div className="flex gap-2">
                    <input 
                      type="date" 
                      value={form.cardValidity} 
                      onChange={e => setF('cardValidity', e.target.value)}
                      className="flex-1 bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40" 
                    />
                    <button
                      type="button"
                      onClick={handleCardValidityPaste}
                      className="px-3 py-2.5 bg-background border border-input rounded-lg hover:border-ring shrink-0"
                      title="Colar data"
                    >
                      <svg className="w-4 h-4 text-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2m0 0V3a2 2 0 00-2-2h-2a2 2 0 00-2 2v2z" />
                      </svg>
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-foreground/80 text-sm block mb-1">Ordenação Presbítero</label>
                  <div className="flex gap-2">
                    <input 
                      type="date" 
                      max={todayDate} 
                      value={form.presbiterOrdinationDate} 
                      onChange={e => setF('presbiterOrdinationDate', e.target.value)}
                      className="flex-1 bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40" 
                    />
                    <button
                      type="button"
                      onClick={handlePresbiterPaste}
                      className="px-3 py-2.5 bg-background border border-input rounded-lg hover:border-ring shrink-0"
                      title="Colar data"
                    >
                      <svg className="w-4 h-4 text-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2m0 0V3a2 2 0 00-2-2h-2a2 2 0 00-2 2v2z" />
                      </svg>
                    </button>
                  </div>
                </div>
                {!isSelectedMemberPresbitero && (
                  <div>
                    <label className="text-foreground/80 text-sm block mb-1">Ordenação a Pastor</label>
                    <div className="flex gap-2">
                      <input 
                        type="date" 
                        max={todayDate} 
                        value={form.ministerOrdinationDate} 
                        onChange={e => setF('ministerOrdinationDate', e.target.value)}
                        className="flex-1 bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40" 
                      />
                      <button
                        type="button"
                        onClick={handlePastorPaste}
                        className="px-3 py-2.5 bg-background border border-input rounded-lg hover:border-ring shrink-0"
                        title="Colar data"
                      >
                        <svg className="w-4 h-4 text-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2m0 0V3a2 2 0 00-2-2h-2a2 2 0 00-2 2v2z" />
                        </svg>
                      </button>
                    </div>
                  </div>

                )}
  <div className="col-span-2">
    <label className="flex items-center gap-3 rounded-lg border border-border p-3 cursor-pointer">
      <input
        type="checkbox"
        checked={insurance}
        onChange={(e) => setInsurance(e.target.checked)}
        className="h-4 w-4 accent-primary"
      />

      <span className="text-foreground">
        Segurado
      </span>
    </label>
  </div>

              </div>

              <div className="border-t border-border pt-4">
                <p className="text-muted-foreground text-xs mb-3">Endereço</p>
                <AddressFormFields value={form} onChange={setAddress} required />
              </div>
            </div>

            <div className="flex gap-3 justify-end mt-6">
              <button onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm">
                Cancelar
              </button>
              <button data-enter-submit onClick={handleSave} disabled={saving}
                className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors text-sm font-medium disabled:opacity-50">
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ICRLayout>
    </div>
  );
}
