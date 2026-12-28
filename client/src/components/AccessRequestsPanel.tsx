import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import CredentialsNotice, { type Credentials } from './CredentialsNotice';
import { useRealtimeRefresh } from '../contexts/RealtimeContext';
import { useICRApi } from '../hooks/useICRApi';

interface AccessRequest {
  id: number;
  name: string;
  churchName: string;
  cellName: string;
  newFamily?: unknown;
  phone: string;
  registeredPhone?: string | null;
}

// compara DDD + número, sem o 55 do cadastro
const isOtherPhone = ({ phone, registeredPhone }: AccessRequest) =>
  !!registeredPhone && !registeredPhone.replace(/\D/g, '').endsWith(phone);

/** Pedidos feitos em "Requisitar cadastro". Não aparece quando não há nada a fazer. */
export default function AccessRequestsPanel({ onApproved }: { onApproved: () => void }) {
  const { fetchApi } = useICRApi();
  const [, navigate] = useLocation();
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [approved, setApproved] = useState<Credentials | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await fetchApi<AccessRequest[]>('/api/v1/access-requests');
      setRequests(Array.isArray(result) ? result : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar pedidos de cadastro');
    }
  }, [fetchApi]);

  useEffect(() => { void load(); }, [load]);
  useRealtimeRefresh(['access-requests'], () => { void load(); });

  const act = async (id: number, action: () => Promise<void>) => {
    setBusyId(id);
    try {
      await action();
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao responder o pedido');
    } finally {
      setBusyId(null);
    }
  };

  const approve = (request: AccessRequest) => act(request.id, async () => {
    setApproved(await fetchApi<Credentials>(`/api/v1/access-requests/${request.id}/approve`, { method: 'POST' }));
    onApproved();
  });

  const reject = (request: AccessRequest) => {
    if (!window.confirm(`Recusar o pedido de ${request.name}?`)) return;
    void act(request.id, async () => {
      await fetchApi(`/api/v1/access-requests/${request.id}`, { method: 'DELETE' });
    });
  };

  if (!requests.length && !approved) return null;

  return (
    <section className="bg-card border border-border rounded-xl p-4 mb-4 space-y-3" aria-label="Pedidos de cadastro">
      <h2 className="text-foreground font-semibold text-sm">Pedidos de cadastro ({requests.length})</h2>

      {approved && <CredentialsNotice credentials={approved} onClose={() => setApproved(null)} />}

      <ul className="divide-y divide-border">
        {requests.map((request) => (
          <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div>
              <p className="text-foreground text-sm">{request.name}</p>
              <p className="text-muted-foreground text-xs">
                {[request.newFamily ? 'Cadastro novo' : null, request.churchName, request.cellName].filter(Boolean).join(' · ')}
              </p>
              <p className="text-muted-foreground text-xs">WhatsApp informado: {request.phone}</p>
              {isOtherPhone(request) && (
                <p className="text-destructive text-xs">
                  Diferente do cadastrado ({request.registeredPhone}). Confirme quem é antes de aprovar.
                </p>
              )}
            </div>
            <div className="flex gap-2 text-sm">
              <button type="button" disabled={busyId !== null}
                onClick={() => request.newFamily ? navigate(`/families?accessRequest=${request.id}`) : approve(request)}
                className="rounded-lg bg-primary px-3 py-1.5 text-primary-foreground disabled:opacity-50">
                {request.newFamily ? 'Revisar cadastro' : 'Aprovar'}
              </button>
              <button type="button" onClick={() => reject(request)} disabled={busyId !== null}
                className="rounded-lg border border-input px-3 py-1.5 text-muted-foreground disabled:opacity-50">Recusar</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
