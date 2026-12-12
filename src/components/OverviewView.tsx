import { useState } from 'react';
import { ArrowRight, Check, FileCode2, FolderGit2, ShieldCheck, Sliders } from 'lucide-react';
import type { PortBuildConfig } from '../utils/portGenerator';

export type WorkspaceTab = 'overview' | 'config' | 'xiso-dlc' | 'explorer' | 'secrets';

interface OverviewViewProps {
  config: PortBuildConfig;
  fileCount: number;
  totalLines: number;
  onNavigate: (tab: WorkspaceTab, filePath?: string) => void;
}

const APP_ICON_URL = '/src/assets/images/kronos_android_icon_1797106218507.jpg';

const ADAPTATION_ROWS = [
  {
    feature: 'Grafica & Shader',
    androidPort: 'Vulkan 1.1+ / 1.3 nativo (Plume + SPIR-V via dxc-linux) + decoder SW BC1-BC7 automatico per GPU Mali',
    iosLegacy: 'Metal 3 AIR / MetalLib esclusivo Apple Silicon',
  },
  {
    feature: '120Hz ProMotion & MetalFX',
    androidPort: 'Adaptive Refresh Rate 60/90/120/144Hz (ANativeWindow_setFrameRate + AChoreographer) + Vulkan Compute FSR 1.0 (EASU/RCAS) & Optical-Flow FG + ADPF',
    iosLegacy: 'CADisplayLink ProMotion + Apple MetalFX (non disponibili su Android)',
  },
  {
    feature: 'Installazione XISO & DLC',
    androidPort: 'Android SAF ParcelFileDescriptor (/proc/self/fd/N) + pread() streaming < 4 MB RAM + step separato per i 7 DLC',
    iosLegacy: 'UIDocumentPickerViewController + APFS copy-on-write',
  },
  {
    feature: 'Controller, Rumble & LED',
    androidPort: 'Overlay MotionEvent diretto + Gamepad USB-C/BT + Android 12+ VibratorManager + LED DualSense/DS4 (9 personaggi)',
    iosLegacy: 'CoreHaptics + GameController MFi framework',
  },
  {
    feature: 'TV Mode & Multiplayer 2P',
    androidPort: 'DisplayManager + Presentation (USB-C DP/HDMI/DeX) con AMOLED Blackout + server POSIX LAN/Hotspot (porta 8765)',
    iosLegacy: 'AirPlay / UIWindowScene esterno + Network.framework',
  },
  {
    feature: 'Cloud Build & Distribuzione',
    androidPort: 'GitHub Actions Ubuntu Linux gratuito (NDK r27c + Gradle) -> .apk diretto senza scadenza 7 giorni',
    iosLegacy: 'Runner macOS-15 + firma .ipa con Feather / LiveContainer',
  },
];

const REFRESH_MODE_LABELS: Record<PortBuildConfig['adaptiveRefreshMode'], string> = {
  'adaptive-120hz-fg': 'Adaptive 120Hz + Optical-Flow FG',
  '90hz-smooth': '90Hz Smooth AMOLED',
  '60hz-locked': '60Hz Locked + ADPF',
  'unlocked-max': 'Display Max Hz (120/144Hz)',
};

export function OverviewView({
  config,
  fileCount,
  totalLines,
  onNavigate,
}: OverviewViewProps) {
  const [iconFailed, setIconFailed] = useState(false);

  return (
    <div className="space-y-8">
      {/* Primary Hero Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex flex-col sm:flex-row items-start gap-5">
            {iconFailed ? (
              <div
                aria-hidden="true"
                className="w-20 h-20 rounded-2xl bg-slate-900 border border-slate-700 flex items-center justify-center text-emerald-400 font-bold text-xl shrink-0"
              >
                KA
              </div>
            ) : (
              <img
                src={APP_ICON_URL}
                alt={`Icona Android di ${config.appName}`}
                referrerPolicy="no-referrer"
                onError={() => setIconFailed(true)}
                className="w-20 h-20 rounded-2xl object-cover border border-slate-200 shrink-0"
              />
            )}

            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span>MarathonRecomp v1.0.0</span>
                <span aria-hidden="true">·</span>
                <span>Android API {config.minSdk}+ arm64-v8a</span>
                <span aria-hidden="true">·</span>
                <span>
                  {config.rendererBackend === 'vulkan-1.3-native'
                    ? 'Vulkan 1.3 Nativo'
                    : 'Vulkan 1.1 Compat'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{REFRESH_MODE_LABELS[config.adaptiveRefreshMode]}</span>
              </div>
              <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
                {config.appName} — Porting Nativo Android Vulkan
              </h1>
              <p className="text-sm lg:text-base text-slate-600 leading-relaxed">
                Riadattamento completo clean-room per smartphone, tablet e handheld Android: sostituisce iOS ProMotion e MetalFX con{' '}
                <span className="font-mono text-slate-800">Adaptive Refresh 60/90/120Hz</span>,{' '}
                <span className="font-mono text-slate-800">Vulkan FSR 1.0 (EASU + RCAS)</span> e{' '}
                <span className="font-mono text-slate-800">ADPF Game Mode</span>, compilando l&apos;APK su GitHub Actions Linux senza PC locale.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('config')}
              className="px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
            >
              Configura Build
            </button>
            <button
              type="button"
              onClick={() => onNavigate('explorer')}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-600"
            >
              Ispeziona File
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Single-row summary metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-8 pt-6 border-t border-slate-200">
          <div>
            <p className="text-xs text-slate-500">File Generati nel Repo</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{fileCount}</p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{totalLines.toLocaleString('it-IT')} righe Kotlin/C++/CMake</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Refresh &amp; Upscaling</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">60–144Hz</p>
            <p className="mt-0.5 text-xs text-slate-500">AChoreographer · FSR 1.0 · ADPF</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Importazione Base Game</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">XISO SAF</p>
            <p className="mt-0.5 text-xs text-slate-500">pread() zero-copy · &lt; 4 MB RAM</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Build Cloud GitHub</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">Ubuntu APK</p>
            <p className="mt-0.5 text-xs text-slate-500">NDK r27c · Zero Mac · 7 DLC</p>
          </div>
        </div>
      </section>

      {/* Quick Navigation Workflows */}
      <section aria-labelledby="workflows-heading" className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 id="workflows-heading" className="text-lg font-bold text-slate-900">
            Flusso di Lavoro del Porting Android
          </h2>
          <span className="text-xs text-slate-500">Pronto per push su GitHub pubblico</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('config')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-700">01. Configura Target</span>
              <Sliders className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 transition-colors" aria-hidden="true" />
            </div>
            <h3 className="mt-2 text-base font-bold text-slate-900">Vulkan, Refresh &amp; ADPF</h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Imposta Application ID, API minima Android, profilo 60/90/120Hz Adaptive Pacing, FSR 1.0 e firma APK.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('xiso-dlc')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-700">02. Verifica Launcher</span>
              <FolderGit2 className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 transition-colors" aria-hidden="true" />
            </div>
            <h3 className="mt-2 text-base font-bold text-slate-900">XISO SAF Diretto &amp; 7 DLC</h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Testa l&apos;header XISO con lettura diretta via SAF senza estrazione PC e configura i 7 DLC e il file Default.json delle mod.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('secrets')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-300 rounded-xl p-5 transition-colors cursor-pointer group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-700">03. Compila &amp; Installa</span>
              <ShieldCheck className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 transition-colors" aria-hidden="true" />
            </div>
            <h3 className="mt-2 text-base font-bold text-slate-900">Secrets &amp; APK Diretto</h3>
            <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
              Checklist passo-passo per repo pubblico, Secrets effimeri Google Drive e installazione diretta dell&apos;APK su Android.
            </p>
          </button>
        </div>
      </section>

      {/* Architecture Adaptation Table */}
      <section aria-labelledby="comparison-heading" className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 id="comparison-heading" className="text-lg font-bold text-slate-900">
              Mappa di Adattamento: KronosAndroid vs Architettura iOS Precedente
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Tutte le funzionalità iOS (incluso il sostituto di 120Hz ProMotion e MetalFX) riscritte con API native Android e Vulkan
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('explorer', 'android/android_vulkan_scaler.cpp')}
            className="text-sm font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" aria-hidden="true" />
            Vedi android_vulkan_scaler.cpp
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th scope="col" className="py-3 px-6 w-1/5">Sottosistema</th>
                <th scope="col" className="py-3 px-6 w-1/2 text-emerald-800">Implementazione KronosAndroid (v1.0.0)</th>
                <th scope="col" className="py-3 px-6 w-3/10">Equivalente Precedente iOS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {ADAPTATION_ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 px-6 font-medium text-slate-900">{row.feature}</td>
                  <td className="py-3.5 px-6 text-slate-800">
                    <span className="inline-flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />
                      <span>{row.androidPort}</span>
                    </span>
                  </td>
                  <td className="py-3.5 px-6 text-slate-500">{row.iosLegacy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
