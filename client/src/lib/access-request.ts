/** Tipos e chamadas públicas do "Requisitar cadastro". */
import { API_BASE } from './api-config';

export interface NewPerson {
  name: string;
  birthDate: string;
  phone?: string | null;
}

export interface NewFamilyRequest {
  gender: 1 | 2;
  requester: NewPerson;
  spouse?: NewPerson | null;
  weddingDate?: string | null;
  churchId: number;
  cellId?: number | null;
}

export interface ChurchOption {
  id: number;
  name: string;
  cells: Array<{ id: number; name: string }>;
}

export async function accessRequestCall(path: string, body?: unknown) {
  const response = await fetch(`${API_BASE}/api/v1/access-requests${path}`, body === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (response.status === 429) throw new Error('Muitas tentativas. Aguarde um minuto.');
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.message || error.detail || 'Não foi possível concluir. Tente novamente.');
  }
  return response;
}
