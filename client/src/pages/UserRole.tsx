import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRealtimeRefresh } from '../contexts/RealtimeContext';
import { Plus as PlusIcon, ShieldCheck as ShieldCheckIcon, X as XIcon } from 'lucide-react';
import ICRLayout from '../components/ICRLayout';
import SmartSelect, { SmartSelectOption } from '../components/SmartSelect';
import CRUDTable, { Column } from '../components/CRUDTable';
import MultiSelect from '../components/MultiSelect';
import { Cell, Church, Member, useICRApi } from '../hooks/useICRApi';
import { useICRAuth } from '../contexts/ICRAuthContext';
import { getScopeLevel } from '../lib/scope-access';
import { settledValue } from '@/lib/utils';
import { buildPaginatedListEndpoint } from '../lib/paginated-list-query';
import { toast } from 'sonner';

import { fetchAllPages } from '../lib/fetch-all-pages';
import { searchPage, mergeById } from '../lib/search';
import AccessRequestsPanel from '../components/AccessRequestsPanel';
interface Usuario {
  id: number;
  username: string;
  memberId: number | null;
  memberName: string | null;
  scope: number;
}

interface Role {
  id: number;
  name: string;
  minimalScope: number;
  active: boolean;
  description?: string;
}

interface UsuarioForm {
  username: string;
  password: string;
  memberId: number | '';
  scope: number;
}

interface RoleForm {
  name: string;
  minimalScope: number;
  description: string;
  active: boolean;
}

function scopeLabel(scope: number): string {
  if (scope === 0) return 'Local';
  if (scope === 1) return 'Área';
  if (scope === 2) return 'Federação';
  return '-';
}

function toStringOrDash(value: unknown): string {
  if (value === null || value === undefined) return '-';
  const text = String(value).trim();
  return text.length > 0 ? text : '-';
}

function normalizeRoles(payload: unknown): Role[] {
  const rawList = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { content?: unknown[] }).content)
      ? (payload as { content: unknown[] }).content
      : [];

  return rawList
    .map((item, index) => {
      const row = (item ?? {}) as Record<string, unknown>;
      const numericId = Number(row.id);
      return {
        id: Number.isFinite(numericId) && numericId > 0 ? numericId : index + 1,
        name: toStringOrDash(row.name),
        minimalScope: Number.isFinite(Number(row.minimalScope)) ? Number(row.minimalScope) : 2,
        active: row.active !== false,
        description: typeof row.description === 'string' ? row.description : undefined,
      };
    })
    .filter((role) => role.id > 0);
}

const initialForm: UsuarioForm = {
  username: '',
  password: '',
  memberId: '',
  scope: 2,
};

const initialRoleForm: RoleForm = {
  name: '',
  minimalScope: 2,
  description: '',
  active: true,
};

export default function Usuarios() {
  const { fetchApi } = useICRApi();
  const { user } = useICRAuth();
  const scopeLevel = getScopeLevel(user?.scope, user?.username);
  const isLocalScope = scopeLevel === 'local';
  const [data, setData] = useState<Usuario[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<Usuario | null>(null);
  const [form, setForm] = useState<UsuarioForm>(initialForm);
  const [saving, setSaving] = useState(false);
  const [showRolesModal, setShowRolesModal] = useState(false);
  const [rolesUser, setRolesUser] = useState<Usuario | null>(null);
  const [assignedRoleIds, setAssignedRoleIds] = useState<number[]>([]);
  const [savingRoleId, setSavingRoleId] = useState<number | null>(null);
  const [showRolesManagerModal, setShowRolesManagerModal] = useState(false);
  const [showRoleFormModal, setShowRoleFormModal] = useState(false);
  const [editRoleItem, setEditRoleItem] = useState<Role | null>(null);
  const [roleForm, setRoleForm] = useState<RoleForm>(initialRoleForm);
  const [savingRole, setSavingRole] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [selectedChurchId, setSelectedChurchId] = useState<number | undefined>(() =>
    isLocalScope && typeof user?.churchId === 'number' ? user.churchId : undefined,
  );
  const [selectedCellId, setSelectedCellId] = useState<number | undefined>();
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const latestUsersRequestRef = useRef(0);

  const activeRoles = useMemo(() => roles.filter((role) => role.active), [roles]);
  const usersEndpoint = useMemo(() => {
    const hasFilter = typeof selectedChurchId === 'number' || typeof selectedCellId === 'number';
    return buildPaginatedListEndpoint(
      hasFilter ? '/api/user-roles/filter' : '/api/user-roles/users',
      {
        pageNumber: page,
        pageQuantity: pageSize,
        querySearch: debouncedSearchTerm,
        filters: hasFilter ? { churchId: selectedChurchId, cellId: selectedCellId } : undefined,
      },
    );
  }, [debouncedSearchTerm, page, pageSize, selectedCellId, selectedChurchId]);

  const loadUsers = useCallback(async () => {
    const requestId = ++latestUsersRequestRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const result = await fetchApi<Usuario[]>(usersEndpoint);
      if (requestId !== latestUsersRequestRef.current) return;

      const users = result;
      if (page > 1 && users.length === 0) {
        setPage((currentPage) => Math.max(1, currentPage - 1));
        return;
      }

      setData(users);
      setHasNextPage(users.length === pageSize);
    } catch (err) {
      if (requestId === latestUsersRequestRef.current) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar usuários');
      }
    } finally {
      if (requestId === latestUsersRequestRef.current) {
        setIsLoading(false);
      }
    }
  }, [fetchApi, page, pageSize, usersEndpoint]);

  const fetchMemberItems = async (page: number, query: string): Promise<SmartSelectOption[]> => {
    const results = await searchPage<Member>(fetchApi, '/api/members', page, query);
    const memberResults = results;
    setMembers((previousMembers) => mergeById(previousMembers, memberResults));

    return memberResults.map((member) => ({
      id: member.id,
      name: member.name,
    }));
  };

  const copyCredentials = async (username: string, password: string, memberId: number | '') => {
    let member = members.find((item) => item.id === memberId);

    if (!member && memberId) {
      try {
        member = await fetchApi<Member>(`/api/members/${memberId}`);
        setMembers((previousMembers) => [
          ...previousMembers.filter((item) => item.id !== member!.id),
          member!,
        ]);
      } catch {
        // As credenciais continuam úteis mesmo se os dados do membro não puderem ser carregados.
      }
    }

    const recipientName = member?.name || 'Secretário(a)';
    const churchName = member?.familyChurchName || 'sua igreja';
    const credentials = `${recipientName} de ${churchName}

seu login de acesso ao programa de Sistema de Gestão de Secretaria é
Usuário:
${username}
Senha:
${password}

acesse em: https://app.icravivalista.com.br/login`;

    if (!navigator.clipboard?.writeText) {
      throw new Error('A cópia automática não está disponível neste navegador');
    }

    await navigator.clipboard.writeText(credentials);
    toast.success('Credenciais copiadas para a área de transferência');
  };

  const loadLookups = async () => {
    try {
      const [rolesResult] = await Promise.allSettled([
        fetchAllPages<unknown>(fetchApi, '/api/user-roles/roles'),
      ]);

      setRoles(normalizeRoles(settledValue(rolesResult)));
    } catch {
      // User list can still be used even if lookups fail.
    }
  };

  useEffect(() => {
    void loadUsers();

    return () => {
      latestUsersRequestRef.current += 1;
    };
  }, [loadUsers]);

  useRealtimeRefresh(['user-roles'], () => { void loadUsers(); });

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setPage(1);
      setDebouncedSearchTerm(searchTerm.trim());
    }, 500);

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm]);

  useEffect(() => {
    void loadLookups();
  }, []);

  useEffect(() => {
    if (isLocalScope && typeof user?.churchId === 'number') {
      setSelectedChurchId(user.churchId);
      setPage(1);
    }
  }, [isLocalScope, user?.churchId]);

  const openAdd = () => {
    setEditItem(null);
    setForm(initialForm);
    setShowModal(true);
  };

  const openEdit = (item: Usuario) => {
    setEditItem(item);
    setForm({
      username: item.username,
      password: '',
      memberId: item.memberId ?? '',
      scope: item.scope,
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.username.trim()) {
      toast.error('Usuário é obrigatório');
      return;
    }

    if (!editItem && !form.password.trim()) {
      toast.error('Senha é obrigatória para novo usuário');
      return;
    }

    setSaving(true);
    try {
      if (editItem) {
        const body: Record<string, unknown> = {
          username: form.username,
          scope: form.scope,
          memberId: form.memberId ? Number(form.memberId) : null,
        };

        if (form.password.trim()) {
          body.passwordHash = form.password;
        }

        await fetchApi(`/api/user-roles/users/${editItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        toast.success('Usuário atualizado com sucesso');
      } else {
        await fetchApi('/api/user-roles/users', {
          method: 'POST',
          body: JSON.stringify({
            username: form.username,
            password: form.password,
            scope: form.scope,
            memberId: form.memberId ? Number(form.memberId) : null,
          }),
        });
        toast.success('Usuário criado com sucesso');
      }

      if (form.password.trim()) {
        try {
          await copyCredentials(form.username, form.password, form.memberId);
        } catch (clipboardError) {
          toast.error(clipboardError instanceof Error ? clipboardError.message : 'Não foi possível copiar as credenciais');
        }
      }

      setShowModal(false);
      await loadUsers();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar usuário');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: Usuario) => {
    await fetchApi(`/api/user-roles/users/${item.id}`, { method: 'DELETE' });
    await loadUsers();
  };

  const openRolesModal = async (item: Usuario) => {
    setRolesUser(item);
    setShowRolesModal(true);
    try {
      const result = await fetchAllPages<unknown>(fetchApi, `/api/user-roles/users/${item.id}/roles`);
      const normalized = normalizeRoles(result);
      setAssignedRoleIds(normalized.map((role) => role.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao carregar cargos do usuário');
      setAssignedRoleIds([]);
    }
  };

  const toggleRole = async (roleId: number, assigned: boolean) => {
    if (!rolesUser) return;

    setSavingRoleId(roleId);
    try {
      await fetchApi(`/api/user-roles/assign?userId=${rolesUser.id}&roleId=${roleId}`, {
        method: assigned ? 'DELETE' : 'POST',
      });

      setAssignedRoleIds((prev) => {
        if (assigned) return prev.filter((id) => id !== roleId);
        if (prev.includes(roleId)) return prev;
        return [...prev, roleId];
      });
      toast.success(assigned ? 'Cargo removido com sucesso' : 'Cargo atribuído com sucesso');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao atualizar cargo');
    } finally {
      setSavingRoleId(null);
    }
  };

  const openAddRole = () => {
    setEditRoleItem(null);
    setRoleForm(initialRoleForm);
    setShowRoleFormModal(true);
  };

  const openEditRole = (role: Role) => {
    setEditRoleItem(role);
    setRoleForm({
      name: role.name,
      minimalScope: role.minimalScope,
      description: role.description ?? '',
      active: role.active,
    });
    setShowRoleFormModal(true);
  };

  const handleSaveRole = async () => {
    if (!roleForm.name.trim()) {
      toast.error('Nome do cargo é obrigatório');
      return;
    }

    setSavingRole(true);
    try {
      const body = {
        name: roleForm.name,
        minimalScope: roleForm.minimalScope,
        description: roleForm.description.trim() || null,
        active: roleForm.active,
      };

      if (editRoleItem) {
        await fetchApi(`/api/user-roles/roles/${editRoleItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        toast.success('Cargo atualizado com sucesso');
      } else {
        await fetchApi('/api/user-roles/roles', {
          method: 'POST',
          body: JSON.stringify(body),
        });
        toast.success('Cargo criado com sucesso');
      }

      setShowRoleFormModal(false);
      await loadLookups();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar cargo');
    } finally {
      setSavingRole(false);
    }
  };

  const handleDeleteRole = async (role: Role) => {
    setDeletingRoleId(role.id);
    try {
      await fetchApi(`/api/user-roles/roles/${role.id}`, { method: 'DELETE' });
      toast.success('Cargo removido com sucesso');
      await loadLookups();
      setAssignedRoleIds((prev) => prev.filter((id) => id !== role.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao remover cargo');
    } finally {
      setDeletingRoleId(null);
    }
  };

  const columns: Column<Usuario>[] = [
    { key: 'id', label: 'ID' },
    { key: 'username', label: 'Usuário' },
    {
      key: 'memberId',
      label: 'ID Membro',
      render: (item) => (item.memberId ? String(item.memberId) : '-'),
    },
    { key: 'memberName', label: 'Membro', render: (item) => item.memberName || '-' },
    { key: 'scope', label: 'Escopo', render: (item) => scopeLabel(item.scope) },
    {
      key: 'roles',
      label: 'Cargos',
      render: (item) => (
        <button
          onClick={() => openRolesModal(item)}
          className="px-2.5 py-1 rounded-md bg-accent text-brand hover:bg-accent transition-colors text-xs"
        >
          Gerenciar
        </button>
      ),
    },
  ];

  const handlePageSizeChange = (size: number) => {
    setPageSize(Math.min(100, Math.max(1, size)));
    setPage(1);
  };

  const handleSearch = (value: string) => {
    setSearchTerm(value);
  };

  const handleChurchFilterChange = (ids: number[]) => {
    setSelectedChurchId(ids[ids.length - 1]);
    setSelectedCellId(undefined);
    setPage(1);
  };

  const handleCellFilterChange = (ids: number[]) => {
    setSelectedCellId(ids[ids.length - 1]);
    setPage(1);
  };

  const topFilters = (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {!isLocalScope && (
        <MultiSelect
          label="Filtro por Igreja"
          selectedIds={typeof selectedChurchId === 'number' ? [selectedChurchId] : []}
          onChange={handleChurchFilterChange}
          maxSelections={1}
          placeholder="Todas as igrejas"
          fetchItems={async (page, query) => {
            const result = await searchPage<Church>(fetchApi, '/api/churches', page, query);
            return result.map((church) => ({ id: church.id, name: `${church.id} - ${church.name}` }));
          }}
        />
      )}
      <MultiSelect
        label="Filtro por Célula"
        selectedIds={typeof selectedCellId === 'number' ? [selectedCellId] : []}
        onChange={handleCellFilterChange}
        maxSelections={1}
        placeholder="Todas as células"
        fetchItems={async (page, query) => {
          const endpoint = buildPaginatedListEndpoint(
            typeof selectedChurchId === 'number' ? '/api/cells/filter' : '/api/cells',
            {
              pageNumber: page,
              pageQuantity: 10,
              querySearch: query,
              filters: typeof selectedChurchId === 'number' ? { churchId: selectedChurchId } : undefined,
            },
          );
          const result = await fetchApi<Cell[]>(endpoint);
          return result.map((cell) => ({ id: cell.id, name: `${cell.id} - ${cell.name}` }));
        }}
      />
    </div>
  );

  return (
    <ICRLayout title="Usuários">
      <AccessRequestsPanel onApproved={() => void loadUsers()} />
      <CRUDTable
        title="Usuários"
        topContent={topFilters}
        data={data}
        serverPagination={{
          currentPage: page,
          pageSize,
          hasNextPage,
          onPageChange: setPage,
          onPageSizeChange: handlePageSizeChange,
          pageSizeOptions: [10, 25, 50, 100],
        }}
        columns={columns}
        isLoading={isLoading}
        error={error}
        onAdd={openAdd}
        onEdit={openEdit}
        onDelete={handleDelete}
        onRefresh={loadUsers}
        addLabel="Novo Usuário"
        searchPlaceholder="Buscar usuário..."
        onSearch={handleSearch}
        emptyMessage="Nenhum usuário encontrado"
      />

      <div className="mt-4 flex justify-end">
        <button
          onClick={() => setShowRolesManagerModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-card border border-input rounded-lg text-foreground hover:text-foreground hover:border-ring transition-colors text-sm"
        >
          <ShieldCheckIcon aria-hidden className="size-[18px]" />
          Gerenciar Cargos
        </button>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="modal-panel bg-card rounded-xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-foreground font-semibold text-lg">
                {editItem ? 'Editar Usuário' : 'Novo Usuário'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <XIcon aria-hidden className="size-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-foreground/80 text-sm block mb-1">Usuário *</label>
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  placeholder="Nome de usuário"
                />
              </div>

              <div>
                <label className="text-foreground/80 text-sm block mb-1">
                  {editItem ? 'Nova senha (opcional)' : 'Senha *'}
                </label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((prev) => ({ ...prev, password: e.target.value }))}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  placeholder={editItem ? 'Informe para alterar' : 'Senha do usuário'}
                />
              </div>

              <div>
                <SmartSelect
                  label="Membro Vinculado"
                  selectedId={form.memberId}
                  selectedItem={(() => {
                    const selectedMember = members.find((member) => member.id === form.memberId);
                    return selectedMember
                      ? { id: selectedMember.id, name: selectedMember.name }
                      : null;
                  })()}
                  onSelect={(id) => setForm((prev) => ({ ...prev, memberId: id === '' ? '' : Number(id) }))}
                  placeholder="Selecione um membro"
                  fetchItems={fetchMemberItems}
                />
              </div>

              <div>
                <label className="text-foreground/80 text-sm block mb-1">Escopo *</label>
                <select
                  value={form.scope}
                  onChange={(e) => setForm((prev) => ({ ...prev, scope: Number(e.target.value) }))}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                >
                  <option value={0}>Local</option>
                  <option value={1}>Área Federada</option>
                  <option value={2}>Federação</option>
                </select>
              </div>
            </div>

            <div className="flex gap-3 justify-end mt-6">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm"
              >
                Cancelar
              </button>
              <button
                data-enter-submit onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors text-sm font-medium disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showRolesModal && rolesUser && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="modal-panel bg-card rounded-xl p-6 max-w-xl w-full shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-foreground font-semibold text-lg">
                Cargos de {rolesUser.username}
              </h3>
              <button
                onClick={() => setShowRolesModal(false)}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <XIcon aria-hidden className="size-5" />
              </button>
            </div>

            <div className="max-h-[50vh] overflow-y-auto space-y-2 pr-1">
              {activeRoles.length === 0 ? (
                <div className="text-muted-foreground text-sm">Nenhum cargo ativo encontrado.</div>
              ) : (
                activeRoles.map((role) => {
                  const assigned = assignedRoleIds.includes(role.id);
                  const loading = savingRoleId === role.id;
                  return (
                    <div
                      key={role.id}
                      className="flex items-center justify-between gap-3 bg-muted border border-border rounded-lg px-3 py-2"
                    >
                      <div>
                        <div className="text-foreground text-sm font-medium">{role.name}</div>
                        {role.description && (
                          <div className="text-muted-foreground text-xs">{role.description}</div>
                        )}
                      </div>
                      <button
                        onClick={() => toggleRole(role.id, assigned)}
                        disabled={loading}
                        className={`px-3 py-1.5 rounded-md text-xs transition-colors ${
                          assigned
                            ? 'bg-red-500/15 text-destructive hover:bg-red-500/25'
                            : 'bg-accent text-brand hover:bg-accent'
                        } disabled:opacity-50`}
                      >
                        {loading ? 'Salvando...' : assigned ? 'Remover' : 'Atribuir'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex justify-end mt-5">
              <button
                onClick={() => setShowRolesModal(false)}
                className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {showRolesManagerModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="modal-panel bg-card rounded-xl p-6 max-w-2xl w-full shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-foreground font-semibold text-lg">Gestão de Cargos</h3>
              <button
                onClick={() => setShowRolesManagerModal(false)}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <XIcon aria-hidden className="size-5" />
              </button>
            </div>

            <div className="flex justify-end mb-3">
              <button
                onClick={openAddRole}
                className="flex items-center gap-2 px-3 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg transition-colors text-sm"
              >
                <PlusIcon aria-hidden className="size-[18px]" />
                Novo Cargo
              </button>
            </div>

            <div className="max-h-[52vh] overflow-y-auto space-y-2 pr-1">
              {roles.length === 0 ? (
                <div className="text-muted-foreground text-sm">Nenhum cargo cadastrado.</div>
              ) : (
                roles.map((role) => (
                  <div
                    key={role.id}
                    className="flex items-center justify-between gap-3 bg-muted border border-border rounded-lg px-3 py-2"
                  >
                    <div>
                      <div className="text-foreground text-sm font-medium">{role.name}</div>
                      <div className="text-muted-foreground text-xs">
                        Escopo mínimo: {scopeLabel(role.minimalScope)} | {role.active ? 'Ativo' : 'Inativo'}
                      </div>
                      {role.description && (
                        <div className="text-muted-foreground text-xs mt-0.5">{role.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => openEditRole(role)}
                        className="px-3 py-1.5 rounded-md bg-accent text-brand hover:bg-accent transition-colors text-xs"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => handleDeleteRole(role)}
                        disabled={deletingRoleId === role.id}
                        className="px-3 py-1.5 rounded-md bg-red-500/15 text-destructive hover:bg-red-500/25 transition-colors text-xs disabled:opacity-50"
                      >
                        {deletingRoleId === role.id ? 'Excluindo...' : 'Excluir'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end mt-5">
              <button
                onClick={() => setShowRolesManagerModal(false)}
                className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {showRoleFormModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4">
          <div className="modal-panel bg-card rounded-xl p-6 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-foreground font-semibold text-lg">
                {editRoleItem ? 'Editar Cargo' : 'Novo Cargo'}
              </h3>
              <button onClick={() => setShowRoleFormModal(false)} className="text-muted-foreground hover:text-foreground transition-colors">
                <XIcon aria-hidden className="size-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-foreground/80 text-sm block mb-1">Nome *</label>
                <input
                  type="text"
                  value={roleForm.name}
                  onChange={(e) => setRoleForm((prev) => ({ ...prev, name: e.target.value }))}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                  placeholder="Nome do cargo"
                />
              </div>

              <div>
                <label className="text-foreground/80 text-sm block mb-1">Escopo mínimo *</label>
                <select
                  value={roleForm.minimalScope}
                  onChange={(e) => setRoleForm((prev) => ({ ...prev, minimalScope: Number(e.target.value) }))}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40"
                >
                  <option value={0}>Global</option>
                  <option value={1}>Federação</option>
                  <option value={2}>Igreja</option>
                </select>
              </div>

              <div>
                <label className="text-foreground/80 text-sm block mb-1">Descrição</label>
                <textarea
                  value={roleForm.description}
                  onChange={(e) => setRoleForm((prev) => ({ ...prev, description: e.target.value }))}
                  rows={3}
                  className="w-full bg-background border border-input rounded-lg px-4 py-2.5 text-foreground text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 resize-none"
                  placeholder="Descrição do cargo"
                />
              </div>

              <label className="flex items-center gap-2 text-foreground/80 text-sm">
                <input
                  type="checkbox"
                  checked={roleForm.active}
                  onChange={(e) => setRoleForm((prev) => ({ ...prev, active: e.target.checked }))}
                  className="accent-primary"
                />
                Cargo ativo
              </label>
            </div>

            <div className="flex gap-3 justify-end mt-6">
              <button
                onClick={() => setShowRoleFormModal(false)}
                className="px-4 py-2 rounded-lg border border-input text-muted-foreground hover:text-foreground hover:border-ring transition-colors text-sm"
              >
                Cancelar
              </button>
              <button
                data-enter-submit onClick={handleSaveRole}
                disabled={savingRole}
                className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors text-sm font-medium disabled:opacity-50"
              >
                {savingRole ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ICRLayout>
  );
}
