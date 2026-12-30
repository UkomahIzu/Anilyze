import { app, shell } from 'electron';

/**
 * Set your GitHub repository in "owner/repo" format once published
 * (e.g. 'yourname/anilyze') to enable automatic GitHub Releases update scanning.
 */
export const GITHUB_RELEASES_REPO = 'Animura7274/Anilyze_Animation-study-app';

export interface UpdateCheckResult {
  status: 'update-available' | 'up-to-date' | 'unconfigured' | 'error';
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  releaseNotes?: string;
  error?: string;
}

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
    };
    const latestVersion = (data.tag_name || '').replace(/^v/i, '');
    if (!latestVersion) {
      return {
        status: 'up-to-date',
        currentVersion,
      };
    }

    if (isNewerVersion(latestVersion, currentVersion)) {
      return {
        status: 'update-available',
        currentVersion,
        latestVersion,
        releaseUrl:
          data.html_url || `https://github.com/${repo}/releases/latest`,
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
