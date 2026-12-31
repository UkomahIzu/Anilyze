import { app, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

/**
 * GitHub repository in "owner/repo" format for live GitHub Releases update scanning.
 */
export const GITHUB_RELEASES_REPO = 'Animura7274/Anilyze_Animation-study-app';

export interface UpdateCheckResult {
  status: 'update-available' | 'up-to-date' | 'unconfigured' | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  downloadUrl?: string;
  assetName?: string;
  assetSize?: number;
  releaseNotes?: string;
  error?: string;
}

export interface UpdateProgress {
  phase: 'downloading' | 'launching' | 'error' | 'cancelled';
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  error?: string;
}

let activeDownloadController: AbortController | null = null;

function parseSemver(version: string): [number, number, number] {
  const clean = version.trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

function isNewerVersion(latest: string, current: string): boolean {
  const [lMaj, lMin, lPat] = parseSemver(latest);
  const [cMaj, cMin, cPat] = parseSemver(current);
  if (lMaj !== cMaj) return lMaj > cMaj;
  if (lMin !== cMin) return lMin > cMin;
  return lPat > cPat;
}

export function getAppVersion(): string {
  return app.getVersion();
}

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const currentVersion = getAppVersion();
  const repo = GITHUB_RELEASES_REPO.trim();

  if (!repo) {
    return {
      status: 'unconfigured',
      currentVersion,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases/latest`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `Anilyze/${currentVersion}`,
        },
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      return {
        status: 'error',
        currentVersion,
        error: `Update server responded with HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      tag_name?: string;
      html_url?: string;
      body?: string;
      assets?: Array<{
        name?: string;
        size?: number;
        browser_download_url?: string;
      }>;
    };
    const latestVersion = (data.tag_name || '').replace(/^v/i, '');
    if (!latestVersion) {
      return {
        status: 'up-to-date',
        currentVersion,
      };
    }

    if (isNewerVersion(latestVersion, currentVersion)) {
      const assets = Array.isArray(data.assets) ? data.assets : [];
      const exeAsset = assets.find(
        (a) =>
          typeof a.name === 'string' &&
          a.name.toLowerCase().endsWith('.exe') &&
          typeof a.browser_download_url === 'string' &&
          a.browser_download_url.startsWith(`https://github.com/${repo}/`)
      );

      return {
        status: 'update-available',
        currentVersion,
        latestVersion,
        releaseUrl:
          data.html_url || `https://github.com/${repo}/releases/latest`,
        downloadUrl: exeAsset?.browser_download_url,
        assetName: exeAsset?.name,
        assetSize: exeAsset?.size,
        releaseNotes: data.body ? data.body.slice(0, 600) : undefined,
      };
    }

    return {
      status: 'up-to-date',
      currentVersion,
      latestVersion,
    };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Update check timed out'
        : 'Could not reach update server (offline or blocked)';
    return {
      status: 'error',
      currentVersion,
      error: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function cancelUpdateDownload(): boolean {
  if (!activeDownloadController) return false;
  activeDownloadController.abort();
  activeDownloadController = null;
  return true;
}

export async function downloadAndInstallUpdate(
  downloadUrl: string,
  assetName: string,
  onProgress: (progress: UpdateProgress) => void
): Promise<{ ok: boolean; error?: string }> {
  const repo = GITHUB_RELEASES_REPO.trim();
  const safeName = path.basename(assetName || 'Anilyze-Setup.exe');

  if (
    !downloadUrl ||
    !downloadUrl.startsWith(`https://github.com/${repo}/`) ||
    !safeName.toLowerCase().endsWith('.exe')
  ) {
    return { ok: false, error: 'Invalid update download URL.' };
  }

  if (activeDownloadController) {
    activeDownloadController.abort();
  }
  const controller = new AbortController();
  activeDownloadController = controller;

  const updatesDir = path.join(app.getPath('temp'), 'anilyze-updates');
  const destPath = path.join(updatesDir, safeName);
  const partPath = `${destPath}.part`;

  try {
    await fs.promises.mkdir(updatesDir, { recursive: true });

    const res = await fetch(downloadUrl, {
      headers: {
        'User-Agent': `Anilyze/${getAppVersion()}`,
      },
      redirect: 'follow',
      signal: controller.signal,
    });

    if (!res.ok || !res.body) {
      throw new Error(`Download failed (HTTP ${res.status})`);
    }

    const totalBytes = Number(res.headers.get('content-length') || 0);
    let downloadedBytes = 0;
    let lastEmit = 0;

    onProgress({
      phase: 'downloading',
      percent: 0,
      downloadedBytes: 0,
      totalBytes,
    });

    const writer = fs.createWriteStream(partPath);
    const reader = res.body.getReader();

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          downloadedBytes += value.byteLength;
          if (!writer.write(Buffer.from(value))) {
            await new Promise<void>((resolve) => writer.once('drain', resolve));
          }
          const now = Date.now();
          if (now - lastEmit >= 120) {
            lastEmit = now;
            const percent =
              totalBytes > 0
                ? Math.min(99, Math.round((downloadedBytes / totalBytes) * 100))
                : 0;
            onProgress({
              phase: 'downloading',
              percent,
              downloadedBytes,
              totalBytes,
            });
          }
        }
      }
      await new Promise<void>((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
        writer.end();
      });
    } catch (streamErr) {
      writer.destroy();
      await fs.promises.unlink(partPath).catch(() => {});
      throw streamErr;
    }

    await fs.promises.rename(partPath, destPath);

    onProgress({
      phase: 'launching',
      percent: 100,
      downloadedBytes,
      totalBytes: totalBytes || downloadedBytes,
    });

    // Launch the Windows NSIS installer detached and quit Anilyze cleanly so files can update
    const child = spawn(destPath, [], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();

    setTimeout(() => {
      app.quit();
    }, 450);

    return { ok: true };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      onProgress({
        phase: 'cancelled',
        percent: 0,
        downloadedBytes: 0,
        totalBytes: 0,
      });
      return { ok: false, error: 'Download cancelled.' };
    }
    const msg =
      err instanceof Error ? err.message : 'Failed to download update.';
    onProgress({
      phase: 'error',
      percent: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      error: msg,
    });
    return { ok: false, error: msg };
  } finally {
    if (activeDownloadController === controller) {
      activeDownloadController = null;
    }
  }
}

export async function openExternalUrl(url: string): Promise<boolean> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    await shell.openExternal(parsed.toString());
    return true;
  } catch {
    return false;
  }
}
