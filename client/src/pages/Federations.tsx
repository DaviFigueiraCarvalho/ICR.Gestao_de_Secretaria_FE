import { useEffect, useState } from 'react';
import { useRealtimeRefresh } from '../contexts/RealtimeContext';
import { X as XIcon } from 'lucide-react';
import ICRLayout from '../components/ICRLayout';
import CRUDTable, { Column } from '../components/CRUDTable';
import SmartSelect from '../components/SmartSelect';
import { useICRApi, Federation, Minister, FEDERATION_TYPES } from '../hooks/useICRApi';
import { settledValue } from '@/lib/utils';
import { toast } from 'sonner';

import { fetchAllPages } from '../lib/fetch-all-pages';
interface FederacaoForm {
  name: string;
  type: number;
  ministerId: number | '';
}

export default function Federacoes() {
  const { fetchApi } = useICRApi();
  const [data, setData] = useState<Federation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<Federation | null>(null);
  const [form, setForm] = useState<FederacaoForm>({ name: '', type: 0, ministerId: '' });
  const [saving, setSaving] = useState(false);
  const [ministers, setMinisters] = useState<Minister[]>([]);

  const load = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [federationsResult, ministersResult] = await Promise.allSettled([
        fetchAllPages<Federation>(fetchApi, '/api/federations'),
        fetchAllPages<Minister>(fetchApi, '/api/ministers'),
      ]);

      if (federationsResult.status === 'rejected') {
        throw federationsResult.reason;
      }

      setData(settledValue(federationsResult) ?? []);
      setMinisters(settledValue(ministersResult) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as áreas');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  useRealtimeRefresh(['federations', 'ministers'], () => { void load(); });

  const openAdd = () => {
    setEditItem(null);
    setForm({ name: '', type: 0, ministerId: '' });
    setShowModal(true);
  };

  const openEdit = (item: Federation) => {
    setEditItem(item);
    setForm({ name: item.name, type: item.type ?? 0, ministerId: item.ministerId || '' });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Nome é obrigatório');
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: form.name,
        type: form.type,
        // A API interpreta 0 como remoção do ministro vinculado.
        ministerId: form.ministerId ? Number(form.ministerId) : 0,
      };
      if (editItem) {
        await fetchApi(`/api/federations/${editItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        toast.success('Area atualizada com sucesso');
      } else {
        await fetchApi('/api/federations', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        toast.success('Area criada com sucesso');
      }
      setShowModal(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: Federation) => {
    await fetchApi(`/api/federations/${item.id}`, { method: 'DELETE' });
    load();
  };

  const columns: Column<Federation>[] = [
    { key: 'id', label: 'ID' },
    { key: 'name', label: 'Nome' },
    { key: 'type', label: 'Tipo', render: (item) => FEDERATION_TYPES.find((t) => t.value === item.type)?.label ?? '-' },
    { key: 'ministerName', label: 'Ministro', render: (item) => item.ministerName || '-' },
  ];

  return (
    <ICRLayout title="Áreas">
      <CRUDTable
        title="Áreas"
        data={data}
        columns={columns}
        isLoading={isLoading}
        error={error}
        onAdd={openAdd}
        onEdit={openEdit}
        onDelete={handleDelete}
        onRefresh={load}
        searchPlaceholder="Buscar área..."
        emptyMessage="Nenhuma área encontrada"
        addLabel="Nova Área"
      />

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-card rounded-xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-foreground font-semibold text-lg">
                {editItem ? 'Editar Área' : 'Nova Área'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <XIcon aria-hidden className="size-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-foreground/80 text-sm block mb-1">Nome *</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 transition-colors"
                  placeholder="Nome da área"
                />
              </div>
              <div>
                <label className="text-foreground/80 text-sm block mb-1">Tipo *</label>
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: Number(e.target.value) })}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 transition-colors"
                >
                  {FEDERATION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </div>
                           <SmartSelect
                               label="Ministro"
                               clearable
                               selectedId={form.ministerId}
                               selectedItem={(() => {
                                   const selectedMinister = ministers.find((minister) => minister.id === form.ministerId);
                                   if (selectedMinister) {
                                       return { id: selectedMinister.id, name: selectedMinister.memberName || selectedMinister.id.toString() };
                                   }

                                   return editItem?.ministerId === form.ministerId && editItem.ministerName
                                       ? { id: editItem.ministerId, name: editItem.ministerName }
                                       : null;
                               })()}
                               onSelect={(id) =>
                                   setForm({
                                       ...form,
                                       ministerId: id === '' ? '' : Number(id),
                                   })
                               }
                               placeholder="Selecione um ministro"
                               fetchItems={async (page, query) => {
                                   const params = new URLSearchParams();
                                   params.append('pageNumber', String(page));
                                   params.append('pageQuantity', '10');
                                   if (query.trim()) params.append('querySearch', query.trim());
                                   const result = await fetchApi<Minister[]>(`/api/ministers?${params}`);
                                   const ministerResults = Array.isArray(result) ? result : [];
                                   setMinisters((previousMinisters) => {
                                       const ministersById = new Map(previousMinisters.map((minister) => [minister.id, minister]));
                                       ministerResults.forEach((minister) => ministersById.set(minister.id, minister));
                                       return Array.from(ministersById.values());
                                   });
                                   return ministerResults.map((minister) => ({ id: minister.id, name: minister.memberName || minister.id.toString() }));
                               }}
                           />
            </div>

            <div className="flex gap-3 justify-end mt-6">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm"
              >
                Cancelar
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors text-sm font-medium disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ICRLayout>
  );
}
