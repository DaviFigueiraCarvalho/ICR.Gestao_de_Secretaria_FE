import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'wouter';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { useICRApi } from '../hooks/useICRApi';
import { COSTS, brl, calcular, inputCls, labelCls, num } from '../lib/repass-payment';

/**
 * Calculadora completa (ou valor manual). Ao gerar, a API guarda o cálculo pré-preenchido no cache do servidor
 * e devolve o link compartilhável (abre a calculadora já preenchida, só para pagar, em outro subdomínio).
 * Também dá para pagar aqui mesmo, na rota /repasses/pagar/:id.
 */
interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  churchId: number;
  churchName: string;
  referenceId: number;
  referenceName: string;
}

export default function RepassPaymentDialog({ open, onOpenChange, churchId, churchName, referenceId, referenceName }: Props) {
  const { fetchApi } = useICRApi();
  const [, setLocation] = useLocation();
  const [mode, setMode] = useState<'calc' | 'manual'>('calc');
  const [values, setValues] = useState<Record<string, string>>({});
  const [manual, setManual] = useState('');
  const [busy, setBusy] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);

  const linkUrl = draftId
    ? `${((import.meta.env.VITE_PAY_URL as string | undefined) ?? 'http://localhost:3001').replace(/\/$/, '')}/pagar.html?t=${draftId}`
    : '';

  const calc = useMemo(() => calcular(values), [values]);
  const liquido = mode === 'calc' ? calc.repasse : num(manual);

  useEffect(() => {
    if (open) return;
    setValues({}); setManual(''); setMode('calc'); setDraftId(null);
  }, [open]);

  const setVal = (k: string, v: string) => setValues((prev) => ({ ...prev, [k]: v }));

  const submit = async () => {
    if (mode === 'manual' && num(manual) <= 0) return toast.error('Informe um valor maior que zero');
    if (mode === 'calc' && num(values.arrecadacao ?? '') <= 0) return toast.error('Informe a arrecadação do mês');
    setBusy(true);
    try {
      const costs = Object.fromEntries(COSTS.map(([k]) => [k, num(values[k] ?? '')]));
      const draft = await fetchApi<{ id: string }>('/api/calculadora/rascunho', {
        method: 'POST',
        body: JSON.stringify({
          churchId, reference: referenceId, arrecadacao: num(values.arrecadacao ?? ''), ...costs,
          ...(mode === 'manual' ? { valorManual: num(manual) } : {}),
        }),
      });
      setDraftId(draft.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao preparar o pagamento');
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(linkUrl); toast.success('Link copiado'); }
    catch { toast.error('Selecione e copie o link manualmente'); }
  };

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Repasse de ${churchName} (${referenceName}) — ${brl(liquido)}. Pague pelo link: ${linkUrl}`)}`;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card border-border text-foreground sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Repasse — {churchName}</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {referenceName}. {draftId ? 'Link de pagamento gerado.' : 'Calcule o repasse e gere o link de pagamento.'}
          </DialogDescription>
        </DialogHeader>

        {draftId ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Envie o link para quem vai pagar. Ele abre a calculadora já preenchida ({brl(liquido)}), só para pagar com Pix ou cartão, sem login. Vale por 7 dias.
            </p>
            <input readOnly value={linkUrl} onFocus={(e) => e.currentTarget.select()} className={inputCls} aria-label="Link de pagamento" />
            <div className="flex flex-wrap gap-2">
              <Button onClick={copyLink} className="bg-[#009ee3] hover:bg-[#0088c7] text-white">Copiar link</Button>
              <Button asChild variant="outline" className="border-border bg-transparent text-foreground">
                <a href={whatsapp} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              </Button>
              <Button variant="outline" onClick={() => { onOpenChange(false); setLocation(`/repasses/pagar/${draftId}`); }} className="border-border bg-transparent text-foreground">
                Pagar agora aqui
              </Button>
            </div>
          </div>
        ) : (
        <div className="space-y-4">
          <div className="flex gap-2">
            {(['calc', 'manual'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm ${mode === m ? 'border-brand bg-brand/10 text-foreground' : 'border-border text-muted-foreground'}`}>
                {m === 'calc' ? 'Calculadora' : 'Valor manual'}
              </button>
            ))}
          </div>

          {mode === 'calc' ? (
            <div className="space-y-3">
              <div>
                <label className={labelCls}>Arrecadação do mês (dízimos e ofertas) *</label>
                <input className={inputCls} type="number" min="0" step="0.01" placeholder="0,00" value={values.arrecadacao ?? ''} onChange={(e) => setVal('arrecadacao', e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {COSTS.map(([k, label]) => (
                  <div key={k}>
                    <label className={labelCls}>{label}</label>
                    <input className={inputCls} type="number" min="0" step="0.01" placeholder="0,00" value={values[k] ?? ''} onChange={(e) => setVal(k, e.target.value)} />
                  </div>
                ))}
              </div>
              <dl className="rounded-lg border border-border p-3 text-sm space-y-1">
                <div className="flex justify-between"><dt>Despesas</dt><dd>− {brl(calc.despesas)}</dd></div>
                <div className="flex justify-between"><dt>Reserva (20%)</dt><dd>− {brl(calc.reserva)}</dd></div>
                <div className="flex justify-between"><dt>Saldo</dt><dd>{brl(calc.saldo)}</dd></div>
                <div className="flex justify-between font-semibold"><dt>Repasse</dt><dd>{brl(calc.repasse)}</dd></div>
              </dl>
            </div>
          ) : (
            <div>
              <label className={labelCls}>Valor do repasse (R$) *</label>
              <input className={inputCls} type="number" min="0" step="0.01" placeholder="0,00" value={manual} onChange={(e) => setManual(e.target.value)} />
            </div>
          )}
        </div>
        )}

        <DialogFooter className="sm:items-center">
          {draftId ? (
            <Button variant="outline" onClick={() => onOpenChange(false)} className="border-border bg-transparent text-foreground">Fechar</Button>
          ) : (
            <>
              <span className="text-sm text-muted-foreground mr-auto">
                {liquido > 0 ? <>Repasse: <strong className="text-foreground">{brl(liquido)}</strong></> : null}
              </span>
              <Button variant="outline" onClick={() => onOpenChange(false)} className="border-border bg-transparent text-foreground">Cancelar</Button>
              <Button data-enter-submit onClick={submit} disabled={busy} className="bg-[#009ee3] hover:bg-[#0088c7] text-white">
                {busy ? 'Gerando…' : 'Gerar link de pagamento'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
