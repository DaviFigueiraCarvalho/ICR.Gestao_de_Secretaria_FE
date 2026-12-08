import { useEffect, useState } from 'react';
import { X as XIcon } from 'lucide-react';
import SmartSelect from './SmartSelect';
import { DateInputWithPaste } from './ui/DateInputWithPaste';
import { useICRApi, Church, Cell } from '../hooks/useICRApi';
import { toast } from 'sonner';

export interface SoloFamilyData {
  name: string;
  churchId: number;
  cellId: number;
  weddingDate: string;
}

interface Option { id: number; name: string }

interface Props {
  initialName: string;
  /** Igreja pré-selecionada (e travada quando lockChurch = true, escopo local). */
  initialChurch?: Option | null;
  lockChurch?: boolean;
  saving: boolean;
  onCancel: () => void;
  onConfirm: (data: SoloFamilyData) => void;
}

// Popup "Nova Família" para membro sozinho: igual ao formulário de Famílias, sem criação de marido/esposa.
export default function SoloFamilyModal({ initialName, initialChurch = null, lockChurch = false, saving, onCancel, onConfirm }: Props) {
  const { fetchApi } = useICRApi();
  const [name, setName] = useState(initialName);
  const [church, setChurch] = useState<Option | null>(initialChurch);
  const [cell, setCell] = useState<Option | null>(null);
  const [weddingDate, setWeddingDate] = useState('');
  const [step, setStep] = useState<'confirm' | 'form'>('confirm');

  // Ao escolher a igreja, pré-seleciona a célula Matriz (ou a primeira).
  useEffect(() => {
    setCell(null);
    if (!church) return;
    let cancelled = false;
    fetchApi<Cell[]>(`/api/cells/filter?pageNumber=1&pageQuantity=50&churchId=${church.id}`)
      .then((result) => {
        const cells = Array.isArray(result) ? result : [];
        const preferred = cells.find((c) => String(c.type ?? '').trim().toLowerCase() === 'matriz') ?? cells[0];
        if (!cancelled && preferred) setCell({ id: preferred.id, name: `${preferred.id} - ${preferred.name}` });
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [church?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleConfirm = () => {
    if (!name.trim()) { toast.error('Nome é obrigatório'); return; }
    if (!church) { toast.error('Igreja é obrigatória'); return; }
    if (!cell) { toast.error('Esta igreja não tem célula. Selecione uma célula'); return; }
    onConfirm({ name: name.trim(), churchId: church.id, cellId: cell.id, weddingDate });
  };

  if (step === 'confirm') {
    return (
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
        <div className="bg-card rounded-xl p-6 max-w-md w-full shadow-2xl">
          <h3 className="text-foreground font-semibold text-lg mb-3">Membro sem família</h3>
          <p className="text-foreground/80 text-sm">
            Ops, você não selecionou uma família para esse membro. Deseja criar uma só com ele?
          </p>
          <div className="flex gap-3 justify-end mt-6">
            <button
              onClick={onCancel}
              className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm"
            >
              Não, voltar
            </button>
            <button
              onClick={() => setStep('form')}
              className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors text-sm font-medium"
            >
              Sim, criar família
            </button>
          </div>
          <p className="text-muted-foreground text-xs mt-4">
            Obs: não é possível criar um membro sem uma família, mesmo que seja uma família de uma única pessoa.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
      <div className="bg-card rounded-xl p-6 max-w-md w-full shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h3 className="text-foreground font-semibold text-lg">Nova Família</h3>
          <button onClick={onCancel} className="text-muted-foreground hover:text-foreground transition-colors">
            <XIcon aria-hidden className="size-5" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-foreground/80 text-sm block mb-1">Nome da Família *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
              placeholder="Nome da família"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SmartSelect
              label="Igreja"
              selectedId={church?.id ?? ''}
              selectedItem={church}
              onSelect={(id) => {
                if (lockChurch || id === '') return;
                // O nome vem da última busca; guardamos em churchOptions via fetchItems.
                const found = churchOptions.get(Number(id));
                setChurch(found ?? { id: Number(id), name: String(id) });
              }}
              fetchItems={async (page, query) => {
                const params = new URLSearchParams();
                params.append('pageNumber', String(page));
                params.append('pageQuantity', '10');
                if (query.trim()) params.append('querySearch', query.trim());
                const result = await fetchApi<Church[]>(`/api/churches?${params}`);
                const options = (Array.isArray(result) ? result : []).map((c) => ({ id: c.id, name: `${c.id} - ${c.name}` }));
                options.forEach((o) => churchOptions.set(o.id, o));
                return options;
              }}
              placeholder="Selecione uma igreja"
              required
              disabled={lockChurch}
            />
            <SmartSelect
              label="Célula"
              selectedId={cell?.id ?? ''}
              selectedItem={cell}
              onSelect={(id) => {
                if (id === '') return;
                const found = cellOptions.get(Number(id));
                setCell(found ?? { id: Number(id), name: String(id) });
              }}
              fetchItems={async (page, query) => {
                const params = new URLSearchParams();
                params.append('pageNumber', String(page));
                params.append('pageQuantity', '10');
                if (query.trim()) params.append('querySearch', query.trim());
                if (church) params.append('churchId', String(church.id));
                const result = await fetchApi<Cell[]>(`/api/cells/filter?${params}`);
                const options = (Array.isArray(result) ? result : []).map((c) => ({ id: c.id, name: `${c.id} - ${c.name}` }));
                options.forEach((o) => cellOptions.set(o.id, o));
                return options;
              }}
              placeholder={church ? 'Selecione uma célula' : 'Escolha uma igreja primeiro'}
              disabled={!church}
            />
          </div>
          <DateInputWithPaste
            label="Data de Casamento (Opcional)"
            max={new Date().toISOString().slice(0, 10)}
            value={weddingDate}
            onChange={(e) => setWeddingDate(e.target.value)}
            showPasteButton={true}
          />
        </div>

        <div className="flex gap-3 justify-end mt-6">
          <button
            onClick={onCancel}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm"
          >
            Cancelar
          </button>
          <button
            onClick={handleConfirm}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors text-sm font-medium disabled:opacity-50"
          >
            {saving ? 'Salvando...' : 'Criar família e salvar membro'}
          </button>
        </div>
      </div>
    </div>
  );
}

// Cache simples nome-por-id das opções já buscadas (para o SmartSelect mostrar o rótulo ao selecionar).
const churchOptions = new Map<number, Option>();
const cellOptions = new Map<number, Option>();
