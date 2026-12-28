import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { accessRequestCall, type ChurchOption, type NewPerson } from '../lib/access-request';
import { inputClass, primaryClass } from './access-request-styles';

const emptyPerson = { name: '', birthDate: '', phone: '' };

function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block text-foreground/80 text-sm">
      {label}
      <input {...props} className={`${inputClass} mt-1`} />
    </label>
  );
}

/** Para quem não se achou na busca: os dados da própria família, que a secretaria confere antes de cadastrar. */
export default function NewFamilyRequestForm({ initialName, onSent }: { initialName: string; onSent: () => void }) {
  const [churches, setChurches] = useState<ChurchOption[]>([]);
  const [gender, setGender] = useState<'' | 1 | 2>('');
  const [requester, setRequester] = useState({ ...emptyPerson, name: initialName });
  const [married, setMarried] = useState(false);
  const [spouse, setSpouse] = useState(emptyPerson);
  const [weddingDate, setWeddingDate] = useState('');
  const [churchId, setChurchId] = useState('');
  const [cellId, setCellId] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    accessRequestCall('/churches')
      .then((response) => response.json())
      .then(setChurches)
      .catch((err) => toast.error(err.message));
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const person = (p: NewPerson) => ({ ...p, phone: p.phone || null });
      await accessRequestCall('/new-family', {
        gender,
        requester: person(requester),
        spouse: married ? person(spouse) : null,
        weddingDate: married && weddingDate ? weddingDate : null,
        churchId: Number(churchId),
        cellId: cellId ? Number(cellId) : null,
      });
      onSent();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro inesperado');
      setBusy(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);
  const cells = churches.find((church) => String(church.id) === churchId)?.cells ?? [];

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-muted-foreground text-sm text-center">Preencha seus dados. A secretaria confere antes de cadastrar.</p>
      <Field label="Seu nome completo" required minLength={3} autoComplete="name" value={requester.name}
        onChange={(e) => setRequester({ ...requester, name: e.target.value })} />
      <label className="block text-foreground/80 text-sm">
        Gênero
        <select required value={gender} onChange={(e) => setGender(Number(e.target.value) as 1 | 2)} className={`${inputClass} mt-1`}>
          <option value="" disabled>Selecione</option>
          <option value={1}>Homem</option>
          <option value={2}>Mulher</option>
        </select>
      </label>
      <Field label="Data de nascimento" type="date" required max={today} value={requester.birthDate}
        onChange={(e) => setRequester({ ...requester, birthDate: e.target.value })} />
      <Field label="Seu WhatsApp (com DDD)" type="tel" required value={requester.phone}
        onChange={(e) => setRequester({ ...requester, phone: e.target.value })} />
      <label className="block text-foreground/80 text-sm">
        Igreja
        <select required value={churchId} onChange={(e) => { setChurchId(e.target.value); setCellId(''); }} className={`${inputClass} mt-1`}>
          <option value="" disabled>Selecione</option>
          {churches.map((church) => <option key={church.id} value={church.id}>{church.name}</option>)}
        </select>
      </label>
      <label className="block text-foreground/80 text-sm">
        Célula (se souber)
        <select value={cellId} onChange={(e) => setCellId(e.target.value)} disabled={!churchId} className={`${inputClass} mt-1`}>
          <option value="">Não sei</option>
          {cells.map((cell) => <option key={cell.id} value={cell.id}>{cell.name}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 text-foreground/80 text-sm cursor-pointer">
        <input type="checkbox" checked={married} onChange={(e) => setMarried(e.target.checked)} className="accent-primary w-4 h-4" />
        Sou casado(a)
      </label>
      {married && (
        <fieldset className="space-y-4">
          <legend className="text-foreground text-sm font-semibold mb-2">Seu cônjuge</legend>
          <Field label="Nome completo" required minLength={3} value={spouse.name}
            onChange={(e) => setSpouse({ ...spouse, name: e.target.value })} />
          <Field label="Data de nascimento" type="date" required max={today} value={spouse.birthDate}
            onChange={(e) => setSpouse({ ...spouse, birthDate: e.target.value })} />
          <Field label="WhatsApp (opcional)" type="tel" value={spouse.phone}
            onChange={(e) => setSpouse({ ...spouse, phone: e.target.value })} />
          <Field label="Data do casamento (opcional)" type="date" max={today} value={weddingDate}
            onChange={(e) => setWeddingDate(e.target.value)} />
        </fieldset>
      )}
      <button type="submit" disabled={busy} className={primaryClass}>Enviar pedido de cadastro</button>
    </form>
  );
}
