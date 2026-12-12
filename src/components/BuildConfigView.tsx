import { AlertCircle, CheckCircle2, RotateCcw } from 'lucide-react';
import {
  DEFAULT_BUILD_CONFIG,
  validateBuildConfig,
  type PortBuildConfig,
} from '../utils/portGenerator';

interface BuildConfigViewProps {
  config: PortBuildConfig;
  onChange: (next: PortBuildConfig) => void;
  onOpenExplorer: () => void;
}

export function BuildConfigView({
  config,
  onChange,
  onOpenExplorer,
}: BuildConfigViewProps) {
  const issues = validateBuildConfig(config);
  const issueByField = new Map(issues.map((i) => [i.field, i.message]));

  const update = <K extends keyof PortBuildConfig>(key: K, value: PortBuildConfig[K]) => {
    onChange({ ...config, [key]: value });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Configurazione Build Android &amp; GitHub Actions
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Ogni modifica aggiorna in tempo reale <span className="font-mono">AndroidManifest.xml</span>,{' '}
            <span className="font-mono">build.gradle.kts</span>,{' '}
            <span className="font-mono">android_vulkan_scaler.cpp</span> e{' '}
            <span className="font-mono">build-android-apk.yml</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChange(DEFAULT_BUILD_CONFIG)}
          className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Ripristina Predefiniti
        </button>
      </div>

      {/* Validation Banner */}
      {issues.length > 0 ? (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-900"
        >
          <AlertCircle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Correggi {issues.length} {issues.length === 1 ? 'campo' : 'campi'} prima di esportare lo ZIP
            </p>
            <ul className="mt-1 list-disc list-inside text-red-800 space-y-0.5">
              {issues.map((issue) => (
                <li key={issue.field}>{issue.message}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>
              Configurazione valida per <span className="font-mono font-medium">{config.applicationId}</span> (Android API{' '}
              {config.minSdk}+ · arm64-v8a · Vulkan).
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenExplorer}
            className="text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Verifica file generati
          </button>
        </div>
      )}

      {/* Identity & Upstream Grid */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-900">Identità App Android &amp; Sorgente Upstream</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Metadati del pacchetto .apk e riferimento al repository ufficiale MarathonRecomp v1.0.0
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="cfg-app-name" className="block text-sm font-medium text-slate-800 mb-1.5">
              Nome Applicazione Android
            </label>
            <input
              id="cfg-app-name"
              type="text"
              value={config.appName}
              onChange={(e) => update('appName', e.target.value)}
              className={`w-full px-3.5 py-2 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 ${
                issueByField.has('appName') ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {issueByField.has('appName') && (
              <p className="mt-1 text-xs text-red-700">{issueByField.get('appName')}</p>
            )}
          </div>

          <div>
            <label htmlFor="cfg-app-id" className="block text-sm font-medium text-slate-800 mb-1.5">
              Application ID (Package Name)
            </label>
            <input
              id="cfg-app-id"
              type="text"
              value={config.applicationId}
              onChange={(e) => update('applicationId', e.target.value)}
              className={`w-full px-3.5 py-2 text-sm font-mono bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 ${
                issueByField.has('applicationId') ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {issueByField.has('applicationId') && (
              <p className="mt-1 text-xs text-red-700">{issueByField.get('applicationId')}</p>
            )}
          </div>

          <div>
            <label htmlFor="cfg-app-version" className="block text-sm font-medium text-slate-800 mb-1.5">
              Versione Release (.apk)
            </label>
            <input
              id="cfg-app-version"
              type="text"
              value={config.appVersion}
              onChange={(e) => update('appVersion', e.target.value)}
              className={`w-full px-3.5 py-2 text-sm font-mono bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 ${
                issueByField.has('appVersion') ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {issueByField.has('appVersion') && (
              <p className="mt-1 text-xs text-red-700">{issueByField.get('appVersion')}</p>
            )}
          </div>

          <div>
            <label htmlFor="cfg-min-sdk" className="block text-sm font-medium text-slate-800 mb-1.5">
              Android Min SDK (API Level)
            </label>
            <select
              id="cfg-min-sdk"
              value={config.minSdk}
              onChange={(e) =>
                update('minSdk', Number(e.target.value) as PortBuildConfig['minSdk'])
              }
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value={29}>Android 10 (API 29) — Massima compatibilità (Consigliato)</option>
              <option value={30}>Android 11 (API 30) — Surface.setFrameRate nativo</option>
              <option value={31}>Android 12 (API 31) — Game Mode API &amp; VibratorManager</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-upstream-url" className="block text-sm font-medium text-slate-800 mb-1.5">
              Repository Upstream
            </label>
            <input
              id="cfg-upstream-url"
              type="url"
              value={config.upstreamRepoUrl}
              onChange={(e) => update('upstreamRepoUrl', e.target.value)}
              className={`w-full px-3.5 py-2 text-sm font-mono bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 ${
                issueByField.has('upstreamRepoUrl') ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {issueByField.has('upstreamRepoUrl') && (
              <p className="mt-1 text-xs text-red-700">{issueByField.get('upstreamRepoUrl')}</p>
            )}
          </div>

          <div>
            <label htmlFor="cfg-upstream-ref" className="block text-sm font-medium text-slate-800 mb-1.5">
              Commit SHA / Branch Upstream (v1.0.0)
            </label>
            <input
              id="cfg-upstream-ref"
              type="text"
              value={config.upstreamRef}
              onChange={(e) => update('upstreamRef', e.target.value)}
              className={`w-full px-3.5 py-2 text-sm font-mono bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 ${
                issueByField.has('upstreamRef') ? 'border-red-400' : 'border-slate-300'
              }`}
            />
            {issueByField.has('upstreamRef') && (
              <p className="mt-1 text-xs text-red-700">{issueByField.get('upstreamRef')}</p>
            )}
          </div>
        </div>
      </div>

      {/* Vulkan, Adaptive Refresh Rate (Replaces ProMotion), Secrets & Signing */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Motore Vulkan, Refresh Rate Adattivo (Sostituto ProMotion) &amp; Firma APK
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configura come KronosAndroid gestisce display AMOLED 60/90/120/144Hz, shader SPIR-V e firma su GitHub Actions
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label htmlFor="cfg-renderer" className="block text-sm font-medium text-slate-800 mb-1.5">
              Backend Grafico Vulkan
            </label>
            <select
              id="cfg-renderer"
              value={config.rendererBackend}
              onChange={(e) =>
                update('rendererBackend', e.target.value as PortBuildConfig['rendererBackend'])
              }
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="vulkan-1.3-native">Vulkan 1.3 Nativo via Plume (Consigliato — Adreno/Xclipse/Turnip)</option>
              <option value="vulkan-1.1-compat">Vulkan 1.1 Compat (Mali / Driver OEM datati)</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-refresh-mode" className="block text-sm font-medium text-slate-800 mb-1.5">
              Modalità Refresh Rate Adattivo (Adattamento da ProMotion)
            </label>
            <select
              id="cfg-refresh-mode"
              value={config.adaptiveRefreshMode}
              onChange={(e) =>
                update('adaptiveRefreshMode', e.target.value as PortBuildConfig['adaptiveRefreshMode'])
              }
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="adaptive-120hz-fg">Adaptive 120Hz + Vulkan Optical-Flow FG (60Hz sim -&gt; 120 FPS)</option>
              <option value="90hz-smooth">90Hz Smooth AMOLED (AChoreographer + FSR 1.0)</option>
              <option value="60hz-locked">60Hz Locked + ADPF Game Mode (Massima stabilità &amp; batteria)</option>
              <option value="unlocked-max">Display Max Hz (120/144Hz Handhelds via setFrameRate)</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-secrets-mode" className="block text-sm font-medium text-slate-800 mb-1.5">
              Modalità GitHub Actions Secrets
            </label>
            <select
              id="cfg-secrets-mode"
              value={config.secretMode}
              onChange={(e) =>
                update('secretMode', e.target.value as PortBuildConfig['secretMode'])
              }
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="single-archive">Archivio Unico (GAME_FILES_ARCHIVE_URL)</option>
              <option value="individual-secrets">3 Secret Separati (DEFAULT_XEX_URL + Shader)</option>
            </select>
          </div>

          <div>
            <label htmlFor="cfg-signing" className="block text-sm font-medium text-slate-800 mb-1.5">
              Firma APK su GitHub Actions
            </label>
            <select
              id="cfg-signing"
              value={config.signingMode}
              onChange={(e) =>
                update('signingMode', e.target.value as PortBuildConfig['signingMode'])
              }
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="debug-sideload">Debug/Sideload Ready (Installazione diretta immediata)</option>
              <option value="release-keystore">Release Keystore (.jks via ANDROID_KEYSTORE_BASE64)</option>
            </select>
          </div>
        </div>

        {/* Feature Checkboxes */}
        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={config.enableDirectXisoImport}
              onChange={(e) => update('enableDirectXisoImport', e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 accent-emerald-700 text-emerald-700 focus:ring-emerald-600"
            />
            <span className="text-sm">
              <span className="font-semibold text-slate-900 block">
                Importazione Diretta .xiso / .iso via Android SAF
              </span>
              <span className="text-xs text-slate-500">
                Apre immagini da 6+ GB direttamente tramite ParcelFileDescriptor (/proc/self/fd) e pread() senza copiarle.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={config.enableVulkanFsr}
              onChange={(e) => update('enableVulkanFsr', e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 accent-emerald-700 text-emerald-700 focus:ring-emerald-600"
            />
            <span className="text-sm">
              <span className="font-semibold text-slate-900 block">Vulkan Compute FSR 1.0 (EASU + RCAS)</span>
              <span className="text-xs text-slate-500">
                Upscaling spaziale e sharpening anti-ringing open-source per Adreno, Mali, Xclipse e Turnip (sostituto di MetalFX).
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={config.enableAdpfThermalGuardian}
              onChange={(e) => update('enableAdpfThermalGuardian', e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 accent-emerald-700 text-emerald-700 focus:ring-emerald-600"
            />
            <span className="text-sm">
              <span className="font-semibold text-slate-900 block">ADPF Thermal Guardian &amp; Android Game Mode</span>
              <span className="text-xs text-slate-500">
                Usa AThermalManager e APerformanceHintManager per mantenere 60 FPS stabili senza throttling improvvisi.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={config.enableVirtualGamepad}
              onChange={(e) => update('enableVirtualGamepad', e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 accent-emerald-700 text-emerald-700 focus:ring-emerald-600"
            />
            <span className="text-sm">
              <span className="font-semibold text-slate-900 block">Controller Virtuale Soleanna + VibratorManager</span>
              <span className="text-xs text-slate-500">
                Overlay touch MotionEvent con temi Sonic/Shadow/Silver, rumble aptico e auto-hide con gamepad USB-C/BT.
              </span>
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}
