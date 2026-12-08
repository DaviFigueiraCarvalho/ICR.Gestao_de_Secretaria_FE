import { useEffect, useState, useMemo } from 'react';
import { Copy as CopyIcon, Inbox as InboxIcon, ListFilter as ListFilterIcon, Plus as PlusIcon, QrCode as QrCodeIcon, RefreshCw as RefreshCwIcon, Search as SearchIcon, Trash2 as Trash2Icon, X as XIcon, CirclePlus as CirclePlusIcon, Pencil as PencilIcon } from 'lucide-react';
import ICRLayout from '../components/ICRLayout';
import SmartSelect, { SmartSelectOption } from '../components/SmartSelect';
import { useICRApi, Repass, Reference, Church } from '../hooks/useICRApi';
import { useTheme } from '../contexts/ThemeContext';
import { Button } from '../components/ui/button';
import { generateAreaCode } from '../../../shared/areaCodes';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { isPermissionError } from '@/lib/utils';
import { settledValue } from '@/lib/utils';
import PermissionDeniedError from '../components/PermissionDeniedError';

import { fetchAllPages } from '../lib/fetch-all-pages';
interface RepassRow {
  churchId: number;
  churchName: string;
  federationName?: string;
  repass?: Repass;
  amount?: number;
}

interface RepassForm {
  churchId: number | '';
  reference: number | '';
  amount: number | '';
}

interface ReferenceResponse {
  id: number;
  name?: string;
  competenceDate?: string;
  createdAt?: string;
  resultMessage?: string;
}

interface RepassSummary {
  referenceId: number;
  churchesUpToDate: number;
  pendingChurches: number;
  totalRepassed: number;
}

const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const MONTH_ABBR = [
  'JAN',
  'FEV',
  'MAR',
  'ABR',
  'MAI',
  'JUN',
  'JUL',
  'AGO',
  'SET',
  'OUT',
  'NOV',
  'DEZ',
];

const MONTH_LOOKUP: Record<string, number> = {
  JAN: 0,
  FEV: 1,
  MAR: 2,
  ABR: 3,
  MAI: 4,
  JUN: 5,
  JUL: 6,
  AGO: 7,
  SET: 8,
  OUT: 9,
  NOV: 10,
  DEZ: 11,
};

const getReferenceSortKey = (reference: Reference) => {
  const normalizedName = (reference.name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

  const match = normalizedName.match(/^([A-Z]{3})[-\s]?([0-9]{2,4})$/);
  if (match) {
    const monthIndex = MONTH_LOOKUP[match[1]];
    if (typeof monthIndex === 'number') {
      const yearValue = match[2].length === 2 ? 2000 + Number(match[2]) : Number(match[2]);
      return yearValue * 12 + monthIndex;
    }
  }

  const competenceDate = reference.competenceDate ? new Date(reference.competenceDate) : null;
  if (competenceDate && !Number.isNaN(competenceDate.getTime())) {
    return competenceDate.getFullYear() * 12 + competenceDate.getMonth();
  }

  return Number.MAX_SAFE_INTEGER;
};

const sortReferencesChronologically = (items: Reference[]) => {
  return [...items].sort((a, b) => {
    const diff = getReferenceSortKey(a) - getReferenceSortKey(b);
    if (diff !== 0) return diff;
    return (a.name || '').localeCompare(b.name || '', 'pt-BR', { sensitivity: 'base' });
  });
};

const parseReferenceCompetenceDate = (reference?: Reference | null): Date | null => {
  if (!reference) return null;

  const competenceDate = reference.competenceDate ? new Date(reference.competenceDate) : null;
  if (competenceDate && !Number.isNaN(competenceDate.getTime())) {
    return new Date(competenceDate.getFullYear(), competenceDate.getMonth(), 1);
  }

  const normalizedName = (reference.name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  const match = normalizedName.match(/^([A-Z]{3})[-\s]?([0-9]{2,4})$/);
  if (!match) return null;

  const monthIndex = MONTH_LOOKUP[match[1]];
  if (typeof monthIndex !== 'number') return null;

  const yearValue = match[2].length === 2 ? 2000 + Number(match[2]) : Number(match[2]);
  if (Number.isNaN(yearValue)) return null;

  return new Date(yearValue, monthIndex, 1);
};

const getLastBusinessDayOfFollowingMonth = (competenceDate: Date): Date => {
  const deadline = new Date(competenceDate.getFullYear(), competenceDate.getMonth() + 1, 0);
  while (deadline.getDay() === 0 || deadline.getDay() === 6) {
    deadline.setDate(deadline.getDate() - 1);
  }
  return deadline;
};

const formatDateBR = (date: Date) => {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());
  return `${day}/${month}/${year}`;
};

export default function Repasses() {
  const { fetchApi } = useICRApi();
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [references, setReferences] = useState<Reference[]>([]);
  const [churches, setChurches] = useState<Church[]>([]);
  const [repasses, setRepasses] = useState<Repass[]>([]);
  const [summary, setSummary] = useState<RepassSummary | null>(null);
  const [selectedRef, setSelectedRef] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<Repass | null>(null);
  const [form, setForm] = useState<RepassForm>({ churchId: '', reference: '', amount: '' });
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [showReferenceModal, setShowReferenceModal] = useState(false);
  const [referenceDate, setReferenceDate] = useState('');
  const [showPendingMessageModal, setShowPendingMessageModal] = useState(false);
  const [pendingMessageContent, setPendingMessageContent] = useState('');
  const [savingReference, setSavingReference] = useState(false);
  // Mercado Pago: cobrança (link de pagamento) por igreja
  const [mpRow, setMpRow] = useState<RepassRow | null>(null);
  const [mpAmount, setMpAmount] = useState<number | ''>(150);
  const [mpLink, setMpLink] = useState('');
  const [mpLoading, setMpLoading] = useState(false);

  const selectedReference = useMemo(
    () => references.find((ref) => ref.id === selectedRef) || null,
    [references, selectedRef],
  );

  const loadAll = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [refs, churchList] = await Promise.allSettled([
        fetchAllPages<Reference>(fetchApi, '/api/repasses/references'),
        fetchAllPages<Church>(fetchApi, '/api/churches'),
      ]);

      const resolvedRefs = settledValue(refs) ?? [];
      const resolvedChurches = settledValue(churchList) ?? [];
      const orderedRefs = sortReferencesChronologically(resolvedRefs);

      setReferences(orderedRefs);
      setChurches(resolvedChurches);
      if (orderedRefs.length > 0 && !selectedRef) {
        setSelectedRef(orderedRefs[orderedRefs.length - 1].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dados');
    } finally {
      setIsLoading(false);
    }
  };

  const loadRepasses = async (refId: number) => {
    try {
      const [repassesResult, summaryResult] = await Promise.all([
        fetchAllPages<Repass>(fetchApi, `/api/repasses/reference/${refId}`),
        fetchApi<RepassSummary>(`/api/repasses/reference/${refId}/summary`),
      ]);

      const result = repassesResult;
      setRepasses(Array.isArray(result) ? result : []);
      setSummary(summaryResult);
    } catch (err) {
      setRepasses([]);
      setSummary(null);
    }
  };

  useEffect(() => { loadAll(); }, []);

  // Retorno do checkout do Mercado Pago (?mp=success|pending|failure)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('mp');
    if (!result) return;
    if (result === 'success') toast.success('Pagamento recebido! O repasse é registrado automaticamente em instantes.');
    else if (result === 'pending') toast.info('Pagamento pendente de confirmação. O repasse será registrado quando for aprovado.');
    else toast.error('O pagamento não foi concluído.');
    window.history.replaceState({}, '', window.location.pathname);
  }, []);

  const openMercadoPago = (row: RepassRow) => {
    setMpRow(row);
    setMpAmount(150);
    setMpLink('');
  };

  const handleCreateCheckout = async () => {
    if (!mpRow || !selectedRef) return;
    if (!mpAmount || Number(mpAmount) <= 0) { toast.error('Informe um valor maior que zero'); return; }
    setMpLoading(true);
    try {
      const res = await fetchApi<{ paymentId: string; checkoutUrl: string }>('/api/mercadopago/checkout', {
        method: 'POST',
        body: JSON.stringify({ churchId: mpRow.churchId, reference: selectedRef, amount: Number(mpAmount) }),
      });
      setMpLink(res.checkoutUrl);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar cobrança');
    } finally {
      setMpLoading(false);
    }
  };

  const handleCopyMpLink = async () => {
    try {
      await navigator.clipboard.writeText(mpLink);
      toast.success('Link de pagamento copiado');
    } catch {
      toast.error('Não foi possível copiar o link');
    }
  };

  useEffect(() => {
    if (selectedRef) loadRepasses(selectedRef);
  }, [selectedRef]);

  const fetchChurchItems = async (page: number, query: string): Promise<SmartSelectOption[]> => {
    const params = new URLSearchParams();
    params.append('pageNumber', String(page));
    params.append('pageQuantity', '10');
    if (query.trim()) {
      params.append('querySearch', query.trim());
    }

    const results = await fetchApi<Church[]>(`/api/churches?${params.toString()}`);
    return (Array.isArray(results) ? results : []).map((church) => ({
      id: church.id,
      name: church.name,
    }));
  };

  const fetchReferenceItems = async (page: number): Promise<SmartSelectOption[]> => {
    const results = await fetchApi<Reference[]>(`/api/repasses/references?pageNumber=${page}&pageQuantity=10`);
    return (Array.isArray(results) ? results : []).map((reference) => ({ id: reference.id, name: reference.name }));
  };

  // Igrejas desativadas (ausentes de /api/churches) só aparecem se já repassaram na referência
  const allChurches = useMemo(() => {
    const known = new Set(churches.map(c => c.id));
    const inactive = repasses
      .filter(r => r.churchId && !known.has(r.churchId))
      .map(r => ({ id: r.churchId, name: `${r.churchName ?? `Igreja ${r.churchId}`} (desativada)`, federationName: r.federationName }) as Church);
    return [...churches, ...inactive];
  }, [churches, repasses]);

  // Build rows: all churches with their repass status for selected reference
  const rows = useMemo((): RepassRow[] => {
    const getSortPriority = (amount?: number) => {
      const value = amount || 0;
      if (value > 150) return 0; // Pagos
      if (value === 150) return 1; // Minimo
      return 2; // Nao pagos
    };

    return allChurches
      .filter(c => !search || c.name.toLowerCase().includes(search.toLowerCase()) || (c.federationName || '').toLowerCase().includes(search.toLowerCase()))
      .map(church => {
        const repass = repasses.find(r => r.churchId === church.id);
        return {
          churchId: church.id,
          churchName: church.name,
          federationName: church.federationName,
          repass,
          amount: repass?.amount,
        };
      })
      .sort((a, b) => {
        const priorityDiff = getSortPriority(a.amount) - getSortPriority(b.amount);
        if (priorityDiff !== 0) return priorityDiff;

        const federationCompare = (a.federationName || '').localeCompare(b.federationName || '', 'pt-BR', {
          sensitivity: 'base',
        });
        if (federationCompare !== 0) return federationCompare;

        return a.churchName.localeCompare(b.churchName, 'pt-BR', { sensitivity: 'base' });
      });
  }, [allChurches, repasses, search]);

  const totalPaid = summary?.totalRepassed ?? 0;
  const paidCount = summary?.churchesUpToDate ?? 0;
  const pendingCount = summary?.pendingChurches ?? 0;

 const getRowColor = (row: RepassRow): string => {
    const val = row.amount || 0;
    if (isLight) {
      if (val > 150) return 'bg-muted hover:bg-muted';
      if (val === 150) return 'bg-[#fdf3dc] hover:bg-muted';
      return 'bg-[#f9e4e4] hover:bg-[#f4d8d8]';
    }
    if (val > 150) return 'bg-green-900/40 hover:bg-green-900/50';
    if (val === 150) return 'bg-yellow-900/40 hover:bg-yellow-900/50';
    return 'bg-red-900/40 hover:bg-red-900/50';
  };

  const getRowTextColor = (row: RepassRow): string => {
    const val = row.amount || 0;
    if (isLight) {
      if (val > 150) return 'text-foreground';
      if (val === 150) return 'text-[#8a6708]';
      return 'text-[#943434]';
    }
    if (val > 150) return 'text-green-200';
    if (val === 150) return 'text-yellow-200';
    return 'text-red-200';
  };
  

  const openAdd = () => {
    setEditItem(null);
    setForm({ churchId: '', reference: selectedRef || '', amount: '' });
    setShowModal(true);
  };

  const openEdit = (row: RepassRow) => {
    if (row.repass) {
      setEditItem(row.repass);
      setForm({ churchId: row.churchId, reference: row.repass.reference, amount: row.repass.amount });
    } else {
      setEditItem(null);
      setForm({ churchId: row.churchId, reference: selectedRef || '', amount: '' });
    }
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.churchId) { toast.error('Igreja é obrigatória'); return; }
    if (!form.reference) { toast.error('Referência é obrigatória'); return; }
    if (form.amount === '' || form.amount === null) { toast.error('Valor é obrigatório'); return; }
    setSaving(true);
    try {
      const body = {
        churchId: Number(form.churchId),
        reference: Number(form.reference),
        amount: Number(form.amount),
      };
      if (editItem) {
        await fetchApi(`/api/repasses/${editItem.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        toast.success('Repasse atualizado com sucesso');
      } else {
        await fetchApi('/api/repasses', { method: 'POST', body: JSON.stringify(body) });
        toast.success('Repasse registrado com sucesso');
      }
      setShowModal(false);
      if (selectedRef) loadRepasses(selectedRef);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (repass: Repass) => {
    try {
      await fetchApi(`/api/repasses/${repass.id}`, { method: 'DELETE' });
      toast.success('Repasse excluído');
      if (selectedRef) loadRepasses(selectedRef);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir');
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
  };

  const getReferencePreview = (monthValue: string) => {
    if (!monthValue) return { cobradoEm: '', referenteA: '' };

    const [yearPart, monthPart] = monthValue.split('-');
    const year = Number(yearPart);
    const monthIndex = Number(monthPart) - 1;

    if (!year || monthIndex < 0 || monthIndex > 11) return { cobradoEm: '', referenteA: '' };

    const monthName = MONTH_NAMES[monthIndex];
    const monthLabel = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} - ${String(year).slice(-2)}`;

    const previousDate = new Date(year, monthIndex - 1, 1);
    const previousMonthIndex = previousDate.getMonth();
    const previousYear = previousDate.getFullYear();
    const referenceLabel = `${MONTH_ABBR[previousMonthIndex]}-${String(previousYear).slice(-2)}`;

    return { cobradoEm: monthLabel, referenteA: referenceLabel };
  };

  const getTodayMonth = () => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 7);
  };

  const toReferenceDateTime = (monthValue: string) => {
    return new Date(`${monthValue}-01T00:00:00`).toISOString();
  };

  const openReferenceModal = () => {
    setReferenceDate(getTodayMonth());
    setShowReferenceModal(true);
  };

  const handleCreateReference = async () => {
    if (!referenceDate) {
      toast.error('Selecione o mês cobrado');
      return;
    }

    setSavingReference(true);
    try {
      const response = await fetchApi<ReferenceResponse>('/api/repasses/references', {
        method: 'POST',
        body: JSON.stringify({ competenceDate: toReferenceDateTime(referenceDate) }),
      });

      toast.success(response.resultMessage || 'Referência criada com sucesso');
      setShowReferenceModal(false);
      await loadAll();
      if (response.id) {
        setSelectedRef(response.id);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar referência');
    } finally {
      setSavingReference(false);
    }
  };

  const selectedRefName = references.find(r => r.id === selectedRef)?.name || '';

  const pendingRows = useMemo(() => {
    return churches
      .map((church) => {
        const repass = repasses.find((item) => item.churchId === church.id);
        return {
          churchId: church.id,
          churchName: church.name,
          federationName: church.federationName,
          amount: repass?.amount,
        };
      })
      .filter((row) => row.amount == null || row.amount < 150)
      .sort((a, b) => {
        const federationCompare = (a.federationName || '').localeCompare(b.federationName || '', 'pt-BR', {
          sensitivity: 'base',
        });
        if (federationCompare !== 0) return federationCompare;

        return a.churchName.localeCompare(b.churchName, 'pt-BR', { sensitivity: 'base' });
      });
  }, [churches, repasses]);

  const buildPendingRepassMessage = () => {
    if (!selectedReference) {
      throw new Error('Selecione uma referência para gerar a mensagem');
    }

    const competenceDate = parseReferenceCompetenceDate(selectedReference);
    if (!competenceDate) {
      throw new Error('Não foi possível identificar o mês da referência selecionada');
    }

    const deadline = getLastBusinessDayOfFollowingMonth(competenceDate);
    const monthName = MONTH_NAMES[competenceDate.getMonth()];
    const dueMonthName = MONTH_NAMES[deadline.getMonth()];
    const monthLabel = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)}`;
    const dueMonthLabel = `${dueMonthName.charAt(0).toUpperCase()}${dueMonthName.slice(1)}`;
    // chargedMonth is one month before competenceDate (e.g., Maio -> Abril)
    const chargedMonthDate = new Date(competenceDate.getFullYear(), competenceDate.getMonth() - 1, 1);
    const chargedMonthName = MONTH_NAMES[chargedMonthDate.getMonth()];
    const chargedMonthLabel = `${chargedMonthName.charAt(0).toUpperCase()}${chargedMonthName.slice(1)}`;
    const today = new Date();
    const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const deadlineDate = new Date(deadline.getFullYear(), deadline.getMonth(), deadline.getDate());
    const deadlineVerb = deadlineDate < todayDate ? 'foi' : 'será';

    let pendingIndex = 0;
    const numberedPendingList = pendingRows.length
      ? (() => {
          const groups = pendingRows.reduce((map, row) => {
            const federationKey = (row.federationName || 'SEM FEDERAÇÃO').trim();
            const key = federationKey || 'SEM FEDERAÇÃO';
            const group = map.get(key) || [];
            group.push(row);
            map.set(key, group);
            return map;
          }, new Map<string, RepassRow[]>());

          // generate distinct 3-letter codes per federation (area)
          const used = new Set<string>();
          const areaCodeFor = new Map<string, string>();
          for (const areaName of groups.keys()) {
            const code = generateAreaCode(areaName, used);
            used.add(code);
            areaCodeFor.set(areaName, code);
          }

          const parts: string[] = [];
          for (const [areaName, groupRows] of groups) {
            const code = areaCodeFor.get(areaName) || generateAreaCode(areaName, used);
            for (const row of groupRows) {
              parts.push(`${++pendingIndex} - \t${row.churchName.toUpperCase()} \t| ${code}`);
            }
            parts.push('');
          }

          // remove trailing blank
          if (parts.length > 0 && parts[parts.length - 1] === '') parts.pop();
          return parts.join('\n');
        })()
      : 'Nenhuma igreja pendente nesta referência.';

    return [
      'IMPORTANTE',
      '',
      `Igrejas sem efetuar o envio das informações por e-mail, ou sem ter feito o Repasse de ${selectedReference.name} até a presente data:`,
      '',
      numberedPendingList,
      '',
      `Dia ${formatDateBR(deadline)} ${deadlineVerb} o prazo final para o envio das informações para a Federação, através do e-mail: financeiro@icravivalista.com.br, referente ao repasse de ${selectedReference.name}.`,
    ].join('\n');
  };

  const handleGeneratePendingMessage = () => {
    try {
      const message = buildPendingRepassMessage();
      setPendingMessageContent(message);
      setShowPendingMessageModal(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao gerar a mensagem');
    }
  };

  const handleCopyPendingMessage = async () => {
    try {
      if (!navigator?.clipboard?.writeText) {
        throw new Error('A cópia automática não está disponível neste navegador');
      }

      await navigator.clipboard.writeText(pendingMessageContent);
      toast.success('Mensagem copiada para a área de transferência');
      setShowPendingMessageModal(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao copiar a mensagem');
    }
  };
  const orderedReferences = useMemo(() => sortReferencesChronologically(references), [references]);

  return (
    <ICRLayout title="Repasses">
      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className={`${isLight ? 'bg-card border border-border' : 'bg-card'} rounded-xl p-4`}>
          <div className="text-muted-foreground text-xs mb-1">Total Repassado</div>
          <div className="text-brand text-2xl font-bold">{formatCurrency(totalPaid)}</div>
        </div>
        <div className={`${isLight ? 'bg-muted border-border' : 'bg-green-900/30 border-green-700/30'} border rounded-xl p-4`}>
          <div className={`${isLight ? 'text-[#277864]' : 'text-green-300/70'} text-xs mb-1`}>Igrejas em Dia</div>
          <div className={`${isLight ? 'text-foreground' : 'text-green-300'} text-2xl font-bold`}>{paidCount}</div>
        </div>
        <div className={`${isLight ? 'bg-[#f9e5e5] border-[#e7bbbb]' : 'bg-red-900/30 border-red-700/30'} border rounded-xl p-4`}>
          <div className={`${isLight ? 'text-[#995050]' : 'text-destructive/70'} text-xs mb-1`}>Pendentes</div>
          <div className={`${isLight ? 'text-[#943434]' : 'text-destructive'} text-2xl font-bold`}>{pendingCount}</div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          {/* Search */}
          <div className="relative">
            <SearchIcon aria-hidden className="size-[18px] absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar igreja..."
              className={`${isLight ? 'bg-card border-border text-foreground' : 'bg-card border-input text-foreground'} border rounded-lg pl-9 pr-4 py-2 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 transition-colors w-56`}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleGeneratePendingMessage}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors text-sm font-medium ${
              isLight
                ? 'bg-card border border-border text-foreground hover:bg-muted'
                : 'bg-card border border-input text-foreground hover:bg-muted'
            }`}
          >
            <CopyIcon aria-hidden className="size-[18px]" />
            Gerar mensagem
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-colors text-sm font-medium"
          >
            <PlusIcon aria-hidden className="size-[18px]" />
            Novo Repasse
          </button>
        </div>
      </div>

      {/* Reference tabs */}
      <div className={`${isLight ? 'bg-card border border-border' : 'bg-background border border-border'} rounded-xl rounded-b-none overflow-hidden mb-0`}>
        <div className={`flex items-center justify-between gap-3 px-4 py-3 border-b ${isLight ? 'border-border bg-muted' : 'border-border bg-background'}`}>
          <div>
            <div className="text-muted-foreground text-xs">Referências</div>
            <div className="text-foreground text-sm">Selecione a referência para ver e editar os repasses.</div>
          </div>
          <div className="text-muted-foreground text-xs">
            {references.length} {references.length === 1 ? 'referência' : 'referências'}
          </div>
        </div>
        <div className="flex gap-1 flex-wrap overflow-x-auto px-2 py-2 min-h-[52px]">
          {orderedReferences.length > 0 ? (
            orderedReferences.map((ref) => (
              <button
                key={ref.id}
                onClick={() => setSelectedRef(ref.id)}
                className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 whitespace-nowrap ${
                  selectedRef === ref.id
                    ? `${isLight ? 'text-foreground border-primary bg-accent' : 'text-white border-primary bg-accent'}`
                    : `${isLight ? 'text-muted-foreground border-transparent hover:text-brand hover:border-ring' : 'text-muted-foreground border-transparent hover:text-foreground hover:border-ring'}`
                }`}
              >
                {ref.name}
              </button>
            ))
          ) : (
            <div className={`px-4 py-2 text-sm text-muted-foreground`}>
              Nenhuma referência disponível
            </div>
          )}
          <button
            type="button"
            onClick={openReferenceModal}
            className={`ml-auto inline-flex items-center justify-center gap-1 rounded-md border border-dashed px-3 py-2 text-sm font-medium transition-colors ${
              isLight
                ? 'border-border text-foreground hover:bg-accent hover:border-ring'
                : 'border-border text-foreground/80 hover:bg-accent hover:border-ring'
            }`}
            title="Nova referência"
          >
            <Plus className="h-4 w-4" />
            Nova referência
          </button>
        </div>
      </div>

      {/* Excel-like table */}
      {isLoading ? (
        <div className={`flex items-center justify-center h-48 rounded-b-xl rounded-tr-xl ${isLight ? 'bg-card border border-border' : 'bg-card'}`}>
          <div role="status" className="flex flex-col items-center gap-3">
            <RefreshCwIcon aria-hidden className="size-6 animate-spin motion-reduce:animate-none text-brand" />
            <p className="text-muted-foreground text-sm">Carregando repasses…</p>
          </div>
        </div>
      ) : error ? (
        isPermissionError(new Error(error)) ? (
          <div className="bg-card rounded-b-xl rounded-tr-xl">
            <PermissionDeniedError message={error} compact={true} />
          </div>
        ) : (
          <div className="flex items-center justify-center h-48 bg-card rounded-b-xl rounded-tr-xl">
            <p className="text-destructive text-sm">{error}</p>
          </div>
        )
      ) : (
        <div className={`${isLight ? 'bg-card border-border' : 'bg-background border-border'} rounded-b-xl rounded-tr-xl overflow-hidden border`}>
          {/* TOTAL row */}
          <div className={`flex items-center px-4 py-3 border-b ${isLight ? 'border-border bg-muted' : 'border-border bg-background'}`}>
            <div className="flex-1">
              <span className="text-foreground font-bold text-lg">TOTAL</span>
            </div>
            <div className="w-48 text-right">
              <span className="text-foreground font-bold text-lg">{formatCurrency(totalPaid)}</span>
            </div>
            <div className="w-32"></div>
          </div>

          {/* Table header */}
          <div className={`flex items-center px-4 py-2 border-b ${isLight ? 'bg-muted border-border' : 'bg-background border-input'}`}>
            <div className="flex-1 text-muted-foreground text-xs font-semibold flex items-center gap-1">
              CIDADES
              <ListFilterIcon aria-hidden className="size-[14px]" />
            </div>
            <div className="w-48 text-muted-foreground text-xs font-semibold flex items-center gap-1">
              AREAS
              <ListFilterIcon aria-hidden className="size-[14px]" />
            </div>
            <div className="w-48 text-right text-muted-foreground text-xs font-semibold flex items-center justify-end gap-1">
              REPASSE REALIZADO
              <ListFilterIcon aria-hidden className="size-[14px]" />
            </div>
            <div className="w-32 text-right text-muted-foreground text-xs font-semibold flex items-center justify-end gap-1">
              CASO ESPECIAL
              <ListFilterIcon aria-hidden className="size-[14px]" />
            </div>
            <div className="w-24 text-right text-muted-foreground text-xs font-semibold">
              AÇÕES
            </div>
          </div>

          {/* Table rows */}
          <div className="overflow-y-auto max-h-[60vh]">
            {rows.length === 0 ? (
              <div className="flex items-center justify-center py-12">
                <div className="flex flex-col items-center gap-3">
                  <InboxIcon aria-hidden className="size-10 text-muted-foreground" />
                  <p className="text-muted-foreground text-sm">Nenhuma igreja encontrada</p>
                </div>
              </div>
            ) : (
              rows.map((row, idx) => (
                <div
                  key={row.churchId}
                  className={`flex items-center px-4 py-2 border-b border-border transition-colors ${getRowColor(row)}`}
                >
                  <div className={`flex-1 font-medium text-sm ${getRowTextColor(row)}`}>
                    {row.churchName}
                  </div>
                  <div className={`w-48 text-sm ${getRowTextColor(row)}`}>
                    {row.federationName || '-'}
                  </div>
                  <div className={`w-48 text-right font-bold text-sm ${getRowTextColor(row)}`}>
                    {row.amount && row.amount > 0 ? (
                      <span>
                        <span className="text-xs mr-1 opacity-70">R$</span>
                        {row.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </span>
                    ) : (
                      <span className={`text-muted-foreground text-xs`}>—</span>
                    )}
                  </div>
                  <div className={`w-32 text-right text-sm ${getRowTextColor(row)}`}>
                    {/* Caso especial placeholder */}
                    <span className={`text-muted-foreground text-xs`}>—</span>
                  </div>
                  <div className="w-24 flex items-center justify-end gap-1">
                    <button
                      onClick={() => openMercadoPago(row)}
                      className="p-1 rounded text-muted-foreground hover:text-[#009ee3] hover:bg-[#009ee3]/10 transition-colors"
                      title="Cobrar via Mercado Pago"
                    >
                      <QrCodeIcon aria-hidden className="size-[16px]" />
                    </button>
                    <button
                      onClick={() => openEdit(row)}
                      className="p-1 rounded text-muted-foreground hover:text-brand hover:bg-accent transition-colors"
                      title={row.repass ? 'Editar repasse' : 'Registrar repasse'}
                    >
                      {row.repass ? <PencilIcon aria-hidden className="size-4" /> : <CirclePlusIcon aria-hidden className="size-4" />}
                    </button>
                    {row.repass && (
                      <button
                        onClick={() => handleDelete(row.repass!)}
                        className="p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                        title="Excluir repasse"
                      >
                        <Trash2Icon aria-hidden className="size-[16px]" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Legend */}
          <div className={`flex items-center gap-4 px-4 py-3 border-t ${isLight ? 'border-border bg-muted' : 'border-border bg-background'}`}>
            <span className="text-muted-foreground text-xs">Legenda:</span>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-green-600"></div>
              <span className="text-muted-foreground text-xs">Repasse Maior que o Mínimo (&gt; R$ 150)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-yellow-600"></div>
              <span className="text-muted-foreground text-xs">Repasse Mínimo (= R$ 150)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded bg-red-700"></div>
              <span className="text-muted-foreground text-xs">Pendente</span>
            </div>
          </div>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-foreground font-semibold text-lg">
                {editItem ? 'Editar Repasse' : 'Registrar Repasse'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <XIcon aria-hidden className="size-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <SmartSelect
                  label="Igreja"
                  selectedId={form.churchId}
                  selectedItem={churches.find(c => c.id === form.churchId) ? { id: churches.find(c => c.id === form.churchId)!.id, name: churches.find(c => c.id === form.churchId)!.name } : null}
                  onSelect={(id) => setForm({ ...form, churchId: id === '' ? '' : Number(id) })}
                  placeholder="Selecione a igreja"
                  fetchItems={fetchChurchItems}
                  required
                />
              </div>
              <div>
                <SmartSelect
                  label="Referência (Mês)"
                  selectedId={form.reference}
                  selectedItem={references.find(r => r.id === form.reference) ? { id: form.reference as number, name: references.find(r => r.id === form.reference)!.name } : null}
                  onSelect={(id) => setForm({ ...form, reference: id === '' ? '' : Number(id) })}
                  placeholder="Selecione a referência"
                  searchable={false}
                  fetchItems={fetchReferenceItems}
                  required
                />
              </div>
              <div>
                <label className="text-foreground/80 text-sm block mb-1">Valor (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.amount}
                  onChange={e => setForm({ ...form, amount: e.target.value ? Number(e.target.value) : '' })}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  placeholder="0,00"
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

      <Dialog open={!!mpRow} onOpenChange={(open) => { if (!open) setMpRow(null); }}>
        <DialogContent className={`bg-card border-border text-foreground`}>
          <DialogHeader>
            <DialogTitle className="">Cobrar via Mercado Pago</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              {mpRow?.churchName} — {selectedRefName}. Quando o pagamento for aprovado, o repasse é registrado automaticamente.
            </DialogDescription>
          </DialogHeader>

          {!mpLink ? (
            <div>
              <label className="text-foreground/80 text-sm block mb-1">Valor (R$) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={mpAmount}
                onChange={(e) => setMpAmount(e.target.value ? Number(e.target.value) : '')}
                className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
              />
            </div>
          ) : (
            <div className={`rounded-lg border px-4 py-3 text-sm break-all ${isLight ? 'border-border bg-muted text-foreground' : 'border-border bg-background text-foreground'}`}>
              {mpLink}
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setMpRow(null)}
              className="border-border bg-transparent text-foreground"
            >
              Fechar
            </Button>
            {!mpLink ? (
              <Button onClick={handleCreateCheckout} disabled={mpLoading} className="bg-[#009ee3] hover:bg-[#0088c7] text-white">
                {mpLoading ? 'Gerando...' : 'Gerar link de pagamento'}
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={handleCopyMpLink} className="border-border bg-transparent text-foreground">
                  Copiar link
                </Button>
                <Button onClick={() => window.open(mpLink, '_blank', 'noopener')} className="bg-[#009ee3] hover:bg-[#0088c7] text-white">
                  Abrir checkout
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showReferenceModal} onOpenChange={setShowReferenceModal}>
        <DialogContent className={`bg-card border-border text-foreground`}>
          <DialogHeader>
            <DialogTitle className="">Nova referência</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Informe o mês cobrado e confira a referência que será criada.
            </DialogDescription>
          </DialogHeader>

          <div>
            <label className={`block mb-1 text-sm ${isLight ? 'text-muted-foreground' : 'text-foreground/80'}`}>
              Cobrado em: *</label>
            <input
              type="month"
              value={referenceDate}
              onChange={(e) => setReferenceDate(e.target.value)}
              className={`w-full rounded-lg border px-4 py-2.5 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 ${
                isLight
                  ? 'bg-card border-border text-foreground'
                  : 'bg-background border-input text-foreground'
              }`}
            />
            <div className={`mt-3 rounded-lg border px-4 py-3 text-sm ${isLight ? 'border-border bg-muted text-muted-foreground' : 'border-border bg-background text-foreground/80'}`}>
              <div>
                <span className="font-semibold">Cobrado em:</span> {getReferencePreview(referenceDate).cobradoEm || '---'}
              </div>
              <div className="mt-1">
                <span className="font-semibold">Referente à:</span> {getReferencePreview(referenceDate).referenteA || '---'}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowReferenceModal(false)}
              className="border-border bg-transparent text-foreground"
            >
              Cancelar
            </Button>
            <Button onClick={handleCreateReference} disabled={savingReference} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              {savingReference ? 'Criando...' : 'Criar referência'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showPendingMessageModal} onOpenChange={setShowPendingMessageModal}>
        <DialogContent className={`bg-card border-border text-foreground max-w-2xl`}>
          <DialogHeader>
            <DialogTitle className="">Pré-visualização da mensagem de cobrança</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Revise a mensagem antes de copiar para a área de transferência.
            </DialogDescription>
          </DialogHeader>

          <div className={`rounded-lg border p-4 max-h-96 overflow-y-auto whitespace-pre-wrap font-mono text-sm leading-relaxed ${
            isLight
              ? 'bg-muted border-border text-foreground'
              : 'bg-background border-input text-foreground'
          }`}>
            {pendingMessageContent}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowPendingMessageModal(false)}
              className="border-border bg-transparent text-foreground"
            >
              Fechar
            </Button>
            <Button onClick={handleCopyPendingMessage} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <CopyIcon aria-hidden className="size-[18px] mr-2" />
              Copiar mensagem
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ICRLayout>
  );
}
