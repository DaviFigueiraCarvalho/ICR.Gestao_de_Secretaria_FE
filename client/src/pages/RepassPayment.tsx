import { useEffect, useRef, useState } from 'react';
import { useLocation, useRoute } from 'wouter';
import { toast } from 'sonner';
import ICRLayout from '../components/ICRLayout';
import { Button } from '../components/ui/button';
import { useICRApi } from '../hooks/useICRApi';
import { useRealtimeRefresh } from '../contexts/RealtimeContext';
import {
  FEE, MP_PUBLIC_KEY, bruto, brl, buildCardPayload, inputCls, labelCls, maskCard, maskCpf, maskExp, type Card,
} from '../lib/repass-payment';

/**
 * /repasses/pagar/:id — versão pré-preenchida do cálculo (guardada no cache da API) com checkout transparente.
 * Depois que o Mercado Pago confirma o pagamento, o cálculo vira repasse e calculadora no banco.
 */
interface Draft {
  id: string; churchId: number; reference: number; churchName: string; referenceName: string;
  arrecadacao: number; reserva: number; valorRepasse: number; manual: boolean; expiresAt: string;
  aluguel: number; luz: number; agua: number; materialLimpeza: number; iptu: number; internet: number; contador: number; alarme: number;
}
type Result = { valorCobrado: number; status: string; repassId?: number | null; pixQrCode?: string | null; pixQrCodeBase64?: string | null };

export default function RepassPayment() {
  const [, params] = useRoute('/repasses/pagar/:id');
  const [, setLocation] = useLocation();
  const { fetchApi } = useICRApi();
  const id = params?.id ?? '';

  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [method, setMethod] = useState<'pix' | 'card'>('pix');
  const [email, setEmail] = useState('');
  const [card, setCard] = useState<Card>({ number: '', name: '', exp: '', cvv: '', cpf: '' });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [paid, setPaid] = useState(false);
  const paidRef = useRef(false);
  const isLocalHost = window.location.hostname === 'localhost';

  useEffect(() => {
    let cancelled = false;
    fetchApi<Draft>(`/api/calculadora/rascunho/${id}`)
      .then((d) => { if (!cancelled) setDraft(d); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Cálculo não encontrado'); });
    return () => { cancelled = true; };
  }, [fetchApi, id]);

  const checkPaid = async () => {
    if (!draft || paidRef.current) return;
    try {
      const s = await fetchApi<{ paid: boolean }>(`/api/calculadora/status?churchId=${draft.churchId}&reference=${draft.reference}`);
      if (s.paid && !paidRef.current) { paidRef.current = true; setPaid(true); }
    } catch { /* próximo ciclo */ }
  };
  // O Pix é confirmado pela API (job/webhook/consulta): a tela recebe o aviso na hora e a consulta de 5 s é reserva
  useRealtimeRefresh(['repasses', 'calculadora'], () => { if (result && !paid) void checkPaid(); });
  useEffect(() => {
    if (!result || paid || result.repassId) return;
    const t = setInterval(() => void checkPaid(), 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, paid, draft]);

  const liquido = draft?.valorRepasse ?? 0;
  const total = liquido > 0 ? bruto(liquido, FEE[method]) : 0;

  const pay = async () => {
    if (!draft) return;
    if (!isLocalHost && !/^\S+@\S+\.\S+$/.test(email.trim())) return toast.error('Informe um e-mail válido para o pagador');
    setBusy(true);
    try {
      const cardData = method === 'card' ? await buildCardPayload(card) : {};
      const res = await fetchApi<Result>(`/api/calculadora/rascunho/${id}/pagar`, {
        method: 'POST', body: JSON.stringify({ method, payerEmail: email.trim(), ...cardData }),
      });
      setResult(res);
      if (res.repassId) { paidRef.current = true; setPaid(true); }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao criar o pagamento');
    } finally {
      setBusy(false);
    }
  };

  const copyPix = async () => {
    try { await navigator.clipboard.writeText(result?.pixQrCode ?? ''); toast.success('Código Pix copiado'); }
    catch { toast.error('Não foi possível copiar o código'); }
  };

  const back = () => setLocation('/repasses');

  // Link compartilhável: abre a calculadora já preenchida, só para pagar, no outro subdomínio (sem login)
  const copyLink = async () => {
    const base = ((import.meta.env.VITE_PAY_URL as string | undefined) ?? 'http://localhost:3001').replace(/\/$/, '');
    const url = `${base}/pagar.html?t=${id}`;
    try { await navigator.clipboard.writeText(url); toast.success('Link copiado'); }
    catch { window.prompt('Copie o link de pagamento:', url); }
  };

  return (
    <ICRLayout title="Pagamento do repasse">
      <div className="max-w-xl mx-auto space-y-5">
        {error ? (
          <div className="rounded-lg border border-border p-6 text-center space-y-3">
            <p className="text-sm">{error}</p>
            <Button onClick={back}>Voltar para Repasses</Button>
          </div>
        ) : !draft ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : (
          <>
            <div className="rounded-lg border border-border bg-card p-4 space-y-1 text-sm">
              <p className="font-semibold">{draft.churchName} — {draft.referenceName}</p>
              {draft.manual ? (
                <div className="flex justify-between"><span>Valor informado</span><span>{brl(draft.valorRepasse)}</span></div>
              ) : (
                <>
                  <div className="flex justify-between"><span>Arrecadação</span><span>{brl(draft.arrecadacao)}</span></div>
                  <div className="flex justify-between"><span>Despesas</span>
                    <span>− {brl(draft.aluguel + draft.luz + draft.agua + draft.materialLimpeza + draft.iptu + draft.internet + draft.contador + draft.alarme)}</span></div>
                  <div className="flex justify-between"><span>Reserva (20%)</span><span>− {brl(draft.reserva)}</span></div>
                  <div className="flex justify-between font-semibold"><span>Repasse</span><span>{brl(draft.valorRepasse)}</span></div>
                </>
              )}
            </div>

            {paid ? (
              <div className="rounded-lg border border-border p-6 text-center space-y-3">
                <div className="text-3xl">✓</div>
                <p className="font-semibold">Pagamento confirmado</p>
                <p className="text-sm text-muted-foreground">O repasse de {draft.churchName} em {draft.referenceName} foi registrado.</p>
                <Button onClick={back}>Voltar para Repasses</Button>
              </div>
            ) : result ? (
              <div className="rounded-lg border border-border p-6 text-center space-y-3">
                {result.pixQrCodeBase64 ? (
                  <>
                    <p className="text-sm">Pague <strong>{brl(result.valorCobrado)}</strong> com Pix lendo o QR Code:</p>
                    <img alt="QR Code Pix" className="mx-auto size-52 rounded bg-white p-2" src={`data:image/png;base64,${result.pixQrCodeBase64}`} />
                    <Button variant="outline" onClick={copyPix} className="border-border bg-transparent text-foreground">Copiar código Pix</Button>
                  </>
                ) : (
                  <p className="text-sm">Pagamento em análise ({result.status}).</p>
                )}
                <p className="text-xs text-muted-foreground">Aguardando confirmação do pagamento…</p>
              </div>
            ) : (
              <div className="rounded-lg border border-border bg-card p-4 space-y-4">
                <div className="flex gap-2">
                  {(['pix', 'card'] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setMethod(m)}
                      className={`flex-1 rounded-lg border px-3 py-2 text-sm ${method === m ? 'border-brand bg-brand/10 text-foreground' : 'border-border text-muted-foreground'}`}>
                      {m === 'pix' ? 'Pix' : 'Cartão à vista'}
                    </button>
                  ))}
                </div>
                <div>
                  <label className={labelCls}>E-mail do pagador {isLocalHost ? '(opcional em dev)' : '*'}</label>
                  <input className={inputCls} type="email" placeholder="financeiro@igreja.com.br" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                {method === 'card' && (MP_PUBLIC_KEY ? (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2"><label className={labelCls}>Número do cartão</label>
                      <input className={inputCls} inputMode="numeric" autoComplete="cc-number" value={card.number} onChange={(e) => setCard({ ...card, number: maskCard(e.target.value) })} /></div>
                    <div className="col-span-2"><label className={labelCls}>Nome impresso</label>
                      <input className={inputCls} autoComplete="cc-name" value={card.name} onChange={(e) => setCard({ ...card, name: e.target.value })} /></div>
                    <div><label className={labelCls}>Validade (MM/AA)</label>
                      <input className={inputCls} inputMode="numeric" autoComplete="cc-exp" value={card.exp} onChange={(e) => setCard({ ...card, exp: maskExp(e.target.value) })} /></div>
                    <div><label className={labelCls}>CVV</label>
                      <input className={inputCls} inputMode="numeric" autoComplete="cc-csc" value={card.cvv} onChange={(e) => setCard({ ...card, cvv: e.target.value.replace(/\D/g, '').slice(0, 4) })} /></div>
                    <div className="col-span-2"><label className={labelCls}>CPF do titular</label>
                      <input className={inputCls} inputMode="numeric" value={card.cpf} onChange={(e) => setCard({ ...card, cpf: maskCpf(e.target.value) })} /></div>
                  </div>
                ) : (
                  <p className="text-xs text-amber-500">Cartão indisponível: defina VITE_MP_PUBLIC_KEY (chave pública do Mercado Pago).</p>
                ))}
                <div className="flex items-center gap-2">
                  <span className="text-sm text-muted-foreground mr-auto">Total a pagar: <strong className="text-foreground">{brl(total)}</strong> (taxa incluída)</span>
                  <Button variant="outline" onClick={copyLink} className="border-border bg-transparent text-foreground">Copiar link</Button>
                  <Button variant="outline" onClick={back} className="border-border bg-transparent text-foreground">Cancelar</Button>
                  <Button data-enter-submit onClick={pay} disabled={busy || (method === 'card' && !MP_PUBLIC_KEY)} className="bg-[#009ee3] hover:bg-[#0088c7] text-white">
                    {busy ? 'Processando…' : method === 'pix' ? 'Gerar Pix' : `Pagar ${brl(total)}`}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </ICRLayout>
  );
}
