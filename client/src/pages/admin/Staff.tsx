import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Search, ShieldCheck, Trash2, UserCog, UserPlus, UserX } from 'lucide-react';
import { api, buildQuery, errorMessage } from '../../lib/api';
import { formatDateTime, initials } from '../../lib/format';
import type { PaginationMeta, Permission, Role, StaffMember } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { EmptyState, ErrorState, Modal, Pagination, PageLoader } from '../../components/ui';

interface CreateFormState {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  jobTitle: string;
  roleIds: string[];
  password: string;
}

const EMPTY_CREATE: CreateFormState = { firstName: '', lastName: '', email: '', phone: '', jobTitle: '', roleIds: [], password: '' };

export function AdminStaffPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();

  const search = params.get('search') ?? '';
  const status = params.get('status') ?? 'all';
  const roleId = params.get('roleId') ?? '';
  const page = Math.max(1, Number(params.get('page') ?? 1));

  const [draftSearch, setDraftSearch] = useState(search);
  useEffect(() => setDraftSearch(search), [search]);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateFormState>(EMPTY_CREATE);
  const [createError, setCreateError] = useState('');
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);

  const [selected, setSelected] = useState<StaffMember | null>(null);
  const [editForm, setEditForm] = useState({ firstName: '', lastName: '', email: '', phone: '', jobTitle: '', roleIds: [] as string[] });
  const [editError, setEditError] = useState('');
  const [overrides, setOverrides] = useState<Record<string, 'GRANT' | 'DENY'>>({});
  const [overrideError, setOverrideError] = useState('');

  const staffQuery = useQuery({
    queryKey: ['admin', 'staff', search, status, roleId, page],
    queryFn: async () => {
      const res = await api.get<StaffMember[], PaginationMeta>(`/admin/staff${buildQuery({ search: search || undefined, status: status === 'all' ? undefined : status, roleId: roleId || undefined, page, limit: 15 })}`);
      return { items: res.data, meta: res.meta };
    },
  });

  const rolesQuery = useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: async () => (await api.get<Role[]>('/admin/roles')).data,
  });

  const permissionsQuery = useQuery({
    queryKey: ['admin', 'permissions'],
    queryFn: async () => (await api.get<Permission[]>('/admin/permissions')).data,
  });

  const roles = useMemo(() => rolesQuery.data ?? [], [rolesQuery.data]);
  const groupedPermissions = useMemo(() => {
    const groups: Record<string, Permission[]> = {};
    for (const permission of permissionsQuery.data ?? []) {
      (groups[permission.group] ??= []).push(permission);
    }
    return groups;
  }, [permissionsQuery.data]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value && !(key === 'status' && value === 'all')) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  };

  const invalidateStaff = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post<{ staff: StaffMember; temporaryPassword?: string }>('/admin/staff', {
        firstName: createForm.firstName.trim(),
        lastName: createForm.lastName.trim(),
        email: createForm.email.trim(),
        phone: createForm.phone.trim() || null,
        jobTitle: createForm.jobTitle.trim() || null,
        roleIds: createForm.roleIds,
        password: createForm.password.trim() || undefined,
      });
      return res.data;
    },
    onSuccess: async (data) => {
      setCreateOpen(false);
      setCreateForm(EMPTY_CREATE);
      setCreateError('');
      if (data.temporaryPassword) {
        setCredentials({ email: data.staff.email, password: data.temporaryPassword });
      } else {
        toast.success('Staff account created.');
      }
      await invalidateStaff();
    },
    onError: (err) => setCreateError(errorMessage(err)),
  });

  const openEdit = (member: StaffMember) => {
    setSelected(member);
    setEditForm({
      firstName: member.firstName,
      lastName: member.lastName,
      email: member.email,
      phone: member.phone ?? '',
      jobTitle: member.jobTitle ?? '',
      roleIds: member.roleIds,
    });
    setOverrides(Object.fromEntries(member.permissionOverrides.map((item) => [item.permissionKey, item.effect])));
    setEditError('');
    setOverrideError('');
  };

  const refreshSelected = async (id: string) => {
    await invalidateStaff();
    const res = await api.get<StaffMember>(`/admin/staff/${id}`);
    setSelected(res.data);
    setOverrides(Object.fromEntries(res.data.permissionOverrides.map((item) => [item.permissionKey, item.effect])));
  };

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await api.patch<StaffMember>(`/admin/staff/${selected!.id}`, {
        firstName: editForm.firstName.trim(),
        lastName: editForm.lastName.trim(),
        email: editForm.email.trim(),
        phone: editForm.phone.trim() || null,
        jobTitle: editForm.jobTitle.trim() || null,
        roleIds: editForm.roleIds,
      });
      return res.data;
    },
    onSuccess: async (updated) => {
      toast.success('Staff member updated.');
      setSelected(updated);
      setEditError('');
      await invalidateStaff();
    },
    onError: (err) => setEditError(errorMessage(err)),
  });

  const saveOverrides = useMutation({
    mutationFn: async () => {
      const list = Object.entries(overrides).map(([permissionKey, effect]) => ({ permissionKey, effect }));
      const res = await api.put<StaffMember>(`/admin/staff/${selected!.id}/permissions`, { overrides: list });
      return res.data;
    },
    onSuccess: async (updated) => {
      toast.success('Permission overrides saved.');
      setOverrideError('');
      if (updated && typeof updated === 'object' && 'id' in updated) setSelected(updated);
      await invalidateStaff();
    },
    onError: (err) => setOverrideError(errorMessage(err)),
  });

  const runStaffAction = async (label: string, fn: () => Promise<unknown>, successMessage: string, after?: () => void) => {
    try {
      const res = await fn();
      toast.success(successMessage);
      after?.();
      if (selected) await refreshSelected(selected.id);
      else await invalidateStaff();
      return res;
    } catch (err) {
      toast.error(errorMessage(err));
      return null;
    }
  };

  const toggleActive = async () => {
    if (!selected) return;
    await runStaffAction('status', () => api.patch(`/admin/staff/${selected.id}/status`, { isActive: !selected.isActive }), selected.isActive ? 'Staff member deactivated. Sessions revoked.' : 'Staff member reactivated.');
  };

  const resetPassword = async () => {
    if (!selected) return;
    try {
      const res = await api.post<{ staffId: string; sessionsRevoked: number; temporaryPassword?: string }>(`/admin/staff/${selected.id}/reset-password`, {});
      if (res.data.temporaryPassword) {
        setCredentials({ email: selected.email, password: res.data.temporaryPassword });
      } else {
        toast.success('Password reset.');
      }
      if (selected) await refreshSelected(selected.id);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const revokeSessions = async () => {
    if (!selected) return;
    try {
      const res = await api.post<{ sessionsRevoked: number }>(`/admin/staff/${selected.id}/revoke-sessions`);
      toast.success(`Revoked ${res.data.sessionsRevoked} active session${res.data.sessionsRevoked === 1 ? '' : 's'}.`);
      await refreshSelected(selected.id);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const deleteStaff = async () => {
    if (!selected) return;
    try {
      await api.delete(`/admin/staff/${selected.id}`);
      toast.success('Staff account deleted.');
      setSelected(null);
      await invalidateStaff();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const toggleRole = (roleIdValue: string, target: 'create' | 'edit') => {
    if (target === 'create') {
      setCreateForm((prev) => ({ ...prev, roleIds: prev.roleIds.includes(roleIdValue) ? prev.roleIds.filter((id) => id !== roleIdValue) : [...prev.roleIds, roleIdValue] }));
    } else {
      setEditForm((prev) => ({ ...prev, roleIds: prev.roleIds.includes(roleIdValue) ? prev.roleIds.filter((id) => id !== roleIdValue) : [...prev.roleIds, roleIdValue] }));
    }
  };

  const canCreate = hasPermission('staff.create');
  const canUpdate = hasPermission('staff.update');
  const canDisable = hasPermission('staff.disable');
  const canManageOverrides = hasPermission('permissions.manage');

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Team</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">Staff accounts</h1>
          <p className="mt-1 text-sm text-navy-500">Create staff logins, assign roles and fine-tune permissions per person.</p>
        </div>
        {canCreate && (
          <button type="button" className="btn-primary btn-sm" onClick={() => { setCreateForm({ ...EMPTY_CREATE, roleIds: [] }); setCreateError(''); setCreateOpen(true); }}>
            <UserPlus className="h-4 w-4" /> Add staff member
          </button>
        )}
      </div>

      <div className="card mt-6 p-4">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <form className="relative" onSubmit={(event) => { event.preventDefault(); setParam('search', draftSearch.trim()); }}>
            <span className="label">Search</span>
            <Search className="pointer-events-none absolute left-3 top-[34px] h-4 w-4 text-navy-300" />
            <input value={draftSearch} onChange={(event) => setDraftSearch(event.target.value)} onBlur={() => setParam('search', draftSearch.trim())} className="input pl-9" placeholder="Name, email or job title" />
          </form>
          <label className="block">
            <span className="label">Status</span>
            <select value={status} onChange={(event) => setParam('status', event.target.value)} className="input">
              <option value="all">All staff</option>
              <option value="active">Active</option>
              <option value="inactive">Deactivated</option>
            </select>
          </label>
          <label className="block">
            <span className="label">Role</span>
            <select value={roleId} onChange={(event) => setParam('roleId', event.target.value)} className="input">
              <option value="">All roles</option>
              {roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      <div className="card mt-5 overflow-hidden">
        {staffQuery.isLoading ? (
          <div className="p-10"><PageLoader /></div>
        ) : staffQuery.isError ? (
          <div className="p-6"><ErrorState message={errorMessage(staffQuery.error)} onRetry={() => void staffQuery.refetch()} /></div>
        ) : (staffQuery.data?.items.length ?? 0) === 0 ? (
          <div className="p-6"><EmptyState title="No staff accounts found" description="Try adjusting the filters or add a new team member." /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Job title</th>
                  <th>Roles</th>
                  <th>Status</th>
                  <th>Last login</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {staffQuery.data!.items.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-medium text-white">{initials(member.firstName, member.lastName)}</span>
                        <div>
                          <p className="text-sm font-medium text-navy-900">{member.firstName} {member.lastName}{member.isOwner && <span className="ml-2 rounded-full bg-gold-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gold-800">Owner</span>}</p>
                          <p className="text-[11px] text-navy-400">{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-xs text-navy-600">{member.jobTitle ?? '—'}</td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {member.roles.map((role) => <span key={role.id} className="badge bg-navy-50 text-navy-700 ring-1 ring-navy-100">{role.name}</span>)}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${member.isActive ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-600 ring-1 ring-slate-200'}`}>{member.isActive ? 'Active' : 'Deactivated'}</span>
                    </td>
                    <td className="whitespace-nowrap text-xs text-navy-500">{member.lastLoginAt ? formatDateTime(member.lastLoginAt) : 'Never'}</td>
                    <td className="text-right">
                      <button type="button" className="btn-outline btn-sm" onClick={() => openEdit(member)}><UserCog className="h-3.5 w-3.5" /> Manage</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {staffQuery.data?.meta && (
          <div className="border-t border-navy-50 px-5 pb-2">
            <Pagination page={staffQuery.data.meta.page} totalPages={staffQuery.data.meta.totalPages} onChange={(next) => setParam('page', String(next))} />
            <p className="pb-3 text-xs text-navy-400">{staffQuery.data.meta.total} staff member{staffQuery.data.meta.total === 1 ? '' : 's'}</p>
          </div>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add staff member" wide>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            setCreateError('');
            if (createForm.roleIds.length === 0) {
              setCreateError('Assign at least one role.');
              return;
            }
            createMutation.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">First name *</span>
              <input required value={createForm.firstName} onChange={(event) => setCreateForm((prev) => ({ ...prev, firstName: event.target.value }))} className="input" maxLength={60} />
            </label>
            <label className="block">
              <span className="label">Last name *</span>
              <input required value={createForm.lastName} onChange={(event) => setCreateForm((prev) => ({ ...prev, lastName: event.target.value }))} className="input" maxLength={60} />
            </label>
            <label className="block">
              <span className="label">Email *</span>
              <input type="email" required value={createForm.email} onChange={(event) => setCreateForm((prev) => ({ ...prev, email: event.target.value }))} className="input" maxLength={255} />
            </label>
            <label className="block">
              <span className="label">Phone</span>
              <input value={createForm.phone} onChange={(event) => setCreateForm((prev) => ({ ...prev, phone: event.target.value }))} className="input" maxLength={30} />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Job title</span>
              <input value={createForm.jobTitle} onChange={(event) => setCreateForm((prev) => ({ ...prev, jobTitle: event.target.value }))} className="input" maxLength={80} placeholder="e.g. Front Office Supervisor" />
            </label>
            <label className="block sm:col-span-2">
              <span className="label">Initial password (optional)</span>
              <input type="text" value={createForm.password} onChange={(event) => setCreateForm((prev) => ({ ...prev, password: event.target.value }))} className="input" autoComplete="new-password" placeholder="Leave blank to generate a secure temporary password" />
              <span className="mt-1 block text-[11px] text-navy-400">Min. 8 characters with a letter and a number. The staff member can change it after signing in.</span>
            </label>
          </div>
          <div>
            <span className="label">Roles *</span>
            <div className="grid gap-2 sm:grid-cols-2">
              {roles.map((role) => {
                const isOwnerRole = role.isProtected;
                const checked = createForm.roleIds.includes(role.id);
                return (
                  <label key={role.id} className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm transition ${checked ? 'border-gold bg-gold-50/50' : 'border-navy-100 hover:border-navy-200'} ${isOwnerRole ? 'opacity-70' : 'cursor-pointer'}`}>
                    <input type="checkbox" checked={checked} disabled={isOwnerRole} onChange={() => toggleRole(role.id, 'create')} className="mt-0.5 accent-gold-600" />
                    <span>
                      <span className="block font-medium text-navy-900">{role.name}{role.isSystem && !isOwnerRole ? ' · system' : ''}</span>
                      {role.description && <span className="mt-0.5 block text-xs text-navy-500">{role.description}</span>}
                      {isOwnerRole && <span className="mt-0.5 block text-[11px] text-navy-400">Only one owner account can exist.</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
          {createError && <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{createError}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" className="btn-outline" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={createMutation.isPending}>{createMutation.isPending ? 'Creating…' : 'Create staff account'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected ? `Manage ${selected.firstName} ${selected.lastName}` : ''} wide>
        {selected && (
          <div className="space-y-6">
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                setEditError('');
                if (editForm.roleIds.length === 0) { setEditError('Assign at least one role.'); return; }
                updateMutation.mutate();
              }}
            >
              <h3 className="font-serif text-lg text-navy-900">Profile & roles</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="label">First name *</span>
                  <input required disabled={!canUpdate} value={editForm.firstName} onChange={(event) => setEditForm((prev) => ({ ...prev, firstName: event.target.value }))} className="input disabled:bg-navy-50" />
                </label>
                <label className="block">
                  <span className="label">Last name *</span>
                  <input required disabled={!canUpdate} value={editForm.lastName} onChange={(event) => setEditForm((prev) => ({ ...prev, lastName: event.target.value }))} className="input disabled:bg-navy-50" />
                </label>
                <label className="block">
                  <span className="label">Email *</span>
                  <input type="email" required disabled={!canUpdate} value={editForm.email} onChange={(event) => setEditForm((prev) => ({ ...prev, email: event.target.value }))} className="input disabled:bg-navy-50" />
                </label>
                <label className="block">
                  <span className="label">Phone</span>
                  <input value={editForm.phone} disabled={!canUpdate} onChange={(event) => setEditForm((prev) => ({ ...prev, phone: event.target.value }))} className="input disabled:bg-navy-50" />
                </label>
                <label className="block sm:col-span-2">
                  <span className="label">Job title</span>
                  <input value={editForm.jobTitle} disabled={!canUpdate} onChange={(event) => setEditForm((prev) => ({ ...prev, jobTitle: event.target.value }))} className="input disabled:bg-navy-50" />
                </label>
              </div>
              <div>
                <span className="label">Roles</span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {roles.map((role) => {
                    const lockedOwner = role.isProtected;
                    const immutable = selected.isOwner && lockedOwner;
                    return (
                      <label key={role.id} className={`flex items-center gap-2.5 rounded-xl border p-3 text-sm ${editForm.roleIds.includes(role.id) ? 'border-gold bg-gold-50/50' : 'border-navy-100'} ${!canUpdate || lockedOwner || immutable ? 'opacity-70' : 'cursor-pointer'}`}>
                        <input type="checkbox" checked={editForm.roleIds.includes(role.id)} disabled={!canUpdate || lockedOwner || immutable} onChange={() => toggleRole(role.id, 'edit')} className="accent-gold-600" />
                        <span className="font-medium text-navy-900">{role.name}</span>
                        {lockedOwner && <span className="text-[11px] text-navy-400">owner role</span>}
                      </label>
                    );
                  })}
                </div>
              </div>
              {editError && <p className="field-error">{editError}</p>}
              {canUpdate && (
                <button type="submit" className="btn-primary btn-sm" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? 'Saving…' : 'Save profile & roles'}
                </button>
              )}
            </form>

            {canDisable && !selected.isOwner && (
              <div className="border-t border-navy-50 pt-5">
                <h3 className="font-serif text-lg text-navy-900">Account controls</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className="btn-outline btn-sm" onClick={toggleActive}>
                    {selected.isActive ? <UserX className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                    {selected.isActive ? 'Deactivate & revoke sessions' : 'Reactivate account'}
                  </button>
                  <button type="button" className="btn-outline btn-sm" onClick={resetPassword}>
                    <KeyRound className="h-3.5 w-3.5" /> Reset password
                  </button>
                  <button type="button" className="btn-outline btn-sm" onClick={revokeSessions}>
                    Revoke all sessions
                  </button>
                  <button
                    type="button"
                    className="btn-outline btn-sm border-red-200 text-red-600 hover:bg-red-50"
                    onClick={() => {
                      if (window.confirm(`Delete ${selected.firstName} ${selected.lastName}'s staff account? This cannot be undone.`)) void deleteStaff();
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete account
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-navy-400">Deactivating, deleting or resetting the password immediately signs the staff member out of every device.</p>
              </div>
            )}

            {canManageOverrides && (
              <div className="border-t border-navy-50 pt-5">
                <h3 className="font-serif text-lg text-navy-900">Permission overrides</h3>
                <p className="mt-1 text-xs text-navy-500">Fine-tune what this person can do beyond their roles. <strong>Inherit</strong> uses the role defaults, <strong>Grant</strong> adds access, <strong>Deny</strong> removes access even if a role allows it.</p>
                {selected.isOwner ? (
                  <p className="mt-3 rounded-xl bg-ivory p-3 text-xs text-navy-500">The hotel owner has full access and cannot be restricted.</p>
                ) : permissionsQuery.isLoading ? (
                  <div className="mt-4"><PageLoader /></div>
                ) : (
                  <>
                    <div className="mt-4 max-h-72 space-y-4 overflow-y-auto rounded-xl border border-navy-100 p-4">
                      {Object.entries(groupedPermissions).map(([group, perms]) => (
                        <div key={group}>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">{group.replace(/_/g, ' ')}</p>
                          <div className="mt-2 space-y-1.5">
                            {perms.map((permission) => (
                              <div key={permission.key} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-ivory/70">
                                <div className="min-w-0">
                                  <p className="truncate font-mono text-[11px] text-navy-700">{permission.key}</p>
                                  <p className="truncate text-[11px] text-navy-400">{permission.description}</p>
                                </div>
                                <select
                                  value={overrides[permission.key] ?? ''}
                                  onChange={(event) => {
                                    const value = event.target.value as '' | 'GRANT' | 'DENY';
                                    setOverrides((prev) => {
                                      const next = { ...prev };
                                      if (!value) delete next[permission.key];
                                      else next[permission.key] = value;
                                      return next;
                                    });
                                  }}
                                  className="input h-8 w-28 shrink-0 py-1 text-xs"
                                >
                                  <option value="">Inherit</option>
                                  <option value="GRANT">Grant</option>
                                  <option value="DENY">Deny</option>
                                </select>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    {overrideError && <p className="field-error mt-2">{overrideError}</p>}
                    <button type="button" className="btn-primary btn-sm mt-3" onClick={() => saveOverrides.mutate()} disabled={saveOverrides.isPending}>
                      {saveOverrides.isPending ? 'Saving…' : 'Save permission overrides'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={Boolean(credentials)} onClose={() => setCredentials(null)} title="Temporary password">
        {credentials && (
          <div className="space-y-4">
            <p className="text-sm text-navy-600">
              Share this temporary password securely with <strong>{credentials.email}</strong>. It will not be shown again. The staff member should change it after signing in.
            </p>
            <div className="rounded-2xl border border-dashed border-gold bg-gold-50/60 p-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-700">Temporary password</p>
              <p className="mt-1 select-all font-mono text-2xl font-semibold tracking-wide text-navy-900">{credentials.password}</p>
            </div>
            <div className="flex justify-end">
              <button type="button" className="btn-primary" onClick={() => setCredentials(null)}>Done</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
