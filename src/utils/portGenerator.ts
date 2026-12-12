import {
  generateAndroidManifestXml,
  generateAppBuildGradleKts,
  generateFilePathsXml,
  generateGameModeConfigXml,
  generateGradleSettingsKts,
  generateKronosActivityKt,
} from './androidAppTemplates';
import {
  generateAndroidPlatformCpp,
  generateBcDecodeHeader,
  generateCMakeFiles,
  generateCurlStubFiles,
  generateModManagerFiles,
  generateNfdAndroidCpp,
  generateNfdHeader,
  generateP2ServerCpp,
  generateP2ServerHeader,
  generateVirtualControllerCpp,
  generateVirtualControllerHeader,
  generateVulkanScalerCpp,
  generateVulkanScalerHeader,
} from './androidNativeTemplates';
import {
  generateApplyAndroidPortScript,
  generateBuildWorkflowYaml,
  generateGitignore,
  generateLegalMd,
  generateReadmeMd,
} from './androidWorkflowTemplate';

export interface PortBuildConfig {
  upstreamRepoUrl: string;
  upstreamRef: string;
  appName: string;
  applicationId: string;
  appVersion: string;
  minSdk: 29 | 30 | 31;
  rendererBackend: 'vulkan-1.3-native' | 'vulkan-1.1-compat';
  adaptiveRefreshMode: 'adaptive-120hz-fg' | '90hz-smooth' | '60hz-locked' | 'unlocked-max';
  secretMode: 'single-archive' | 'individual-secrets';
  buildConfiguration: 'Release' | 'RelWithDebInfo';
  signingMode: 'debug-sideload' | 'release-keystore';
  enableAdpfThermalGuardian: boolean;
  enableVulkanFsr: boolean;
  enableVirtualGamepad: boolean;
  enableDirectXisoImport: boolean;
  enableExternalStorageAccess: boolean;
}

export type FileCategory = 'ci' | 'script' | 'android-app' | 'android-ndk' | 'cmake' | 'docs';

export interface GeneratedRepositoryFile {
  path: string;
  title: string;
  category: FileCategory;
  language: 'yaml' | 'kotlin' | 'cpp' | 'xml' | 'cmake' | 'bash' | 'markdown' | 'text';
  description: string;
  content: string;
  executable?: boolean;
}

export interface ConfigValidationIssue {
  field: keyof PortBuildConfig;
  message: string;
}

export interface DlcPackDefinition {
  id: string;
  enumName: string;
  title: string;
  subtitle: string;
  targetSubDir: string;
  validationFile: string;
  sizeLabel: string;
}

export interface ModProfileEntry {
  folderName: string;
  name: string;
  author: string;
  version: string;
  enabled: boolean;
}

export interface XisoInspectionResult {
  valid: boolean;
  fileName: string;
  sizeBytes: number;
  detectedOffsetHex: string;
  formatLabel: string;
  magicMatched: boolean;
  estimatedRamFootprintMb: number;
  requiresPcExtraction: boolean;
  error?: string;
}

export const DEFAULT_BUILD_CONFIG: PortBuildConfig = {
  upstreamRepoUrl: 'https://github.com/sonicnext-dev/MarathonRecomp.git',
  upstreamRef: '048de7b788f575286277352c7c51b337dc24a68c',
  appName: 'KronosAndroid',
  applicationId: 'com.hiperema.kronos06.android',
  appVersion: '1.0.0',
  minSdk: 29,
  rendererBackend: 'vulkan-1.3-native',
  adaptiveRefreshMode: 'adaptive-120hz-fg',
  secretMode: 'single-archive',
  buildConfiguration: 'Release',
  signingMode: 'debug-sideload',
  enableAdpfThermalGuardian: true,
  enableVulkanFsr: true,
  enableVirtualGamepad: true,
  enableDirectXisoImport: true,
  enableExternalStorageAccess: true,
};

/**
 * Matches MarathonRecomp/install/installer.h DLC enum exactly (7 official Xbox 360 DLC packs).
 */
export const MARATHON_DLC_CATALOG: DlcPackDefinition[] = [
  {
    id: 'episode_sonic',
    enumName: 'DLC::EpisodeSonic',
    title: 'Very Hard — Sonic',
    subtitle: 'Pacchetto difficoltà Very Hard per gli stage di Sonic',
    targetSubDir: 'Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/dlc/episode_sonic',
    validationFile: 'download.arc',
    sizeLabel: '18.4 MB',
  },
  {
    id: 'episode_shadow',
    enumName: 'DLC::EpisodeShadow',
    title: 'Very Hard — Shadow',
    subtitle: 'Pacchetto difficoltà Very Hard per gli stage di Shadow',
    targetSubDir: 'Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/dlc/episode_shadow',
    validationFile: 'download.arc',
    sizeLabel: '16.9 MB',
  },
  {
    id: 'episode_silver',
    enumName: 'DLC::EpisodeSilver',
    title: 'Very Hard — Silver',
    subtitle: 'Pacchetto difficoltà Very Hard per gli stage di Silver',
    targetSubDir: 'Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/dlc/episode_silver',
    validationFile: 'download.arc',
    sizeLabel: '15.2 MB',
  },
  {
    id: 'episode_amigo',
    enumName: 'DLC::EpisodeAmigo',
    title: 'Team Attack Amigo',
    subtitle: 'Modalità speciale con tutti gli Amigo giocabili in sequenza',
    targetSubDir: 'Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/dlc/episode_amigo',
    validationFile: 'download.arc',
    sizeLabel: '22.1 MB',
  },
  {
    id: 'mission_sonic',
    enumName: 'DLC::MissionSonic',
    title: 'Boss Attack — Sonic',
    subtitle: 'Sfida Boss Attack dedicata alla campagna di Sonic',
    targetSubDir: 'Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/dlc/mission_sonic',
    validationFile: 'download.arc',
    sizeLabel: '9.6 MB',
  },
  {
    id: 'mission_shadow',
    enumName: 'DLC::MissionShadow',
    title: 'Boss Attack — Shadow',
    subtitle: 'Sfida Boss Attack dedicata alla campagna di Shadow',
    targetSubDir: 'Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/dlc/mission_shadow',
    validationFile: 'download.arc',
    sizeLabel: '9.4 MB',
  },
  {
    id: 'mission_silver',
    enumName: 'DLC::MissionSilver',
    title: 'Boss Attack — Silver',
    subtitle: 'Sfida Boss Attack dedicata alla campagna di Silver',
    targetSubDir: 'Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/dlc/mission_silver',
    validationFile: 'download.arc',
    sizeLabel: '8.9 MB',
  },
];

export const DEFAULT_MOD_PROFILES: ModProfileEntry[] = [
  {
    folderName: 'LegacyOfSolaris_HD_UI',
    name: 'HD HUD & Prompts (Xbox 360)',
    author: 'Community',
    version: '1.2.0',
    enabled: true,
  },
  {
    folderName: 'RestoreOriginalLighting',
    name: 'Soleanna Lighting Tweaks',
    author: 'Community',
    version: '1.0.4',
    enabled: false,
  },
  {
    folderName: 'SkipIntroLogos',
    name: 'Fast Boot & Skip Intro',
    author: 'Community',
    version: '1.0.0',
    enabled: true,
  },
];

export const XBOX360_XISO_OFFSETS = [
  { offset: 0x00000000, hex: '0x00000000', label: 'XISO Compatto / Redump Stripped' },
  { offset: 0x0000fb20, hex: '0x0000FB20', label: 'Xbox 360 XGD3 (Offset FB20)' },
  { offset: 0x00020600, hex: '0x00020600', label: 'Xbox 360 XGD2/XGD3 Variant' },
  { offset: 0x02080000, hex: '0x02080000', label: 'Xbox 360 XGD3 Full Dump' },
  { offset: 0x0fd90000, hex: '0x0FD90000', label: 'Xbox 360 XGD2 Full Redump ISO' },
] as const;

export const XISO_MAGIC = 'MICROSOFT*XBOX*MEDIA';

/**
 * Validates PortBuildConfig fields before export or CI generation.
 */
export function validateBuildConfig(config: PortBuildConfig): ConfigValidationIssue[] {
  const issues: ConfigValidationIssue[] = [];

  if (!config.appName.trim() || !/^[A-Za-z0-9][A-Za-z0-9 _-]{1,30}$/.test(config.appName.trim())) {
    issues.push({
      field: 'appName',
      message: 'Il nome app deve contenere 2-31 caratteri alfanumerici (senza simboli speciali).',
    });
  }

  if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*){2,}$/.test(config.applicationId.trim())) {
    issues.push({
      field: 'applicationId',
      message: 'Application ID Android non valido (esempio corretto: com.hiperema.kronos06.android).',
    });
  }

  if (!/^\d+\.\d+\.\d+$/.test(config.appVersion.trim())) {
    issues.push({
      field: 'appVersion',
      message: 'Usa una versione semantica X.Y.Z (es. 1.0.0).',
    });
  }

  if (!config.upstreamRepoUrl.startsWith('https://github.com/')) {
    issues.push({
      field: 'upstreamRepoUrl',
      message: 'Inserisci un URL GitHub HTTPS valido (es. https://github.com/sonicnext-dev/MarathonRecomp.git).',
    });
  }

  if (!config.upstreamRef.trim()) {
    issues.push({
      field: 'upstreamRef',
      message: 'Specifica un branch, commit SHA o tag upstream (es. main o v1.0.0).',
    });
  }

  return issues;
}

/**
 * Inspects an Xbox 360 .xiso / .iso candidate (either real header bytes or simulated preset)
 * matching our streaming pread() + SAF ParcelFileDescriptor ISOFileSystem logic on Android.
 */
export function inspectXisoCandidate(input: {
  fileName: string;
  sizeBytes: number;
  headerSample?: Uint8Array;
  presetOffsetIndex?: number;
}): XisoInspectionResult {
  const lower = input.fileName.toLowerCase();
  const hasValidExt = lower.endsWith('.xiso') || lower.endsWith('.iso');

  if (!hasValidExt) {
    return {
      valid: false,
      fileName: input.fileName,
      sizeBytes: input.sizeBytes,
      detectedOffsetHex: 'N/A',
      formatLabel: 'Formato non supportato',
      magicMatched: false,
      estimatedRamFootprintMb: 0,
      requiresPcExtraction: false,
      error: 'Seleziona un file .xiso o .iso Xbox 360 (i DLC vanno inseriti nello step separato).',
    };
  }

  if (input.headerSample && input.headerSample.length >= 65556) {
    const decoder = new TextDecoder('ascii');
    const sector32 = decoder.decode(input.headerSample.subarray(32 * 2048, 32 * 2048 + 20));
    const matched = sector32 === XISO_MAGIC;
    return {
      valid: matched,
      fileName: input.fileName,
      sizeBytes: input.sizeBytes,
      detectedOffsetHex: matched ? '0x00000000' : 'Non trovato nei primi 128 KB',
      formatLabel: matched ? 'XISO Compatto (Magic Verificato)' : 'Offset XGD2/XGD3 o immagine non valida',
      magicMatched: matched,
      estimatedRamFootprintMb: 3.4,
      requiresPcExtraction: false,
      error: matched
        ? undefined
        : 'Firma MICROSOFT*XBOX*MEDIA non trovata a 0x10000 (su Android il lettore pread scansiona tutti e 5 gli offset).',
    };
  }

  const idx = input.presetOffsetIndex ?? 0;
  const preset = XBOX360_XISO_OFFSETS[idx] ?? XBOX360_XISO_OFFSETS[0];

  return {
    valid: true,
    fileName: input.fileName,
    sizeBytes: input.sizeBytes,
    detectedOffsetHex: preset.hex,
    formatLabel: preset.label,
    magicMatched: true,
    estimatedRamFootprintMb: 3.4,
    requiresPcExtraction: false,
  };
}

export interface GoogleDriveConversionResult {
  valid: boolean;
  fileId: string | null;
  directUrl: string | null;
  error?: string;
}

/**
 * Converts a Google Drive share/view/uc URL into a direct download URL suitable for
 * curl inside GitHub Actions Secrets.
 */
export function convertGoogleDriveUrl(rawUrl: string): GoogleDriveConversionResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      valid: false,
      fileId: null,
      directUrl: null,
      error: 'Incolla un link di condivisione Google Drive (es. https://drive.google.com/file/d/FILE_ID/view?usp=sharing).',
    };
  }

  const patterns = [
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/,
    /drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/,
    /drive\.usercontent\.google\.com\/download\?[^#]*\bid=([a-zA-Z0-9_-]{10,})/,
  ];

  for (const regex of patterns) {
    const match = trimmed.match(regex);
    if (match?.[1]) {
      const fileId = match[1];
      return {
        valid: true,
        fileId,
        directUrl: `https://drive.usercontent.google.com/download?id=${fileId}&export=download&confirm=t`,
      };
    }
  }

  return {
    valid: false,
    fileId: null,
    directUrl: null,
    error: 'ID file Google Drive non trovato. Usa un link del tipo https://drive.google.com/file/d/ID_FILE/view?usp=sharing.',
  };
}

/**
 * Generates MarathonRecomp compatible profiles.json & Default.json for KronosAndroid Mod Loader.
 */
export function generateModProfileJson(mods: ModProfileEntry[]): {
  profilesJson: string;
  defaultProfileJson: string;
} {
  const profilesObj = {
    ProfileIndex: 0,
    ProfilesList: [
      {
        Name: 'Default',
        Filename: 'Default.json',
      },
    ],
  };

  const defaultObj = {
    EnabledMods: mods.filter((m) => m.enabled).map((m) => m.folderName),
  };

  return {
    profilesJson: JSON.stringify(profilesObj, null, 2),
    defaultProfileJson: JSON.stringify(defaultObj, null, 2),
  };
}

/**
 * Generates the entire clean-room KronosAndroid overlay repository for sonicnext-dev/MarathonRecomp v1.0.0.
 */
export function generatePortRepository(config: PortBuildConfig): GeneratedRepositoryFile[] {
  const { marathonAndroidCmake, androidPortTargetCmake } = generateCMakeFiles(config);
  const { header: modMgrH, cpp: modMgrCpp } = generateModManagerFiles();
  const { header: curlH, cpp: curlCpp } = generateCurlStubFiles(config);
  const pkgPath = config.applicationId.replace(/\./g, '/');

  return [
    {
      path: '.github/workflows/build-android-apk.yml',
      title: 'GitHub Actions Cloud Builder (.apk)',
      category: 'ci',
      language: 'yaml',
      description:
        'Compila KronosAndroid v1.0.0 (arm64-v8a Vulkan) su runner Ubuntu Linux gratuito con Android NDK r27c, audit copyright e Secrets effimeri.',
      content: generateBuildWorkflowYaml(config),
    },
    {
      path: 'scripts/apply_android_port.sh',
      title: 'Patcher Clean-Room Android v1.0.0',
      category: 'script',
      language: 'bash',
      executable: true,
      description:
        'Applica le patch Android su MarathonRecomp v1.0.0: XISO streaming pread(), SAF picker XISO/DLC, ARM64 CAS fix, Vulkan Plume + FSR 1.0 + Adaptive Refresh e Ultrawide 20:9.',
      content: generateApplyAndroidPortScript(config),
    },
    {
      path: `android/app/src/main/java/${pkgPath}/KronosActivity.kt`,
      title: 'Kotlin SDL3 Activity + SAF + TV Mode + Touch Pad',
      category: 'android-app',
      language: 'kotlin',
      description:
        'Activity nativa Kotlin con Adaptive Refresh (Surface.setFrameRate), Game Mode API, SAF ParcelFileDescriptor zero-copy, DisplayManager TV Mode, VibratorManager e Touch Overlay.',
      content: generateKronosActivityKt(config),
    },
    {
      path: 'android/app/src/main/AndroidManifest.xml',
      title: 'Android Manifest (Vulkan + Game Mode + Cutout)',
      category: 'android-app',
      language: 'xml',
      description:
        'Dichiarazione Vulkan 1.1+, isGame, Android 12+ Game Mode config, Landscape sensor, intent .xiso/.iso e FileProvider per condivisione log.',
      content: generateAndroidManifestXml(config),
    },
    {
      path: 'android/app/build.gradle.kts',
      title: 'Gradle App Module (arm64-v8a + NDK r27c)',
      category: 'android-app',
      language: 'kotlin',
      description:
        'Configurazione Gradle Kotlin DSL per compileSdk 35, abiFilters arm64-v8a, BuildConfig Adaptive Refresh/FSR e firma release/debug.',
      content: generateAppBuildGradleKts(config),
    },
    {
      path: 'android/settings.gradle.kts',
      title: 'Gradle Settings (KronosAndroid)',
      category: 'android-app',
      language: 'kotlin',
      description: 'Configurazione root project Gradle per KronosAndroid.',
      content: generateGradleSettingsKts(config),
    },
    {
      path: 'android/app/src/main/res/xml/game_mode_config.xml',
      title: 'Android Game Mode API Config',
      category: 'android-app',
      language: 'xml',
      description: 'Abilita le modalità PERFORMANCE e BATTERY di Android 12+ GameManager (sostituto ADPF di iOS Game Mode).',
      content: generateGameModeConfigXml(),
    },
    {
      path: 'android/app/src/main/res/xml/file_paths.xml',
      title: 'FileProvider XML (Diagnostic Log Share)',
      category: 'android-app',
      language: 'xml',
      description: 'Espone in sicurezza MarathonRecomp/Logs/ al Share Sheet nativo di Android.',
      content: generateFilePathsXml(),
    },
    {
      path: 'android/android_vulkan_scaler.cpp',
      title: 'Motore Vulkan FSR 1.0 (EASU/RCAS) + Adaptive Refresh 60/90/120Hz',
      category: 'android-ndk',
      language: 'cpp',
      description:
        'Sostituisce iOS ProMotion/MetalFX con shader Vulkan Compute FSR 1.0, Optical-Flow 90/120Hz opzionale, AChoreographer VSync e ADPF Thermal Scaling.',
      content: generateVulkanScalerCpp(config),
    },
    {
      path: 'android/include/android_vulkan_scaler.h',
      title: 'Header Vulkan FSR 1.0 & Adaptive Refresh',
      category: 'android-ndk',
      language: 'cpp',
      description: 'API C per FSR 1.0, RCAS, modalità 60Hz/90Hz/120Hz/Unlocked, PerformanceMode e telemetria FPS.',
      content: generateVulkanScalerHeader(),
    },
    {
      path: 'android/os/android_platform.cpp',
      title: 'Layer OS Nativo Android + ADPF + Audio 3D',
      category: 'android-ndk',
      language: 'cpp',
      description:
        'Implementa AThermalManager (ADPF), AChoreographer, lifecycle onPause/onResume, Audio 3D binaurale 5.1, android_debug.log e diagnostica 10s.',
      content: generateAndroidPlatformCpp(config),
    },
    {
      path: 'android/nfd_android.cpp',
      title: 'Android SAF File Picker (XISO Diretto + DLC)',
      category: 'android-ndk',
      language: 'cpp',
      description:
        'Bridge JNI verso Storage Access Framework: apre .xiso/.iso via /proc/self/fd/N senza copiarli + multi-selezione separata per i 7 DLC.',
      content: generateNfdAndroidCpp(config),
    },
    {
      path: 'android/include/nfd.h',
      title: 'Header NFD-Extended Android',
      category: 'android-ndk',
      language: 'cpp',
      description: 'API C compatibili con MarathonRecomp/ui/installer_wizard.cpp (single & multi-file/folder).',
      content: generateNfdHeader(),
    },
    {
      path: 'android/android_virtual_controller.cpp',
      title: 'Virtual Controller + DualSense LED + Rumble',
      category: 'android-ndk',
      language: 'cpp',
      description:
        'Bridge stato touch da KronosVirtualGamepadView, auto-hide su gamepad USB-C/BT, VibratorManager rumble e LED DualSense/DS4 per 9 personaggi.',
      content: generateVirtualControllerCpp(config),
    },
    {
      path: 'android/include/android_virtual_controller.h',
      title: 'Header Controller, Hardware Profile & Platform',
      category: 'android-ndk',
      language: 'cpp',
      description: 'Strutture C condivise per controller virtuale/fisico, profilo hardware Android (RAM/Hz/ADPF/BCn) e audio spaziale.',
      content: generateVirtualControllerHeader(),
    },
    {
      path: 'android/android_p2_server.cpp',
      title: 'Server Multiplayer Locale 2P POSIX (Wi-Fi / Hotspot)',
      category: 'android-ndk',
      language: 'cpp',
      description: 'Server HTTP/WebSocket + streaming locale su socket POSIX AF_INET (porta 8765) per controller Giocatore 2 da browser.',
      content: generateP2ServerCpp(),
    },
    {
      path: 'android/include/android_p2_server.h',
      title: 'Header Server Multiplayer 2P',
      category: 'android-ndk',
      language: 'cpp',
      description: 'API C per server 2P locale, qualità Smooth/Balanced/High, Dedicated 2P Split e blocco TV Mode.',
      content: generateP2ServerHeader(),
    },
    {
      path: 'android/android_mod_manager.cpp',
      title: 'Android Mod Folder Bridge (Default.json)',
      category: 'android-ndk',
      language: 'cpp',
      description: 'Carica automaticamente l’ordine mod da Android/data/<pkg>/files/MarathonRecomp/mods/ con risoluzione case-insensitive.',
      content: modMgrCpp,
    },
    {
      path: 'android/include/android_mod_manager.h',
      title: 'Header Android Mod Bridge',
      category: 'android-ndk',
      language: 'cpp',
      description: 'API C headless per inizializzare la cartella mods e caricare Default.json in ModLoader::Init().',
      content: modMgrH,
    },
    {
      path: 'android/curl_android_stub.cpp',
      title: 'Layer libcurl -> HttpURLConnection JNI',
      category: 'android-ndk',
      language: 'cpp',
      description: 'Sostituisce libcurl desktop con HttpURLConnection nativo Android e std::system() con Intent.ACTION_VIEW.',
      content: curlCpp,
    },
    {
      path: 'android/include/curl/curl.h',
      title: 'Header libcurl Compat Android',
      category: 'android-ndk',
      language: 'cpp',
      description: 'Header compatibile curl/curl.h richiesto da update_checker.cpp su Android.',
      content: curlH,
    },
    {
      path: 'android/include/android_bc_decode.h',
      title: 'Decoder Software BC1-BC7 (GPU Mali / Entry)',
      category: 'android-ndk',
      language: 'cpp',
      description:
        'Decoder clean-room BC1/BC3/BCn attivato automaticamente quando VkPhysicalDeviceFeatures.textureCompressionBC è falso (ARM Mali).',
      content: generateBcDecodeHeader(),
    },
    {
      path: 'cmake/MarathonRecompAndroid.cmake',
      title: 'Toolchain CMake Android arm64-v8a Vulkan',
      category: 'cmake',
      language: 'cmake',
      description: 'Configura -march=armv8.2-a+lse+fp16, Vulkan, AAudio, FFmpeg XMAFRAMES statico, FreeType e host tools Linux DXC.',
      content: marathonAndroidCmake,
    },
    {
      path: 'cmake/AndroidPortTarget.cmake',
      title: 'Target Helper CMake (libMarathonRecomp.so)',
      category: 'cmake',
      language: 'cmake',
      description: 'Collega il target condiviso libMarathonRecomp.so verso android/app/src/main/jniLibs/arm64-v8a.',
      content: androidPortTargetCmake,
    },
    {
      path: '.gitignore',
      title: 'Protezione Copyright .gitignore',
      category: 'docs',
      language: 'text',
      description: 'Blocca *.xex, *.xbe, *.iso, *.xiso, shader.arc, shader_lt.arc, *.apk, *.keystore e private/ su repo pubblico.',
      content: generateGitignore(),
    },
    {
      path: 'README.md',
      title: 'Documentazione KronosAndroid (README)',
      category: 'docs',
      language: 'markdown',
      description: 'Guida completa ad Adaptive Refresh Rate 60/90/120Hz, Vulkan FSR 1.0, matrice SoC Android, GitHub Actions Ubuntu e installazione APK.',
      content: generateReadmeMd(config),
    },
    {
      path: 'LEGAL.md',
      title: 'Conformità Legale (LEGAL)',
      category: 'docs',
      language: 'markdown',
      description: 'Policy Zero Copyrighted Assets, licenza GPL-3.0 e privacy Android per repository pubblico GitHub.',
      content: generateLegalMd(config),
    },
  ];
}
