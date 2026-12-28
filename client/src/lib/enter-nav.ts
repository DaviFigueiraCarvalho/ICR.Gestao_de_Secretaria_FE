// Enter vai para o próximo campo; no último, envia (form ou botão [data-enter-submit]).
const FIELDS = 'input:not([type=hidden],[type=button],[type=submit],[type=reset],[type=file]), select, textarea, button[aria-haspopup]';
const BOUNDARY = 'form, [role=dialog], .fixed.inset-0, main';
const usable = (el: HTMLElement) =>
  !(el as HTMLInputElement).disabled && !(el as HTMLInputElement).readOnly && el.tabIndex >= 0 && el.getClientRects().length > 0;
const scopeOf = (el: Element) => el.closest(BOUNDARY) ?? document.body;

export function nextField(from: Element): HTMLElement | null {
  const fields = Array.from(scopeOf(from).querySelectorAll<HTMLElement>(FIELDS)).filter((el) => el === from || usable(el));
  return fields[fields.indexOf(from as HTMLElement) + 1] ?? null;
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
  const el = e.target as HTMLElement;
  // textarea mantém Enter = nova linha; botões mantêm o clique nativo
  if (!el.matches(FIELDS) || el.matches('textarea, button')) return;
  e.preventDefault();
  if (e.repeat) return; // segurar Enter não pode atravessar o formulário e enviar
  const next = nextField(el);
  if (next) return next.focus();
  const form = el.closest('form');
  if (form) return form.requestSubmit();
  Array.from(scopeOf(el).querySelectorAll<HTMLElement>('[data-enter-submit]')).find(usable)?.click();
});
