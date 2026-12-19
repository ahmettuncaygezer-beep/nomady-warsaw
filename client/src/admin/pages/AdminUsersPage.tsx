import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Edit3, ExternalLink, KeyRound, LogOut, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { UserAvatar } from '../../components/UserAvatar';
import { AdminModal, AdminPagination, EmptyState, PageHeader, StatusBadge } from '../components/AdminUi';
import type { User } from '../../types';

interface AdminUserRow extends User {
  listings_count?: number;
  orders_count?: number;
  reviews_count?: number;
}

const PAGE_SIZE = 15;

export const AdminUsersPage: React.FC = () => {
  const { admin, lang, districts, refreshBadges, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verifiedFilter, setVerifiedFilter] = useState('all');
  const [page, setPage] = useState(1);

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'user',
    verified: true,
    home_city: 'Warsaw, Poland',
    current_district: 'Śródmieście',
    bio: '',
  });
  const [creating, setCreating] = useState(false);

  // Edit user modal
  const [editing, setEditing] = useState<AdminUserRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    bio: '',
    home_city: '',
    current_district: 'Śródmieście',
    phone: '',
    role: 'user',
    status: 'active',
    verified: false,
    email_verified: false,
    phone_verified: false,
    location_shared: false,
    location_status: '',
    new_password: '',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api<{ users: AdminUserRow[] }>('/api/admin/users');
      setUsers(res.users || []);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('nomady:admin-refresh', handler);
    return () => window.removeEventListener('nomady:admin-refresh', handler);
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (verifiedFilter === 'verified' && !u.verified) return false;
      if (verifiedFilter === 'unverified' && u.verified) return false;
      if (q) {
        const hay = `${u.id} ${u.name} ${u.email} ${u.current_district} ${u.home_city}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, search, roleFilter, statusFilter, verifiedFilter]);

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api('/api/admin/users', { method: 'POST', body: JSON.stringify(createForm) });
      notify(isPl ? 'Konto utworzone.' : 'Member account created.');
      setCreateOpen(false);
      setCreateForm({
        name: '',
        email: '',
        password: '',
        role: 'user',
        verified: true,
        home_city: 'Warsaw, Poland',
        current_district: 'Śródmieście',
        bio: '',
      });
      await Promise.all([load(), refreshBadges()]);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setCreating(false);
    }
  };

  const openEditUser = (u: AdminUserRow) => {
    setEditing(u);
    setEditForm({
      name: u.name || '',
      email: u.email || '',
      bio: u.bio || '',
      home_city: u.home_city || 'Warsaw, Poland',
      current_district: u.current_district || 'Śródmieście',
      phone: u.phone || '',
      role: u.role,
      status: u.status || 'active',
      verified: Boolean(u.verified),
      email_verified: Boolean(u.email_verified),
      phone_verified: Boolean(u.phone_verified),
      location_shared: Boolean(u.location_shared),
      location_status: u.location_status || '',
      new_password: '',
    });
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = { ...editForm };
      if (!editForm.new_password.trim()) delete payload.new_password;
      await api(`/api/admin/users/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      notify(isPl ? 'Dane użytkownika zapisane.' : 'User account updated.');
      setEditing(null);
      await Promise.all([load(), refreshBadges()]);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={isPl ? `Użytkownicy i Zaufanie (${users.length})` : `Users & Verification (${users.length})`}
        description={
          isPl
            ? 'Zarządzaj kontami, rolami administratorów, weryfikacją, blokadami oraz sesjami.'
            : 'Manage accounts, admin privileges, verification status, suspensions, and password resets.'
        }
        actions={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F6B4E] hover:bg-[#16523B] text-white text-xs font-bold transition"
          >
            <Plus className="w-4 h-4" />
            {isPl ? 'Dodaj użytkownika' : 'Add Member'}
          </button>
        }
      />

      <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={isPl ? 'Szukaj po imieniu, e-mailu lub dzielnicy...' : 'Search by name, email or district...'}
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-slate-400"
          />
        </div>
        <div className="w-40">
          <CustomSelect
            value={roleFilter}
            searchable={false}
            minMenuWidth={130}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie role' : 'All roles' },
              { value: 'user', label: isPl ? 'Użytkownik' : 'User' },
              { value: 'admin', label: 'Admin' },
            ]}
            onChange={(v) => { setRoleFilter(v); setPage(1); }}
          />
        </div>
        <div className="w-44">
          <CustomSelect
            value={statusFilter}
            searchable={false}
            minMenuWidth={140}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Wszystkie statusy' : 'All statuses' },
              { value: 'active', label: isPl ? 'Aktywny' : 'Active' },
              { value: 'suspended', label: isPl ? 'Zawieszony' : 'Suspended' },
            ]}
            onChange={(v) => { setStatusFilter(v); setPage(1); }}
          />
        </div>
        <div className="w-44">
          <CustomSelect
            value={verifiedFilter}
            searchable={false}
            minMenuWidth={160}
            triggerClassName="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold bg-white"
            options={[
              { value: 'all', label: isPl ? 'Dowolna weryf.' : 'Any verification' },
              { value: 'verified', label: isPl ? 'Zweryfikowani' : 'Verified only' },
              { value: 'unverified', label: isPl ? 'Niezweryfikowani' : 'Unverified only' },
            ]}
            onChange={(v) => { setVerifiedFilter(v); setPage(1); }}
          />
        </div>
      </div>

      {loading && users.length === 0 ? (
        <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState title={isPl ? 'Brak pasujących użytkowników' : 'No matching users'} />
      ) : (
        <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="p-3.5">{isPl ? 'Użytkownik' : 'Member'}</th>
                <th className="p-3.5">{isPl ? 'Dzielnica' : 'District'}</th>
                <th className="p-3.5">{isPl ? 'Aktywność' : 'Activity'}</th>
                <th className="p-3.5">{isPl ? 'Rola' : 'Role'}</th>
                <th className="p-3.5">{isPl ? 'Weryfikacja' : 'Verified'}</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">{isPl ? 'Akcje' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((u) => {
                const isSelf = u.id === admin?.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="p-3.5">
                      <div className="flex items-center gap-3 min-w-[200px]">
                        <UserAvatar src={u.avatar_url} name={u.name} sizeClass="w-8 h-8 text-[11px]" />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {u.name} {isSelf && <span className="text-[10px] text-[#1F6B4E]">{isPl ? '(Ty)' : '(You)'}</span>}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5">
                      <div className="font-medium text-slate-800">{u.current_district}</div>
                      {u.location_shared ? (
                        <span className="text-[10px] font-bold text-emerald-700">{isPl ? '● Na żywo' : '● Live Pin'}</span>
                      ) : (
                        <span className="text-[10px] text-slate-400">{u.home_city}</span>
                      )}
                    </td>
                    <td className="p-3.5 text-slate-600 whitespace-nowrap">
                      <span>{u.listings_count ?? 0} {isPl ? 'ofert' : 'items'}</span> ·{' '}
                      <span>{u.orders_count ?? 0} {isPl ? 'zam.' : 'orders'}</span>
                    </td>
                    <td className="p-3.5">
                      <StatusBadge status={u.role} />
                    </td>
                    <td className="p-3.5">
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api(`/api/admin/users/${u.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ verified: !u.verified }),
                            });
                            notify(isPl ? 'Weryfikacja zaktualizowana.' : 'Verification updated.');
                            await load();
                          } catch (err) {
                            notify((err as Error).message, 'err');
                          }
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold border transition ${
                          u.verified
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {u.verified ? (isPl ? 'Tak' : 'Verified') : (isPl ? 'Nie' : 'Unverified')}
                      </button>
                    </td>
                    <td className="p-3.5">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={async () => {
                          try {
                            await api(`/api/admin/users/${u.id}`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: u.status === 'active' ? 'suspended' : 'active' }),
                            });
                            notify(isPl ? 'Status konta zmieniony.' : 'Account status updated.');
                            await Promise.all([load(), refreshBadges()]);
                          } catch (err) {
                            notify((err as Error).message, 'err');
                          }
                        }}
                        className="disabled:opacity-60"
                      >
                        <StatusBadge
                          status={u.status}
                          label={u.status === 'active' ? (isPl ? 'Aktywny' : 'Active') : (isPl ? 'Zawieszony' : 'Suspended')}
                        />
                      </button>
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          title={isPl ? 'Edytuj konto' : 'Edit account'}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <a
                          href={`/u/${u.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={isPl ? 'Publiczny profil' : 'Public profile'}
                          className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          disabled={isSelf}
                          title={isPl ? 'Usuń konto' : 'Delete user'}
                          onClick={async () => {
                            if (!window.confirm(isPl ? `Trwale usunąć konto „${u.name}” (${u.email})?` : `Permanently remove user "${u.name}" (${u.email})?`)) return;
                            try {
                              await api(`/api/admin/users/${u.id}`, { method: 'DELETE' });
                              notify(isPl ? 'Użytkownik usunięty.' : 'User deleted.', 'info');
                              await Promise.all([load(), refreshBadges()]);
                            } catch (err) {
                              notify((err as Error).message, 'err');
                            }
                          }}
                          className="p-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <AdminPagination page={page} pageSize={PAGE_SIZE} total={filtered.length} lang={lang} onChange={setPage} />

      {/* Create User Modal */}
      <AdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={isPl ? 'Dodaj nowego użytkownika' : 'Create Member Account'}
        footer={
          <>
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
              {isPl ? 'Anuluj' : 'Cancel'}
            </button>
            <button type="submit" form="admin-user-create-form" disabled={creating} className="px-5 py-2 rounded-lg bg-[#1F6B4E] text-white text-xs font-bold disabled:opacity-50">
              {creating ? '...' : (isPl ? 'Utwórz konto' : 'Create Account')}
            </button>
          </>
        }
      >
        <form id="admin-user-create-form" onSubmit={handleCreateUser} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Imię i nazwisko *' : 'Full Name *'}</span>
              <input required value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">Email *</span>
              <input type="email" required value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Hasło (min 8, litera+cyfra) *' : 'Password (8+, letter+digit) *'}</span>
              <input type="password" required value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
            </label>
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Rola' : 'Role'}</span>
              <CustomSelect
                value={createForm.role}
                searchable={false}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={[
                  { value: 'user', label: isPl ? 'Użytkownik' : 'User' },
                  { value: 'admin', label: 'Admin' },
                ]}
                onChange={(v) => setCreateForm({ ...createForm, role: v })}
              />
            </div>
            <div className="flex flex-col justify-between h-full gap-1">
              <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Dzielnica' : 'District'}</span>
              <CustomSelect
                value={createForm.current_district}
                triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                options={districts.map((d) => ({ value: d.name, label: d.name }))}
                onChange={(v) => setCreateForm({ ...createForm, current_district: v })}
              />
            </div>
          </div>
          <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
            <input type="checkbox" checked={createForm.verified} onChange={(e) => setCreateForm({ ...createForm, verified: e.target.checked })} className="accent-[#1F6B4E]" />
            {isPl ? 'Konto od razu zweryfikowane' : 'Mark account as verified'}
          </label>
        </form>
      </AdminModal>

      {/* Edit User Modal */}
      <AdminModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `${isPl ? 'Edytuj konto' : 'Edit Account'}: ${editing.name}` : ''}
        subtitle={editing?.email}
        footer={
          <>
            {editing && editing.id !== admin?.id && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await api(`/api/admin/users/${editing.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ force_logout: true }),
                    });
                    notify(isPl ? 'Wszystkie sesje użytkownika unieważnione.' : 'All active sessions revoked.', 'info');
                  } catch (err) {
                    notify((err as Error).message, 'err');
                  }
                }}
                className="mr-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-bold"
              >
                <LogOut className="w-3.5 h-3.5" />
                {isPl ? 'Wymuś wylogowanie' : 'Force Sign Out'}
              </button>
            )}
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold">
              {isPl ? 'Anuluj' : 'Cancel'}
            </button>
            <button type="submit" form="admin-user-edit-form" disabled={saving} className="px-5 py-2 rounded-lg bg-[#1F6B4E] text-white text-xs font-bold disabled:opacity-50">
              {saving ? '...' : (isPl ? 'Zapisz zmiany' : 'Save User')}
            </button>
          </>
        }
      >
        {editing && (
          <form id="admin-user-edit-form" onSubmit={handleSaveUser} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <label className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Imię i nazwisko' : 'Full Name'}</span>
                <input required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
              </label>
              <label className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight">Email</span>
                <input type="email" required value={editForm.email} onChange={(e) => setEditForm({ ...editForm, email: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
              </label>
              <label className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Miasto pochodzenia' : 'Home City'}</span>
                <input value={editForm.home_city} onChange={(e) => setEditForm({ ...editForm, home_city: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
              </label>
              <label className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight">{isPl ? 'Telefon' : 'Phone'}</span>
                <input value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="w-full h-[34px] px-3 rounded-lg border border-slate-200" />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Dzielnica' : 'District'}</span>
                <CustomSelect
                  value={editForm.current_district}
                  triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                  options={districts.map((d) => ({ value: d.name, label: d.name }))}
                  onChange={(v) => setEditForm({ ...editForm, current_district: v })}
                />
              </div>
              <div className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight block">{isPl ? 'Rola' : 'Role'}</span>
                <CustomSelect
                  value={editForm.role}
                  disabled={editing.id === admin?.id}
                  searchable={false}
                  triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                  options={[
                    { value: 'user', label: isPl ? 'Użytkownik' : 'User' },
                    { value: 'admin', label: 'Admin' },
                  ]}
                  onChange={(v) => setEditForm({ ...editForm, role: v })}
                />
              </div>
              <div className="flex flex-col justify-between h-full gap-1">
                <span className="font-semibold text-slate-700 leading-tight block">Status</span>
                <CustomSelect
                  value={editForm.status}
                  disabled={editing.id === admin?.id}
                  searchable={false}
                  triggerClassName="w-full h-[34px] px-3 rounded-lg border border-slate-200 bg-white font-semibold"
                  options={[
                    { value: 'active', label: isPl ? 'Aktywny' : 'Active' },
                    { value: 'suspended', label: isPl ? 'Zawieszony' : 'Suspended' },
                  ]}
                  onChange={(v) => setEditForm({ ...editForm, status: v })}
                />
              </div>
            </div>

            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">Bio</span>
              <textarea rows={2} value={editForm.bio} onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-200" />
            </label>

            <div className="flex flex-wrap gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={editForm.verified} onChange={(e) => setEditForm({ ...editForm, verified: e.target.checked })} className="accent-[#1F6B4E]" />
                {isPl ? 'Zweryfikowany' : 'Verified Badge'}
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={editForm.email_verified} onChange={(e) => setEditForm({ ...editForm, email_verified: e.target.checked })} className="accent-[#1F6B4E]" />
                {isPl ? 'E-mail potwierdzony' : 'Email Verified'}
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={editForm.phone_verified} onChange={(e) => setEditForm({ ...editForm, phone_verified: e.target.checked })} className="accent-[#1F6B4E]" />
                {isPl ? 'Telefon potwierdzony' : 'Phone Verified'}
              </label>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input type="checkbox" checked={editForm.location_shared} onChange={(e) => setEditForm({ ...editForm, location_shared: e.target.checked })} className="accent-[#1F6B4E]" />
                {isPl ? 'Pin na żywej mapie' : 'Live Map Pin'}
              </label>
            </div>

            <label className="block space-y-1 pt-1">
              <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#1F6B4E]" />
                {isPl ? 'Ustaw nowe hasło (opcjonalnie)' : 'Reset Password (optional)'}
              </span>
              <input
                type="password"
                value={editForm.new_password}
                onChange={(e) => setEditForm({ ...editForm, new_password: e.target.value })}
                placeholder={isPl ? 'Zostaw puste, aby nie zmieniać hasła' : 'Leave blank to keep existing password'}
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </label>
          </form>
        )}
      </AdminModal>
    </div>
  );
};
