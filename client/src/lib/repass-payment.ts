/** Helpers do checkout transparente do Mercado Pago e da calculadora de repasse. */
export const MP_PUBLIC_KEY = (import.meta.env.VITE_MP_PUBLIC_KEY as string | undefined) ?? '';
// Estimativa só para exibir; o valor cobrado final vem da API (MP_FEE_*_PERCENT).
export const FEE = { pix: 0.99, card: 4.98 } as const;

export const COSTS = [
  ['aluguel', 'Aluguel'], ['luz', 'Luz'], ['agua', 'Água'], ['materialLimpeza', 'Material de limpeza'],
  ['iptu', 'IPTU'], ['internet', 'Internet'], ['contador', 'Contador'], ['alarme', 'Alarme'],
] as const;
export type CostKey = (typeof COSTS)[number][0];

export const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
export const num = (v: string) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export const bruto = (liquido: number, taxa: number) => Math.ceil((liquido / (1 - taxa / 100)) * 100) / 100;

/** Mesma regra da planilha (CalculadoraService.Calcular na API): min(saldo, 15% da arrecadação), mínimo 150. */
export function calcular(values: Record<string, string>) {
  const arrecadacao = num(values.arrecadacao ?? '');
  const reserva = arrecadacao * 0.2;
  const despesas = COSTS.reduce((s, [k]) => s + num(values[k] ?? ''), 0);
  const saldo = arrecadacao - despesas - reserva;
  const repasse = round2(Math.max(Math.min(saldo, arrecadacao * 0.15), 150));
  return { arrecadacao, despesas: round2(despesas), reserva: round2(reserva), saldo: round2(saldo), repasse };
}

export function loadMercadoPagoSdk(): Promise<void> {
  if ((window as any).MercadoPago) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://sdk.mercadopago.com/js/v2';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Não foi possível carregar o Mercado Pago'));
    document.head.append(s);
  });
}

export type Card = { number: string; name: string; exp: string; cvv: string; cpf: string };
export async function buildCardPayload(card: Card) {
  await loadMercadoPagoSdk();
  const mp = new (window as any).MercadoPago(MP_PUBLIC_KEY, { locale: 'pt-BR' });
  const digits = card.number.replace(/\D/g, '');
  const [mm, yy] = card.exp.split('/');
  const cpf = card.cpf.replace(/\D/g, '');
  if (digits.length < 13 || !mm || !yy || card.cvv.length < 3 || !card.name.trim() || cpf.length !== 11) throw new Error('Confira os dados do cartão.');
  const methods = await mp.getPaymentMethods({ bin: digits.slice(0, 8) });
  const paymentMethodId = methods?.results?.[0]?.id as string | undefined;
  if (!paymentMethodId) throw new Error('Bandeira do cartão não reconhecida.');
  const tk = await mp.createCardToken({
    cardNumber: digits, cardholderName: card.name.trim(), cardExpirationMonth: mm.padStart(2, '0'),
    cardExpirationYear: yy.length === 2 ? `20${yy}` : yy, securityCode: card.cvv,
    identificationType: 'CPF', identificationNumber: cpf,
  }).catch((e: any) => { throw new Error(typeof e === 'string' ? e : e?.message || e?.[0]?.description || 'Não foi possível validar o cartão.'); });
  if (!tk?.id) throw new Error('Não foi possível validar o cartão.');
  // O SDK v2 gera o Device ID sozinho em window.MP_DEVICE_SESSION_ID
  return { cardToken: tk.id as string, paymentMethodId, deviceId: (window as any).MP_DEVICE_SESSION_ID as string | undefined };
}

export const maskCard = (v: string) => v.replace(/\D/g, '').slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
export const maskExp = (v: string) => { const d = v.replace(/\D/g, '').slice(0, 4); return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d; };
export const maskCpf = (v: string) => v.replace(/\D/g, '').slice(0, 11)
  .replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');


export const inputCls = 'w-full bg-background border border-input rounded-lg px-3 py-2 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40';
export const labelCls = 'text-foreground/80 text-xs block mb-1';
