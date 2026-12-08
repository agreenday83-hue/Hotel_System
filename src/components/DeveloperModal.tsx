import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clipboard,
  KeyRound,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { api, authHelpers } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { extractFriendlyErrorMessage, SoundFX } from '../lib/utils';
import type { AppStateResponse, PlayStoreConfig } from '../types';

interface Props {
  open: boolean;
  hotelName?: string;
  onClose: () => void;
  onLicenseUpdated: () => void;
  onStateUpdated?: (next: AppStateResponse) => void;
  showAlert: (title: string, msg: string, tone: 'info' | 'success' | 'warn' | 'error') => void;
}

type DevTab = 'license' | 'android';

export const DeveloperModal: React.FC<Props> = ({
  open,
  hotelName,
  onClose,
  onLicenseUpdated,
  onStateUpdated,
  showAlert,
}) => {
  const { t, tf, trError } = useI18n();
  const [googleSignedIn, setGoogleSignedIn] = useState(true);
  const [devPass, setDevPass] = useState('');
  const [verified, setVerified] = useState(false);
  const [activeTab, setActiveTab] = useState<DevTab>('license');
  const [expiryDate, setExpiryDate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [busy, setBusy] = useState(false);

  const [playForm, setPlayForm] = useState<PlayStoreConfig>({
    packageName: 'com.rtm.hotel',
    sha256Fingerprints: [],
    appName: hotelName || t.defaultBrandTitle,
    shortName: 'rTm',
    versionName: '1.0.0',
  });
  const [fingerprintsText, setFingerprintsText] = useState('');
  const [twaChecks, setTwaChecks] = useState<{
    secureOrigin: boolean;
    swActive: boolean;
    manifestOk: boolean;
    assetLinksOk: boolean;
    assetLinksPreview: string;
  }>({
    secureOrigin: typeof window !== 'undefined' ? window.isSecureContext : false,
    swActive: false,
    manifestOk: false,
    assetLinksOk: false,
    assetLinksPreview: '',
  });

  const runTwaDiagnostics = async () => {
    const secureOrigin = typeof window !== 'undefined' ? window.isSecureContext : false;
    let swActive = false;
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        swActive = Boolean(reg);
      } catch {
        swActive = false;
      }
    }

    let manifestOk = false;
    try {
      const mRes = await fetch('/manifest.webmanifest', { cache: 'no-store' });
      if (mRes.ok) {
        const mJson = (await mRes.json()) as {
          short_name?: string;
          display?: string;
          icons?: Array<{ src?: string }>;
        };
        manifestOk = Boolean(
          mJson.short_name &&
            mJson.display === 'standalone' &&
            Array.isArray(mJson.icons) &&
            mJson.icons.length >= 2
        );
      }
    } catch {
      manifestOk = false;
    }

    let assetLinksOk = false;
    let assetLinksPreview = '';
    try {
      const aRes = await fetch('/.well-known/assetlinks.json', { cache: 'no-store' });
      if (aRes.ok) {
        const aText = await aRes.text();
        const aJson = JSON.parse(aText);
        assetLinksOk = Array.isArray(aJson) && aJson.length > 0;
        assetLinksPreview = JSON.stringify(aJson, null, 2);
      }
    } catch {
      assetLinksOk = false;
    }

    setTwaChecks({
      secureOrigin,
      swActive,
      manifestOk,
      assetLinksOk,
      assetLinksPreview,
    });
  };

  useEffect(() => {
    if (!open) return;
    setVerified(false);
    setDevPass('');
    setActiveTab('license');
    api
      .getDevStatus()
      .then((s) => {
        setGoogleSignedIn(s.googleSignedIn !== false);
      })
      .catch(() => undefined);
  }, [open]);

  useEffect(() => {
    if (verified && activeTab === 'android') {
      runTwaDiagnostics();
    }
  }, [verified, activeTab]);

  if (!open) return null;

  const handleGoogleSignIn = async () => {
    setBusy(true);
    try {
      await authHelpers.ensureGoogleSignedIn();
      const s = await api.getDevStatus();
      setGoogleSignedIn(s.googleSignedIn !== false);
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.googleSignInErrorMsg), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!devPass.trim()) return showAlert(t.notice, t.devWarnEnterPass, 'warn');
    setBusy(true);
    try {
      const res = await api.checkDeveloperAccess(devPass);
      if (res.success) {
        setVerified(true);
        setExpiryDate(res.expiryDate || '');
        setIsActive(res.isActive !== false);
        const pc: PlayStoreConfig = res.playConfig || {
          packageName: 'com.rtm.hotel',
          sha256Fingerprints: [],
          appName: hotelName || t.defaultBrandTitle,
          shortName: 'rTm',
          versionName: '1.0.0',
        };
        setPlayForm(pc);
        setFingerprintsText((pc.sha256Fingerprints || []).join('\n'));
      }
    } catch (err) {
      showAlert(t.devErrVerifyTitle, extractFriendlyErrorMessage(err, t.devErrVerifyMsg), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveExpiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.setDeveloperExpiry({
        newExpiryDate: expiryDate,
        devPassword: devPass,
        isActive,
      });
      SoundFX.playOperation();
      showAlert(t.updated, trError(res.message), 'success');
      onClose();
      onLicenseUpdated();
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.devErrSaveMsg), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePlayConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const fingerprints = fingerprintsText
      .split(/[\n,]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    setBusy(true);
    try {
      const res = await api.saveDeveloperPlayConfig({
        config: {
          ...playForm,
          packageName: playForm.packageName.trim(),
          sha256Fingerprints: fingerprints,
          appName: playForm.appName.trim() || hotelName || t.defaultBrandTitle,
          shortName: (playForm.shortName.trim() || 'rTm').slice(0, 12),
          versionName: playForm.versionName.trim() || '1.0.0',
        },
        devPassword: devPass,
      });
      SoundFX.playOperation();
      setPlayForm(res.playConfig);
      setFingerprintsText((res.playConfig.sha256Fingerprints || []).join('\n'));
      if (res.appState && onStateUpdated) {
        onStateUpdated(res.appState);
      }
      await runTwaDiagnostics();
      showAlert(t.saved, t.devPlaySavedMsg, 'success');
    } catch (err) {
      showAlert(t.error, extractFriendlyErrorMessage(err, t.devPlaySaveErr), 'error');
    } finally {
      setBusy(false);
    }
  };

  const copyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      showAlert(t.copied, t.devCopiedMsg, 'success');
    } catch {
      showAlert(t.notice, t.devCopyManualMsg, 'info');
    }
  };

  const originUrl =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://your-hotel-domain.com';
  const bubblewrapInitCmd = `npx @bubblewrap/cli init --manifest=${originUrl}/manifest.webmanifest`;
  const bubblewrapBuildCmd = `npx @bubblewrap/cli build`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className={`w-full ${
          verified && activeTab === 'android' ? 'max-w-3xl' : 'max-w-md'
        } max-h-[90vh] flex flex-col rounded-[18px] bg-[var(--app-surface)] text-[var(--theme-text-main)] border border-[var(--theme-border-soft)] shadow-2xl overflow-hidden transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 bg-[#0f172a] text-white shrink-0">
          <div className="flex items-center gap-2 font-bold text-sm">
            <KeyRound className="w-4 h-4 text-amber-400" />
            <span>{t.devModalTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/15 border border-white/30 text-white font-extrabold flex items-center justify-center cursor-pointer"
            aria-label={t.close}
          >
            ×
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {!googleSignedIn ? (
            <div className="space-y-4 text-center">
              <p className="text-xs text-[var(--theme-text-muted)] leading-relaxed">
                {t.devGoogleLead}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="btn-grad-primary w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
              >
                {t.welcomeGoogleBtn}
              </button>
            </div>
          ) : !verified ? (
            <form onSubmit={handleVerify} className="space-y-4">
              <div>
                <label className="block text-xs font-bold mb-1.5">{t.devPassLabel}</label>
                <input
                  type="password"
                  autoFocus
                  value={devPass}
                  onChange={(e) => setDevPass(e.target.value)}
                  className="hotel-input w-full px-3.5 py-2.5 text-sm"
                  placeholder={t.devPassPh}
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="btn-grad-secondary w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
              >
                {t.devVerifyBtn}
              </button>
            </form>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-emerald-600 dark:text-emerald-400 font-bold text-xs flex items-center gap-1.5 mb-0">
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t.devVerifiedOk}</span>
                </p>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--theme-border-soft)]">
                  <button
                    type="button"
                    onClick={() => setActiveTab('license')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      activeTab === 'license'
                        ? 'btn-grad-primary text-white shadow-xs'
                        : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)]'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{t.devTabLicense}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('android')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                      activeTab === 'android'
                        ? 'btn-grad-primary text-white shadow-xs'
                        : 'text-[var(--theme-text-muted)] hover:text-[var(--theme-text-main)]'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>{t.devTabAndroid}</span>
                  </button>
                </div>
              </div>

              {activeTab === 'license' ? (
                <form onSubmit={handleSaveExpiry} className="space-y-4">
                  <div className="hotel-subtle-box p-3 text-xs flex items-center justify-between gap-2">
                    <span className="font-bold text-[var(--theme-text-muted)]">{t.devCurrentStatus}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-md font-extrabold text-white ${
                        !isActive
                          ? 'bg-rose-600'
                          : expiryDate &&
                              !Number.isNaN(new Date(`${expiryDate}T23:59:59.999`).getTime()) &&
                              Date.now() > new Date(`${expiryDate}T23:59:59.999`).getTime()
                            ? 'bg-amber-600'
                            : 'bg-emerald-600'
                      }`}
                    >
                      {!isActive
                        ? t.devStatusStopped
                        : !expiryDate
                          ? t.devStatusOpen
                          : !Number.isNaN(new Date(`${expiryDate}T23:59:59.999`).getTime()) &&
                              Date.now() > new Date(`${expiryDate}T23:59:59.999`).getTime()
                            ? tf('devStatusExpired', { date: expiryDate })
                            : tf('devStatusActiveUntil', { date: expiryDate })}
                    </span>
                  </div>

                  <label className="hotel-subtle-box flex items-center justify-between p-3 cursor-pointer">
                    <span className="text-sm font-bold">{t.devEnableSystem}</span>
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="w-5 h-5 accent-emerald-600"
                    />
                  </label>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block text-xs font-bold">
                        {t.devExpiryOptionalLabel}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setIsActive(true);
                          setExpiryDate('');
                        }}
                        className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {t.devActivateOpenQuick}
                      </button>
                    </div>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="hotel-input w-full px-3.5 py-2.5 text-sm"
                    />
                    <p className="text-[11px] text-[var(--theme-text-muted)] mt-1 mb-0">
                      {t.devExpiryHint}
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-grad-success w-full min-h-[44px] text-sm font-bold disabled:opacity-60"
                  >
                    {t.devSaveUpdateBtn}
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-extrabold text-sm text-[var(--theme-accent-primary)]">
                      <Smartphone className="w-4 h-4" />
                      <span>{t.devTwaHeading}</span>
                    </div>
                    <button
                      type="button"
                      onClick={runTwaDiagnostics}
                      className="btn-grad-info px-3 py-1.5 text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>{t.devRecheckBtn}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    {[
                      {
                        ok: twaChecks.secureOrigin,
                        label: t.devChkHttps,
                        detail: t.devChkHttpsSub,
                      },
                      {
                        ok: twaChecks.manifestOk,
                        label: t.devChkManifest,
                        detail: t.devChkManifestSub,
                      },
                      {
                        ok: twaChecks.swActive,
                        label: t.devChkSw,
                        detail: t.devChkSwSub,
                      },
                      {
                        ok: twaChecks.assetLinksOk,
                        label: t.devChkAssetLinks,
                        detail: t.devChkAssetLinksSub,
                      },
                    ].map((chk) => (
                      <div
                        key={chk.label}
                        className="hotel-subtle-box p-3 flex items-start gap-2"
                      >
                        {chk.ok ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="font-extrabold">{chk.label}</div>
                          <div className="text-[11px] text-[var(--theme-text-muted)]">
                            {chk.detail}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <form
                      onSubmit={handleSavePlayConfig}
                      className="hotel-subtle-box p-4 space-y-3 text-sm"
                    >
                      <div className="flex items-center gap-2 font-extrabold text-xs">
                        <QrCode className="w-4 h-4 text-emerald-600" />
                        <span>{t.devBindAndroidTitle}</span>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1">
                          {t.devPkgNameLabel}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={playForm.packageName}
                          onChange={(e) =>
                            setPlayForm({ ...playForm, packageName: e.target.value })
                          }
                          placeholder="com.rtm.hotel"
                          className="hotel-input w-full px-3 py-2 text-xs font-mono-nums"
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-xs font-bold mb-1">{t.devAppNameLabel}</label>
                          <input
                            type="text"
                            value={playForm.appName}
                            onChange={(e) =>
                              setPlayForm({ ...playForm, appName: e.target.value })
                            }
                            className="hotel-input w-full px-2.5 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">{t.devShortNameLabel}</label>
                          <input
                            type="text"
                            maxLength={12}
                            value={playForm.shortName}
                            onChange={(e) =>
                              setPlayForm({ ...playForm, shortName: e.target.value })
                            }
                            className="hotel-input w-full px-2.5 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold mb-1">{t.devVersionLabel}</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={playForm.versionName}
                            onChange={(e) =>
                              setPlayForm({ ...playForm, versionName: e.target.value })
                            }
                            className="hotel-input w-full px-2.5 py-2 text-xs font-mono-nums"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1">
                          {t.devSha256Label}
                        </label>
                        <textarea
                          rows={2}
                          dir="ltr"
                          value={fingerprintsText}
                          onChange={(e) => setFingerprintsText(e.target.value)}
                          placeholder="AA:BB:CC:..."
                          className="hotel-input w-full px-3 py-2 text-xs font-mono-nums"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="btn-grad-primary w-full py-2 text-xs"
                      >
                        {t.devSavePlayBtn}
                      </button>
                    </form>

                    <div className="hotel-subtle-box p-4 space-y-2.5 text-xs">
                      <div className="font-extrabold">
                        {t.devBubblewrapHeading}
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950 text-sky-300 font-mono-nums text-[11px]">
                        <code dir="ltr" className="truncate">
                          {bubblewrapInitCmd}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyCommand(bubblewrapInitCmd)}
                          className="p-1.5 rounded-lg bg-white/10 text-white shrink-0 cursor-pointer"
                          title={t.devCopyTitle}
                        >
                          <Clipboard className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950 text-sky-300 font-mono-nums text-[11px]">
                        <code dir="ltr">{bubblewrapBuildCmd}</code>
                        <button
                          type="button"
                          onClick={() => copyCommand(bubblewrapBuildCmd)}
                          className="p-1.5 rounded-lg bg-white/10 text-white shrink-0 cursor-pointer"
                          title={t.devCopyTitle}
                        >
                          <Clipboard className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {twaChecks.assetLinksPreview && (
                        <pre
                          dir="ltr"
                          className="text-[11px] font-mono-nums max-h-28 overflow-auto p-2.5 rounded-xl bg-slate-950 text-emerald-300 mb-0"
                        >
                          {twaChecks.assetLinksPreview}
                        </pre>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
