import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Database, HardDrive, KeyRound, Server, ShieldCheck, XCircle } from 'lucide-react';
import { useAdmin } from '../AdminContext';
import { api } from '../../lib/api';
import { PageHeader, StatCard } from '../components/AdminUi';

interface SystemInfo {
  runtime: {
    nodeVersion: string;
    uptimeSeconds: number;
    isProd: boolean;
    dbBytes: number;
    uploadsCount: number;
    uploadsBytes: number;
  };
  integrations: {
    smtpConfigured: boolean;
    smsConfigured: boolean;
    googleOAuthConfigured: boolean;
    stripeConfigured: boolean;
    nsfwModelPresent: boolean;
  };
  backups: Array<{
    filename: string;
    sizeBytes: number;
    createdAt: string;
  }>;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export const AdminSystemPage: React.FC = () => {
  const { lang, notify } = useAdmin();
  const isPl = lang === 'pl';

  const [info, setInfo] = useState<SystemInfo | null>(null);
  const [backingUp, setBackingUp] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPw, setChangingPw] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api<SystemInfo>('/api/admin/system');
      setInfo(res);
    } catch (err) {
      notify((err as Error).message, 'err');
    }
  }, [notify]);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener('nomady:admin-refresh', handler);
    return () => window.removeEventListener('nomady:admin-refresh', handler);
  }, [load]);

  const handleBackup = async () => {
    setBackingUp(true);
    try {
      const res = await api<{ backup: { filename: string }; backups: SystemInfo['backups'] }>('/api/admin/system/backup', {
        method: 'POST',
      });
      setInfo((prev) => (prev ? { ...prev, backups: res.backups } : prev));
      notify(isPl ? `Utworzono kopię: ${res.backup.filename}` : `Backup created: ${res.backup.filename}`);
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setBackingUp(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      notify(isPl ? 'Nowe hasła nie są identyczne.' : 'New passwords do not match.', 'err');
      return;
    }
    setChangingPw(true);
    try {
      await api('/api/admin/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      notify(isPl ? 'Hasło administratora zmienione.' : 'Administrator password updated.');
    } catch (err) {
      notify((err as Error).message, 'err');
    } finally {
      setChangingPw(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isPl ? 'System, Kopie Zapasowe i Bezpieczeństwo' : 'System Health, Backups & Security'}
        description={
          isPl
            ? 'Stan środowiska uruchomieniowego, integracje, migawki bazy SQLite oraz zmiana hasła.'
            : 'Monitor server runtime, active integrations, SQLite database snapshots, and admin credentials.'
        }
      />

      {info && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <StatCard label="Node.js" value={info.runtime.nodeVersion} hint={info.runtime.isProd ? 'production' : 'development'} icon={Server} />
            <StatCard label={isPl ? 'Czas pracy' : 'Server Uptime'} value={formatUptime(info.runtime.uptimeSeconds)} icon={ShieldCheck} accent="emerald" />
            <StatCard label={isPl ? 'Rozmiar Bazy (SQLite)' : 'Database Size'} value={formatBytes(info.runtime.dbBytes)} hint={`${info.backups.length} backups`} icon={Database} accent="green" />
            <StatCard label={isPl ? 'Przesłane zdjęcia' : 'Uploaded Media'} value={info.runtime.uploadsCount} hint={formatBytes(info.runtime.uploadsBytes)} icon={HardDrive} />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Integrations Status */}
            <div className="xl:col-span-5 p-5 rounded-xl bg-white border border-slate-200 space-y-3.5">
              <h2 className="font-display font-bold text-sm text-slate-900">
                {isPl ? 'Integracje i Zabezpieczenia' : 'Platform Integrations'}
              </h2>
              <div className="divide-y divide-slate-100 text-xs">
                {[
                  { label: 'NSFW ViT ONNX Scanner', ok: info.integrations.nsfwModelPresent },
                  { label: 'SMTP Transactional Email', ok: info.integrations.smtpConfigured },
                  { label: 'SMS OTP Gateway', ok: info.integrations.smsConfigured },
                  { label: 'Google OAuth Sign-In', ok: info.integrations.googleOAuthConfigured },
                  { label: 'Stripe Escrow Payments', ok: info.integrations.stripeConfigured },
                ].map((item) => (
                  <div key={item.label} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    {item.ok ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" /> {isPl ? 'Aktywne' : 'Configured'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-400 font-semibold">
                        <XCircle className="w-3.5 h-3.5" /> {isPl ? 'Brak kluczy' : 'Not configured'}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Database Backups */}
            <div className="xl:col-span-7 p-5 rounded-xl bg-white border border-slate-200 space-y-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display font-bold text-sm text-slate-900">
                    {isPl ? 'Kopie zapasowe SQLite' : 'Database Snapshots (SQLite)'}
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    {isPl ? 'Przechowywane w data/backups (maks. 10 ostatnich).' : 'Stored in data/backups (retaining latest 10 snapshots).'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleBackup}
                  disabled={backingUp}
                  className="px-4 py-2 rounded-xl bg-[#121419] hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  {backingUp ? '...' : (isPl ? 'Utwórz kopię teraz' : 'Create Backup Now')}
                </button>
              </div>
              {info.backups.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">{isPl ? 'Brak zapisanych kopii.' : 'No backup snapshots yet.'}</p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
                  {info.backups.map((b) => (
                    <div key={b.filename} className="py-2 flex items-center justify-between gap-3">
                      <span className="font-mono font-semibold text-slate-800 truncate">{b.filename}</span>
                      <span className="text-slate-400 shrink-0">
                        {formatBytes(b.sizeBytes)} · {b.createdAt.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Change Admin Password */}
      <form onSubmit={handlePasswordChange} className="p-5 rounded-xl bg-white border border-slate-200 space-y-4 max-w-xl text-xs">
        <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900">
          <KeyRound className="w-4 h-4 text-[#1F6B4E]" />
          {isPl ? 'Zmień hasło administratora' : 'Change Administrator Password'}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">{isPl ? 'Obecne hasło' : 'Current Password'}</span>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">{isPl ? 'Nowe hasło' : 'New Password'}</span>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </label>
          <label className="block space-y-1">
            <span className="font-semibold text-slate-700">{isPl ? 'Powtórz nowe' : 'Confirm Password'}</span>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={changingPw}
          className="px-5 py-2 rounded-lg bg-[#1F6B4E] hover:bg-[#16523B] text-white font-bold disabled:opacity-50"
        >
          {changingPw ? '...' : (isPl ? 'Aktualizuj hasło' : 'Update Admin Password')}
        </button>
      </form>
    </div>
  );
};
