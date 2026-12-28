import { useState } from 'react';
import { toast } from 'sonner';
import { accessRequestCall } from '../lib/access-request';
import { inputClass, linkClass, primaryClass } from './access-request-styles';
import NewFamilyRequestForm from './NewFamilyRequestForm';

interface Candidate {
  memberId: number;
  name: string;
  churchName: string;
  cellName: string;
}

/** "Requisitar cadastro" da tela de login: acha o membro pelo nome e pede aprovação. */
export default function RequestAccessForm({ onBack }: { onBack: () => void }) {
  const [name, setName] = useState('');
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [isNew, setIsNew] = useState(false);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro inesperado');
    } finally {
      setBusy(false);
    }
  };

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) {
      toast.error('Digite pelo menos 3 letras do nome');
      return;
    }
    void run(async () => {
      const response = await accessRequestCall(`/candidates?name=${encodeURIComponent(name.trim())}`);
      setCandidates(await response.json());
      setSelected(null);
    });
  };

  const send = () => {
    if (![10, 11].includes(phone.replace(/\D/g, '').length)) {
      toast.error('Informe seu WhatsApp com DDD');
      return;
    }
    void run(async () => {
      await accessRequestCall('', { memberId: selected, phone });
      setSent(true);
    });
  };

  if (sent) {
    return (
      <div className="space-y-4">
        <p role="status" className="text-foreground text-sm text-center">
          Pedido enviado. Depois de aprovado, a secretaria envia seu login para o WhatsApp informado.
        </p>
        <button type="button" onClick={onBack} className={linkClass}>Voltar ao login</button>
      </div>
    );
  }

  if (isNew) {
    return (
      <div className="space-y-4">
        <NewFamilyRequestForm initialName={name.trim()} onSent={() => setSent(true)} />
        <button type="button" onClick={() => setIsNew(false)} className={linkClass}>Voltar à busca</button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={search} className="space-y-4">
        <div>
          <label htmlFor="request-name" className="text-foreground/80 text-sm block mb-1">Seu nome</label>
          <input id="request-name" type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)}
            placeholder="Digite seu nome" className={inputClass} />
        </div>
        <button type="submit" disabled={busy} className={primaryClass}>Buscar</button>
      </form>

      {candidates?.length === 0 && (
        <p role="status" className="text-muted-foreground text-sm text-center">
          Ninguém encontrado com esse nome.
        </p>
      )}

      {!!candidates?.length && (
        <fieldset className="space-y-2">
          <legend className="text-foreground/80 text-sm mb-2">Quem é você?</legend>
          {candidates.map((candidate) => (
            <label key={candidate.memberId}
              className="flex items-start gap-3 rounded-lg border border-input px-3 py-2 cursor-pointer has-[:checked]:border-primary">
              <input type="radio" name="candidate" className="accent-primary mt-1"
                checked={selected === candidate.memberId} onChange={() => setSelected(candidate.memberId)} />
              <span>
                <span className="block text-foreground text-sm">{candidate.name}</span>
                <span className="block text-muted-foreground text-xs">{candidate.churchName} · {candidate.cellName}</span>
              </span>
            </label>
          ))}
          <label className="block text-foreground/80 text-sm pt-2">
            Seu WhatsApp (com DDD)
            <input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
              className={`${inputClass} mt-1`} />
          </label>
          <button type="button" onClick={send} disabled={busy || selected === null} className={primaryClass}>
            Requisitar cadastro
          </button>
        </fieldset>
      )}

      {candidates && (
        <button type="button" onClick={() => setIsNew(true)} className={linkClass}>
          Não me encontrei: pedir meu cadastro
        </button>
      )}

      <button type="button" onClick={onBack} className={linkClass}>Voltar ao login</button>
    </div>
  );
}
