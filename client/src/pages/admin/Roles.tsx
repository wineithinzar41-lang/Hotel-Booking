import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus, Save, ShieldAlert, ShieldCheck, Trash2, Users } from 'lucide-react';
import { api, errorMessage } from '../../lib/api';
import { formatDate } from '../../lib/format';
import type { Permission, Role } from '../../lib/types';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ErrorState, Modal, PageLoader } from '../../components/ui';

function PermissionPicker({
  permissions,
  selected,
  onToggle,
  disabled,
}: {
  permissions: Permission[];
  selected: string[];
  onToggle: (key: string) => void;
  disabled?: boolean;
}) {
  const groups = useMemo(() => {
    const map: Record<string, Permission[]> = {};
    for (const permission of permissions) (map[permission.group] ??= []).push(permission);
    return map;
  }, [permissions]);

  return (
    <div className="space-y-4">
      {Object.entries(groups).map(([group, perms]) => {
        const allSelected = perms.every((permission) => selected.includes(permission.key));
        return (
          <div key={group}>
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">{group.replace(/_/g, ' ')}</p>
              {!disabled && (
                <button
                  type="button"
                  className="text-[11px] text-gold-700 hover:underline"
                  onClick={() => {
                    if (allSelected) perms.forEach((permission) => { if (selected.includes(permission.key)) onToggle(permission.key); });
                    else perms.forEach((permission) => { if (!selected.includes(permission.key)) onToggle(permission.key); });
                  }}
                >
                  {allSelected ? 'Clear group' : 'Select group'}
                </button>
              )}
            </div>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {perms.map((permission) => {
                const active = selected.includes(permission.key);
                return (
                  <button
                    key={permission.key}
                    type="button"
                    disabled={disabled}
                    onClick={() => onToggle(permission.key)}
                    className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition ${
                      active ? 'border-gold bg-gold-50/60' : 'border-navy-100 hover:border-navy-200'
                    } ${disabled ? 'cursor-default opacity-80' : ''}`}
                  >
                    <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${active ? 'border-gold bg-gold text-white' : 'border-navy-300 bg-white'}`}>
                      {active && <Check className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-mono text-[11px] font-medium text-navy-800">{permission.key}</span>
                      <span className="mt-0.5 block truncate text-[11px] text-navy-400">{permission.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      {permissions.length === 0 && <p className="text-sm text-navy-400">No permissions available.</p>}
    </div>
  );
}

export function AdminRolesPage() {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', description: '', permissionKeys: [] as string[] });
  const [createError, setCreateError] = useState('');

  const canManage = hasPermission('roles.manage');

  const rolesQuery = useQuery({
    queryKey: ['admin', 'roles'],
    queryFn: async () => (await api.get<Role[]>('/admin/roles')).data,
  });

  const permissionsQuery = useQuery({
    queryKey: ['admin', 'permissions'],
    queryFn: async () => (await api.get<Permission[]>('/admin/permissions')).data,
  });

  const roles = rolesQuery.data ?? [];
  const permissions = permissionsQuery.data ?? [];
  const selected = roles.find((role) => role.id === selectedId) ?? (selectedId ? null : roles[0] ?? null);

  useEffect(() => {
    if (!selected) return;
    setName(selected.name);
    setDescription(selected.description ?? '');
    setSelectedKeys(selected.permissionKeys);
    setError('');
  }, [selected?.id, selected?.name, selected?.description, selected?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'roles'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] }),
    ]);
  };

  const saveRole = useMutation({
    mutationFn: async () => {
      if (!selected) return;
      if (!selected.isSystem && name.trim() !== selected.name) {
        await api.patch(`/admin/roles/${selected.id}`, { name: name.trim(), description: description.trim() || null });
      } else if ((description.trim() || null) !== (selected.description ?? null)) {
        await api.patch(`/admin/roles/${selected.id}`, { description: description.trim() || null });
      }
      await api.put(`/admin/roles/${selected.id}/permissions`, { permissionKeys: selectedKeys });
    },
    onSuccess: async () => {
      toast.success('Role saved.');
      setError('');
      await refresh();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  const createRole = useMutation({
    mutationFn: async () => (await api.post<Role>('/admin/roles', {
      name: createForm.name.trim(),
      description: createForm.description.trim() || null,
      permissionKeys: createForm.permissionKeys,
    })).data,
    onSuccess: async (role) => {
      toast.success(`Role “${role.name}” created.`);
      setCreateOpen(false);
      setCreateForm({ name: '', description: '', permissionKeys: [] });
      setCreateError('');
      await refresh();
      setSelectedId(role.id);
      setName(role.name);
      setDescription(role.description ?? '');
      setSelectedKeys(role.permissionKeys);
    },
    onError: (err) => setCreateError(errorMessage(err)),
  });

  const deleteRole = useMutation({
    mutationFn: async (id: string) => (await api.delete<{ unassignedUsers: number }>(`/admin/roles/${id}`)).data,
    onSuccess: async (data) => {
      toast.success(`Role deleted${data.unassignedUsers > 0 ? `. ${data.unassignedUsers} staff member(s) no longer have this role.` : '.'}`);
      setSelectedId(null);
      await refresh();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (rolesQuery.isLoading || permissionsQuery.isLoading) return <PageLoader />;
  if (rolesQuery.isError) return <ErrorState message={errorMessage(rolesQuery.error)} onRetry={() => void rolesQuery.refetch()} />;

  const toggleKey = (key: string) => setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  const readOnly = !canManage || Boolean(selected?.isProtected);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Access control</p>
          <h1 className="mt-1 font-serif text-3xl text-navy-900">Roles & permissions</h1>
          <p className="mt-1 text-sm text-navy-500">Roles bundle permissions. Assign roles to staff, then fine-tune individual access from the Staff page.</p>
        </div>
        {canManage && (
          <button type="button" className="btn-primary btn-sm" onClick={() => { setCreateForm({ name: '', description: '', permissionKeys: [] }); setCreateError(''); setCreateOpen(true); }}>
            <Plus className="h-4 w-4" /> New role
          </button>
        )}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[320px_1fr]">
        <div className="space-y-3">
          {roles.map((role) => {
            const active = selected?.id === role.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setSelectedId(role.id)}
                className={`w-full rounded-2xl border p-4 text-left transition ${active ? 'border-gold bg-gold-50/50 shadow-card' : 'border-navy-100 bg-white hover:border-navy-200'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-navy-900">{role.name}</p>
                  <span className="flex items-center gap-1 text-[11px] text-navy-400"><Users className="h-3.5 w-3.5" /> {role.usersCount}</span>
                </div>
                {role.description && <p className="mt-1 line-clamp-2 text-xs text-navy-500">{role.description}</p>}
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {role.isProtected && <span className="badge bg-gold-100 text-gold-800">Protected</span>}
                  {role.isSystem && !role.isProtected && <span className="badge bg-navy-100 text-navy-700">System</span>}
                  {role.isCustom && <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">Custom</span>}
                  <span className="badge bg-ivory text-navy-500">{role.permissionKeys.length} permissions</span>
                </div>
              </button>
            );
          })}
          {roles.length === 0 && <p className="text-sm text-navy-400">No roles found.</p>}
        </div>

        <div className="card p-6">
          {selected ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-serif text-2xl text-navy-900">{selected.isSystem ? selected.name : name || selected.name}</h2>
                  <p className="mt-1 text-xs text-navy-400">Updated {formatDate(selected.updatedAt)} · {selected.usersCount} staff member{selected.usersCount === 1 ? '' : 's'}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.isProtected && (
                    <span className="flex items-center gap-1.5 rounded-full bg-gold-50 px-3 py-1.5 text-xs font-medium text-gold-800 ring-1 ring-gold-200">
                      <ShieldCheck className="h-3.5 w-3.5" /> Protected owner role
                    </span>
                  )}
                  {selected.isCustom && canManage && !selected.isSystem && (
                    <button
                      type="button"
                      className="btn-outline btn-sm border-red-200 text-red-600 hover:bg-red-50"
                      disabled={deleteRole.isPending}
                      onClick={() => {
                        if (window.confirm(`Delete role “${selected.name}”${selected.usersCount > 0 ? `? ${selected.usersCount} staff member(s) will lose it` : ''}.`)) deleteRole.mutate(selected.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete role
                    </button>
                  )}
                </div>
              </div>

              {selected.isProtected ? (
                <p className="mt-4 flex items-start gap-2 rounded-xl bg-ivory p-4 text-xs leading-relaxed text-navy-600">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
                  The OWNER role always has every permission and cannot be renamed, edited or deleted. It is permanently assigned to the hotel owner account.
                </p>
              ) : (
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="label">Role name</span>
                    <input value={name} onChange={(event) => setName(event.target.value)} disabled={readOnly || selected.isSystem} className="input disabled:bg-navy-50" maxLength={60} />
                    {selected.isSystem && <span className="mt-1 block text-[11px] text-navy-400">Default role names cannot be changed.</span>}
                  </label>
                  <label className="block">
                    <span className="label">Description</span>
                    <input value={description} onChange={(event) => setDescription(event.target.value)} disabled={readOnly} className="input disabled:bg-navy-50" maxLength={300} placeholder="What is this role for?" />
                  </label>
                </div>
              )}

              <div className="mt-6 border-t border-navy-50 pt-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="font-medium text-navy-900">Permissions</h3>
                    <p className="mt-0.5 text-xs text-navy-400">{selectedKeys.length} of {permissions.length} selected{selected.isProtected ? ' · all permissions permanently granted' : ''}</p>
                  </div>
                </div>
                <div className={`mt-4 ${selected.isProtected ? 'pointer-events-none opacity-70' : ''}`}>
                  <PermissionPicker permissions={permissions} selected={selectedKeys} onToggle={toggleKey} disabled={readOnly} />
                </div>
              </div>

              {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}

              {!readOnly && (
                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-navy-50 pt-5">
                  <button type="button" className="btn-primary" onClick={() => saveRole.mutate()} disabled={saveRole.isPending}>
                    <Save className="h-4 w-4" /> {saveRole.isPending ? 'Saving…' : 'Save role'}
                  </button>
                  <p className="text-xs text-navy-400">Changes affect every staff member with this role immediately.</p>
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-navy-400">Select a role on the left to view its permissions.</p>
          )}
        </div>
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create a custom role" wide>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            setCreateError('');
            createRole.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Role name *</span>
              <input required value={createForm.name} onChange={(event) => setCreateForm((prev) => ({ ...prev, name: event.target.value }))} className="input" maxLength={60} placeholder="e.g. Night Auditor" />
            </label>
            <label className="block">
              <span className="label">Description</span>
              <input value={createForm.description} onChange={(event) => setCreateForm((prev) => ({ ...prev, description: event.target.value }))} className="input" maxLength={300} placeholder="What is this role responsible for?" />
            </label>
          </div>
          <div>
            <span className="label">Permissions ({createForm.permissionKeys.length} selected)</span>
            <div className="mt-2 max-h-80 overflow-y-auto rounded-2xl border border-navy-100 p-4">
              <PermissionPicker
                permissions={permissions}
                selected={createForm.permissionKeys}
                onToggle={(key) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    permissionKeys: prev.permissionKeys.includes(key) ? prev.permissionKeys.filter((item) => item !== key) : [...prev.permissionKeys, key],
                  }))
                }
              />
            </div>
          </div>
          {createError && <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{createError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-outline" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={createRole.isPending}>{createRole.isPending ? 'Creating…' : 'Create role'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
