import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_BUILD_CONFIG,
  DEFAULT_MOD_PROFILES,
  MARATHON_DLC_CATALOG,
  XISO_MAGIC,
  convertGoogleDriveUrl,
  generateModProfileJson,
  generatePortRepository,
  inspectXisoCandidate,
  validateBuildConfig,
} from './portGenerator.ts';
import { buildZipBytes } from './zipBuilder.ts';

test('DEFAULT_BUILD_CONFIG is configured for KronosAndroid and passes validation', () => {
  assert.equal(DEFAULT_BUILD_CONFIG.appName, 'KronosAndroid');
  assert.equal(DEFAULT_BUILD_CONFIG.applicationId, 'com.hiperema.kronos06.android');
  assert.equal(DEFAULT_BUILD_CONFIG.minSdk, 29);
  assert.equal(DEFAULT_BUILD_CONFIG.rendererBackend, 'vulkan-1.3-native');
  assert.equal(DEFAULT_BUILD_CONFIG.adaptiveRefreshMode, 'adaptive-120hz-fg');
  assert.deepEqual(validateBuildConfig(DEFAULT_BUILD_CONFIG), []);
});

test('validateBuildConfig rejects invalid appName, applicationId, version, repo URL and ref', () => {
  const issues = validateBuildConfig({
    ...DEFAULT_BUILD_CONFIG,
    appName: '!',
    applicationId: 'bad_id',
    appVersion: 'v1',
    upstreamRepoUrl: 'http://example.com/repo.git',
    upstreamRef: '   ',
  });

  const fields = issues.map((issue) => issue.field);
  assert.deepEqual(fields, ['appName', 'applicationId', 'appVersion', 'upstreamRepoUrl', 'upstreamRef']);
});

test('generatePortRepository produces all 27 KronosAndroid files and matches on-disk repository byte-for-byte', () => {
  const files = generatePortRepository(DEFAULT_BUILD_CONFIG);
  assert.equal(files.length, 27);

  const paths = files.map((file) => file.path);
  assert.ok(paths.includes('.github/workflows/build-android-apk.yml'));
  assert.ok(paths.includes('scripts/apply_android_port.sh'));
  assert.ok(paths.includes('android/app/src/main/AndroidManifest.xml'));
  assert.ok(paths.includes('android/app/build.gradle.kts'));
  assert.ok(paths.includes('android/app/src/main/java/com/hiperema/kronos06/android/KronosActivity.kt'));
  assert.ok(paths.includes('android/android_vulkan_scaler.cpp'));
  assert.ok(paths.includes('android/os/android_platform.cpp'));
  assert.ok(paths.includes('android/nfd_android.cpp'));
  assert.ok(paths.includes('android/android_virtual_controller.cpp'));
  assert.ok(paths.includes('android/android_p2_server.cpp'));
  assert.ok(paths.includes('android/android_mod_manager.cpp'));
  assert.ok(paths.includes('android/include/android_bc_decode.h'));
  assert.ok(paths.includes('cmake/MarathonRecompAndroid.cmake'));
  assert.ok(paths.includes('cmake/AndroidPortTarget.cmake'));
  assert.ok(paths.includes('README.md'));
  assert.ok(paths.includes('LEGAL.md'));

  // Verify on-disk icon exists
  assert.ok(fs.existsSync(path.resolve('android/AppIcon.jpg')), 'android/AppIcon.jpg must exist on disk');

  // Verify every generated repository file matches the workspace root file byte-for-byte
  for (const file of files) {
    const diskPath = path.resolve(file.path);
    assert.ok(fs.existsSync(diskPath), `Missing on-disk repository file: ${file.path}`);
    const diskContent = fs.readFileSync(diskPath, 'utf8');
    assert.equal(diskContent, file.content, `On-disk drift detected for ${file.path}`);
  }
});

test('custom BuildConfig options propagate across Gradle, Manifest, Vulkan Scaler, CMake and GitHub Actions', () => {
  const customConfig = {
    ...DEFAULT_BUILD_CONFIG,
    appName: 'KronosHandheld',
    applicationId: 'org.sonicfans.kronos.handheld',
    appVersion: '1.2.3',
    minSdk: 31 as const,
    rendererBackend: 'vulkan-1.1-compat' as const,
    adaptiveRefreshMode: '90hz-smooth' as const,
    secretMode: 'individual-secrets' as const,
    signingMode: 'release-keystore' as const,
    enableAdpfThermalGuardian: false,
    enableVulkanFsr: false,
  };

  assert.deepEqual(validateBuildConfig(customConfig), []);
  const files = generatePortRepository(customConfig);
  const byPath = new Map(files.map((f) => [f.path, f.content]));

  const gradle = byPath.get('android/app/build.gradle.kts') ?? '';
  assert.match(gradle, /applicationId = "org\.sonicfans\.kronos\.handheld"/);
  assert.match(gradle, /minSdk = 31/);
  assert.match(gradle, /versionName = "1\.2\.3"/);
  assert.match(gradle, /ADAPTIVE_REFRESH_MODE", "\\"90hz-smooth\\""/);

  const activity = byPath.get('android/app/src/main/java/org/sonicfans/kronos/handheld/KronosActivity.kt') ?? '';
  assert.match(activity, /^package org\.sonicfans\.kronos\.handheld/m);

  const scaler = byPath.get('android/android_vulkan_scaler.cpp') ?? '';
  assert.match(scaler, /MARATHON_ANDROID_PACING_90HZ_SMOOTH/);

  const cmake = byPath.get('cmake/MarathonRecompAndroid.cmake') ?? '';
  assert.match(cmake, /MARATHON_ANDROID_PACING_DEFAULT=1/);
  assert.match(cmake, /MARATHON_ANDROID_ADPF_GUARDIAN=0/);
  assert.match(cmake, /MARATHON_ANDROID_VULKAN_FSR=0/);

  const workflow = byPath.get('.github/workflows/build-android-apk.yml') ?? '';
  assert.match(workflow, /runs-on:\s*ubuntu-latest/);
  assert.match(workflow, /DEFAULT_XEX_URL/);
  assert.match(workflow, /SHADER_ARC_URL/);
  assert.match(workflow, /SHADER_LT_ARC_URL/);
  assert.match(workflow, /ANDROID_KEYSTORE_BASE64/);
  assert.match(workflow, /KronosHandheld-v1\.2\.3-Android-arm64-v8a\.apk/);
  assert.match(workflow, /AV_CODEC_ID_XMAFRAMES/);
});

test('inspectXisoCandidate validates extensions, raw XISO magic sector and presets', () => {
  const rejected = inspectXisoCandidate({
    fileName: 'episode_sonic.dlc',
    sizeBytes: 18_400_000,
  });
  assert.equal(rejected.valid, false);
  assert.equal(rejected.detectedOffsetHex, 'N/A');

  const redumpPreset = inspectXisoCandidate({
    fileName: 'SonicTheHedgehog_Redump.iso',
    sizeBytes: 7_838_695_424,
    presetOffsetIndex: 4,
  });
  assert.equal(redumpPreset.valid, true);
  assert.equal(redumpPreset.detectedOffsetHex, '0x0FD90000');
  assert.equal(redumpPreset.requiresPcExtraction, false);
  assert.ok(redumpPreset.estimatedRamFootprintMb < 4);

  const headerSample = new Uint8Array(32 * 2048 + 32);
  headerSample.set(new TextEncoder().encode(XISO_MAGIC), 32 * 2048);
  const verified = inspectXisoCandidate({
    fileName: 'Sonic06_Compact.xiso',
    sizeBytes: 6_500_000_000,
    headerSample,
  });
  assert.equal(verified.valid, true);
  assert.equal(verified.magicMatched, true);
  assert.equal(verified.detectedOffsetHex, '0x00000000');
});

test('convertGoogleDriveUrl normalizes share, open, and usercontent links', () => {
  const fromShare = convertGoogleDriveUrl(
    'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing'
  );
  assert.equal(fromShare.valid, true);
  assert.equal(fromShare.fileId, '1AbCdEfGhIjKlMnOpQrStUvWxYz');
  assert.equal(
    fromShare.directUrl,
    'https://drive.usercontent.google.com/download?id=1AbCdEfGhIjKlMnOpQrStUvWxYz&export=download&confirm=t'
  );

  const fromOpen = convertGoogleDriveUrl('https://drive.google.com/open?id=9ZyXwVuTsRqPoNmLkJiHgFeDcBa');
  assert.equal(fromOpen.valid, true);
  assert.equal(fromOpen.fileId, '9ZyXwVuTsRqPoNmLkJiHgFeDcBa');

  const invalid = convertGoogleDriveUrl('https://example.com/not-a-drive-link');
  assert.equal(invalid.valid, false);
  assert.equal(invalid.directUrl, null);
});

test('MARATHON_DLC_CATALOG has 7 official Android DLC paths and generateModProfileJson outputs enabled mods', () => {
  assert.equal(MARATHON_DLC_CATALOG.length, 7);
  for (const pack of MARATHON_DLC_CATALOG) {
    assert.ok(pack.targetSubDir.startsWith('Android/data/com.hiperema.kronos06.android/files/MarathonRecomp/dlc/'));
  }

  const { profilesJson, defaultProfileJson } = generateModProfileJson(DEFAULT_MOD_PROFILES);
  const profiles = JSON.parse(profilesJson);
  const defaultProfile = JSON.parse(defaultProfileJson);

  assert.equal(profiles.ProfileIndex, 0);
  assert.equal(profiles.ProfilesList[0].Filename, 'Default.json');
  assert.deepEqual(defaultProfile.EnabledMods, ['LegacyOfSolaris_HD_UI', 'SkipIntroLogos']);
});

test('buildZipBytes generates a valid PKZIP archive containing all generated KronosAndroid files', () => {
  const files = generatePortRepository(DEFAULT_BUILD_CONFIG);
  const zipBytes = buildZipBytes(
    files.map((file) => ({
      path: file.path,
      content: file.content,
      executable: file.executable,
    }))
  );

  assert.ok(zipBytes.length > 50_000, 'ZIP archive should contain full template payload');
  // PK\x03\x04 local file header signature
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);
});
