import React, { useEffect, useState } from 'react';
import { updatePassword } from 'firebase/auth';
import { CheckCircle2, Database, KeyRound, LogOut, Save, ShieldCheck, Upload } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { REGIONAL_PRODUCTS, UTTARAKHAND_DISTRICTS } from '../../data/uttarakhandData';
import {
  createNotification,
  listAllUsersAdmin,
  listPredictionLogs,
  PredictionLogRecord,
  updateUserProfile,
  UserProfile,
  UserRole,
} from '../../lib/firestoreService';
import { getDistrictDisplayName, getProductDisplayName } from '../../lib/i18n';

export const ProfileSettingsView: React.FC = () => {
  const { user, profile, isAdmin, theme, toggleTheme, language, setLanguage, t, refreshProfile, logout, showToast } =
    useApp();

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [district, setDistrict] = useState(profile?.district || 'Nainital');
  const [location, setLocation] = useState(profile?.location || '');
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl || '');
  const [role, setRole] = useState<UserRole>(profile?.role || 'farmer');
  const [preferredProducts, setPreferredProducts] = useState<string[]>(
    profile?.preferredProducts || ['Himalayan Apple']
  );
  const [newPassword, setNewPassword] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName || '');
    setDistrict(profile.district || 'Nainital');
    setLocation(profile.location || '');
    setPhotoUrl(profile.photoUrl || '');
    setRole(profile.role || 'farmer');
    setPreferredProducts(profile.preferredProducts || ['Himalayan Apple']);
  }, [profile]);

  const toggleProduct = (name: string) => {
    setPreferredProducts((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : prev.length < 6 ? [...prev, name] : prev
    );
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.emailVerified) {
      showToast(
        language === 'hi'
          ? 'Firestore प्रोफ़ाइल अपडेट करने के लिए कृपया अपना ईमेल सत्यापित करें।'
          : 'Please verify your email to update your Firestore profile.',
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      await updateUserProfile(
        user.uid,
        {
          fullName,
          district,
          location,
          photoUrl,
          role,
          preferredProducts,
          language,
          theme,
        },
        isAdmin
      );
      await refreshProfile();
      showToast(
        language === 'hi'
          ? 'प्रोफ़ाइल और प्राथमिकताएं Firestore में सहेजी गईं।'
          : 'Profile and preferences saved to Firestore.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'प्रोफ़ाइल सहेजा नहीं जा सका।'
          : 'Unable to save profile.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || newPassword.length < 6) {
      showToast(
        language === 'hi'
          ? 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
          : 'New password must be at least 6 characters.',
        'error'
      );
      return;
    }
    try {
      await updatePassword(user, newPassword);
      setNewPassword('');
      showToast(
        language === 'hi' ? 'पासवर्ड सफलतापूर्वक अपडेट हो गया।' : 'Password updated successfully.',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : language === 'hi'
          ? 'पासवर्ड बदलने के लिए पुनः लॉगिन आवश्यक है।'
          : 'Re-authentication required to change password.',
        'error'
      );
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSaveProfile}
        className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-5"
      >
        <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.settings.profileTitle}</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">{t.settings.fullName}</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">
              {t.settings.emailLabel} ({user?.emailVerified ? t.settings.verifiedYes : t.settings.verifiedNo})
            </label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full px-3 py-2 rounded-xl bg-[#EFEEE4] dark:bg-[#101714]/60 border border-[#252C29]/10 text-sm opacity-75"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{t.settings.primaryDistrict}</label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm"
            >
              {UTTARAKHAND_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {getDistrictDisplayName(d.name, language)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{t.settings.rolePersona}</label>
            <select
              value={role}
              disabled={!isAdmin && role === 'admin'}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm"
            >
              <option value="farmer">{t.roles.farmer}</option>
              <option value="business">{t.roles.business}</option>
              <option value="researcher">{t.roles.researcher}</option>
              <option value="general">{t.roles.general}</option>
              {isAdmin && <option value="admin">{t.roles.admin}</option>}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{t.settings.villageLocation}</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t.settings.locationPlaceholder}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">{t.settings.photoUrl}</label>
            <input
              type="url"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="https://..."
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium">{t.settings.preferredCommodities}</label>
          <div className="flex flex-wrap gap-2">
            {REGIONAL_PRODUCTS.map((p) => {
              const selected = preferredProducts.includes(p.name);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleProduct(p.name)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    selected
                      ? 'bg-[#285B48] text-white'
                      : 'bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15'
                  }`}
                >
                  {getProductDisplayName(p.name, language)}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#173F35] text-[#F7F5ED] text-xs font-semibold hover:bg-[#285B48] cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? t.settings.saving : t.settings.saveChanges}
        </button>
      </form>

      <div className="lg:col-span-5 space-y-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <h3 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.settings.interfaceLanguage}</h3>
          <div className="flex items-center justify-between py-2 border-b border-[#252C29]/10 dark:border-white/10 text-sm">
            <span>{t.settings.colorTheme}</span>
            <button
              type="button"
              onClick={toggleTheme}
              className="px-3 py-1.5 rounded-lg bg-[#EFEEE4] dark:bg-[#101714] text-xs font-semibold cursor-pointer"
            >
              {theme === 'dark' ? t.common.switchToLight : t.common.switchToDark}
            </button>
          </div>
          <div className="flex items-center justify-between py-2 text-sm">
            <span>{t.settings.interfaceLangLabel}</span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  language === 'en' ? 'bg-[#173F35] text-white' : 'bg-[#F7F5ED] dark:bg-[#101714]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                  language === 'hi' ? 'bg-[#173F35] text-white' : 'bg-[#F7F5ED] dark:bg-[#101714]'
                }`}
              >
                हिन्दी
              </button>
            </div>
          </div>
        </div>

        <form
          onSubmit={handleChangePassword}
          className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4"
        >
          <h3 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED] flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#C5A66A]" /> {t.settings.accountSecurity}
          </h3>
          <div>
            <label className="block text-xs font-medium mb-1">{t.settings.updatePasswordLabel}</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={t.settings.minPasswordPlaceholder}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-sm"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#285B48] text-white text-xs font-semibold cursor-pointer"
            >
              {t.settings.updatePasswordBtn}
            </button>
            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-300 text-red-700 dark:text-red-300 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> {t.common.logout}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export const AdminConsoleView: React.FC = () => {
  const { user, isAdmin, language, t, showToast } = useApp();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [logs, setLogs] = useState<PredictionLogRecord[]>([]);
  const [mlStatus, setMlStatus] = useState<{
    mlServiceConnected: boolean;
    engineMode: string;
    isDemoData: boolean;
    metricsAvailable: boolean;
    validationStatus: string;
    datasetSource: string;
    lastUpdated: string | null;
    notice: string;
    models: {
      id: string;
      name: string;
      algorithms: string[];
      status: string;
      trained: boolean;
      metricsAvailable: boolean;
      datasetSource: string;
      lastUpdated: string | null;
      usableGenuineRecords?: number;
      syntheticRecordsExcluded?: number;
      metrics:
        | { mae: number; rmse: number; r2: number }
        | { flaggedRatePct: number; contamination: number }
        | null;
    }[];
  } | null>(null);
  const [csvValidation, setCsvValidation] = useState<string | null>(null);
  const [broadcastMsg, setBroadcastMsg] = useState('');

  useEffect(() => {
    if (!isAdmin || !user?.uid) return;
    listAllUsersAdmin().then(setUsers).catch(() => {});
    listPredictionLogs(user.uid, true).then(setLogs).catch(() => {});
    fetch('/api/ml/metrics').then((r) => r.json()).then(setMlStatus).catch(() => {});
  }, [isAdmin, user?.uid]);

  if (!isAdmin) {
    return (
      <div className="p-8 rounded-2xl bg-white dark:bg-[#17211D] border border-red-200 text-center">
        <p className="text-sm font-semibold text-red-700">{t.admin.restricted}</p>
      </div>
    );
  }

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const lines = text.trim().split('\n');
      const headers = (lines[0] || '').split(',').map((h) => h.trim().toLowerCase());
      const required = ['date', 'district', 'product', 'price_per_kg'];
      const missing = required.filter((r) => !headers.includes(r));
      if (missing.length > 0) {
        setCsvValidation(
          language === 'hi'
            ? `सत्यापन विफल — आवश्यक कॉलम अनुपस्थित: ${missing.join(', ')}`
            : `Validation failed — missing columns: ${missing.join(', ')}`
        );
      } else {
        setCsvValidation(
          language === 'hi'
            ? `आवश्यक स्कीमा कॉलम (${headers.join(', ')}) के साथ ${Math.max(0, lines.length - 1)} पंक्तियां सत्यापित हुईं।`
            : `Validated ${Math.max(0, lines.length - 1)} dataset rows across required schema columns (${headers.join(', ')}).`
        );
        showToast(
          language === 'hi' ? 'CSV डेटासेट स्कीमा सत्यापित हुआ।' : 'CSV dataset schema validated.',
          'success'
        );
      }
    };
    reader.readAsText(file);
  };

  const handleAdminAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid || !broadcastMsg.trim()) return;
    try {
      await createNotification(user.uid, {
        title: language === 'hi' ? 'प्रशासक सिस्टम सूचना' : 'Admin System Notice',
        message: broadcastMsg.trim(),
        category: 'system',
        severity: 'info',
        read: false,
      });
      setBroadcastMsg('');
      showToast(language === 'hi' ? 'सिस्टम सूचना सहेजी गई।' : 'System notice recorded.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : language === 'hi' ? 'सहेजा नहीं जा सका।' : 'Failed.',
        'error'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.admin.registeredUsers}</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{users.length}</p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.admin.mlConnection}</p>
          <p className="text-base font-bold mt-1 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#C5A66A]" />
            {mlStatus?.mlServiceConnected ? t.admin.connectedFastApi : t.common.sampleModeShort}
          </p>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10">
          <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.admin.loggedPredictions}</p>
          <p className="text-2xl font-bold tabular-nums mt-1">{logs.length}</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4">
          <h2 className="text-base font-bold text-[#173F35] dark:text-[#F7F5ED] flex items-center gap-2">
            <Database className="w-4 h-4 text-[#285B48]" /> {t.admin.registryStatus}
          </h2>
          <p className="text-xs text-[#252C29]/70 dark:text-[#F2EFE5]/70">{mlStatus?.notice}</p>
          {mlStatus && (
            <div className="grid sm:grid-cols-3 gap-2 text-[11px] p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714]">
              <div>
                <p className="text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.admin.datasetSource}</p>
                <p className="font-semibold text-[#173F35] dark:text-[#F7F5ED]">{mlStatus.datasetSource}</p>
              </div>
              <div>
                <p className="text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.admin.validationStatus}</p>
                <p className="font-semibold text-[#173F35] dark:text-[#F7F5ED]">{mlStatus.validationStatus}</p>
              </div>
              <div>
                <p className="text-[#252C29]/60 dark:text-[#F2EFE5]/60">{t.admin.lastUpdated}</p>
                <p className="font-semibold text-[#173F35] dark:text-[#F7F5ED]">
                  {mlStatus.lastUpdated || t.admin.notAvailableUntrained}
                </p>
              </div>
            </div>
          )}
          <div className="divide-y divide-[#252C29]/10 dark:divide-white/10 text-xs">
            {(mlStatus?.models || []).map((m) => (
              <div key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{m.name}</p>
                  <p className="text-[#252C29]/65 dark:text-[#F2EFE5]/65">{m.algorithms.join(' · ')}</p>
                  <p className="text-[11px] text-[#252C29]/60 dark:text-[#F2EFE5]/60 tabular-nums mt-0.5">
                    {m.trained && m.metricsAvailable && m.metrics
                      ? 'mae' in m.metrics
                        ? `Verified: MAE ${m.metrics.mae} · RMSE ${m.metrics.rmse} · R² ${m.metrics.r2}`
                        : `Verified: Flagged ${m.metrics.flaggedRatePct}% · Contamination ${m.metrics.contamination}`
                      : m.status === 'BLOCKED_INSUFFICIENT_DATA'
                      ? `${m.usableGenuineRecords ?? 0} genuine · ${m.syntheticRecordsExcluded ?? 0} synthetic excluded · 0 trained artifacts`
                      : t.reports.metricsUnavailableSample}
                  </p>
                </div>
                <span className="font-medium text-[#285B48] dark:text-[#C5A66A]">{m.status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-3">
            <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED] flex items-center gap-2">
              <Upload className="w-4 h-4" /> {t.admin.csvValidator}
            </h3>
            <p className="text-xs text-[#252C29]/65 dark:text-[#F2EFE5]/65">{t.admin.csvDesc}</p>
            <input type="file" accept=".csv" onChange={handleCsvUpload} className="text-xs w-full" />
            {csvValidation && (
              <p className="text-xs p-3 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#285B48] shrink-0 mt-0.5" />
                <span>{csvValidation}</span>
              </p>
            )}
          </div>

          <form
            onSubmit={handleAdminAlert}
            className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-3"
          >
            <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.admin.logNoticeTitle}</h3>
            <input
              type="text"
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
              placeholder={t.admin.noticePlaceholder}
              className="w-full px-3 py-2 rounded-xl bg-[#F7F5ED] dark:bg-[#101714] border border-[#252C29]/15 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#173F35] text-white text-xs font-semibold cursor-pointer"
            >
              {t.admin.saveNoticeBtn}
            </button>
          </form>
        </div>
      </div>

      {/* Users Table */}
      <div className="p-6 rounded-2xl bg-white dark:bg-[#17211D] border border-[#252C29]/10 dark:border-white/10 space-y-4 overflow-x-auto">
        <h3 className="text-sm font-bold text-[#173F35] dark:text-[#F7F5ED]">{t.admin.userDirectory}</h3>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[#252C29]/10 text-left text-[#252C29]/65 dark:text-[#F2EFE5]/65">
              <th className="py-2 pr-3">{t.admin.colName}</th>
              <th className="py-2 pr-3">{t.admin.colEmail}</th>
              <th className="py-2 pr-3">{t.admin.colRole}</th>
              <th className="py-2">{t.admin.colDistrict}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#252C29]/8">
            {users.map((u) => (
              <tr key={u.uid} className="h-10">
                <td className="pr-3 font-medium">{u.fullName}</td>
                <td className="pr-3">{u.email}</td>
                <td className="pr-3">{t.roles[u.role] || u.role}</td>
                <td>{getDistrictDisplayName(u.district, language)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
