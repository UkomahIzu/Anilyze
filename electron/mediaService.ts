import { app } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { VideoProbeResult } from '../src/types/models';

function resolveBinaryPath(rawPath: string | null | undefined): string | null {
  if (!rawPath) return null;
  const unpacked = rawPath.replace('app.asar', 'app.asar.unpacked');
  if (fs.existsSync(unpacked)) return unpacked;
  if (fs.existsSync(rawPath)) return rawPath;
  return null;
}

let cachedFfmpegPath: string | null | undefined;
let cachedFfprobePath: string | null | undefined;

function getFfmpegPath(): string | null {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ffmpegStatic: string | null = require('ffmpeg-static');
    cachedFfmpegPath = resolveBinaryPath(ffmpegStatic);
  } catch {
    cachedFfmpegPath = null;
  }
  return cachedFfmpegPath;
}

function getFfprobePath(): string | null {
  if (cachedFfprobePath !== undefined) return cachedFfprobePath;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ffprobeStatic: { path?: string } = require('ffprobe-static');
    cachedFfprobePath = resolveBinaryPath(ffprobeStatic?.path);
  } catch {
    cachedFfprobePath = null;
  }
  return cachedFfprobePath;
}

function runExecFile(
  bin: string,
  args: string[],
  timeoutMs = 20000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      { timeout: timeoutMs, windowsHide: true, maxBuffer: 10 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          reject(err);
        } else {
          resolve({ stdout, stderr });
        }
      }
    );
  });
}

function parseFrameRate(rateStr?: string): number {
  if (!rateStr || rateStr === '0/0') return 0;
  const parts = rateStr.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      const fps = num / den;
      if (fps > 0 && fps <= 240) {
        return Math.round(fps * 100) / 100;
      }
    }
  }
  const single = Number(rateStr);
  return Number.isFinite(single) && single > 0 && single <= 240
    ? Math.round(single * 100) / 100
    : 0;
}

export async function probeVideo(filePath: string): Promise<VideoProbeResult> {
  const ext = path.extname(filePath).replace('.', '').toLowerCase() || 'mp4';
  const fallback: VideoProbeResult = {
    durationSec: 0,
    detectedFps: 24,
    width: 1280,
    height: 720,
    format: ext,
    codec: 'unknown',
    probed: false,
  };

  if (!fs.existsSync(filePath)) {
    return fallback;
  }

  const ffprobe = getFfprobePath();
  if (!ffprobe) {
    return fallback;
  }

  try {
    const { stdout } = await runExecFile(ffprobe, [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      filePath,
    ]);

    const parsed = JSON.parse(stdout);
    const streams: Array<Record<string, unknown>> = Array.isArray(parsed.streams)
      ? parsed.streams
      : [];
    const videoStream = streams.find((s) => s.codec_type === 'video');
    const formatInfo = parsed.format || {};

    const durationRaw =
      Number(videoStream?.duration) || Number(formatInfo.duration) || 0;
    const avgFps = parseFrameRate(videoStream?.avg_frame_rate as string | undefined);
    const rFps = parseFrameRate(videoStream?.r_frame_rate as string | undefined);
    const detectedFps = avgFps || rFps || 24;

    const width = Number(videoStream?.width) || 1280;
    const height = Number(videoStream?.height) || 720;
    const codec = String(videoStream?.codec_name || 'unknown');

    return {
      durationSec: Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 0,
      detectedFps,
      width,
      height,
      format: ext,
      codec,
      probed: true,
    };
  } catch (err) {
    console.warn('[Anilyze] ffprobe failed, using safe fallback:', err);
    return fallback;
  }
}

export async function generateThumbnail(
  videoId: string,
  filePath: string
): Promise<string | null> {
  if (!fs.existsSync(filePath)) return null;
  const ffmpeg = getFfmpegPath();
  if (!ffmpeg) return null;

  const thumbDir = path.join(app.getPath('userData'), 'thumbnails');
  await fs.promises.mkdir(thumbDir, { recursive: true });
  const outPath = path.join(thumbDir, `${videoId}.jpg`);

  const tryExtract = async (seekSec: string): Promise<boolean> => {
    try {
      await runExecFile(
        ffmpeg,
        [
          '-y',
          '-ss',
          seekSec,
          '-i',
          filePath,
          '-frames:v',
          '1',
          '-vf',
          'scale=320:-2:flags=lanczos',
          '-q:v',
          '4',
          outPath,
        ],
        15000
      );
      return fs.existsSync(outPath) && fs.statSync(outPath).size > 0;
    } catch {
      return false;
    }
  };

  if (await tryExtract('0.5')) return outPath;
  if (await tryExtract('0')) return outPath;
  return null;
}

export async function ensurePlayableProxy(
  videoId: string,
  filePath: string
): Promise<string | null> {
  if (!fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).replace('.', '').toLowerCase();

  // MP4 and WebM are natively playable in Chromium <video>
  if (ext === 'mp4' || ext === 'webm') {
    return null;
  }

  const ffmpeg = getFfmpegPath();
  if (!ffmpeg) return null;

  const proxyDir = path.join(app.getPath('userData'), 'proxies');
  await fs.promises.mkdir(proxyDir, { recursive: true });
  const outPath = path.join(proxyDir, `${videoId}.mp4`);

  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
    return outPath;
  }

  try {
    await runExecFile(
      ffmpeg,
      [
        '-y',
        '-i',
        filePath,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'veryfast',
        '-crf',
        '20',
        '-movflags',
        '+faststart',
        '-vf',
        'scale=trunc(iw/2)*2:trunc(ih/2)*2',
        outPath,
      ],
      120000
    );
    return fs.existsSync(outPath) ? outPath : null;
  } catch (err) {
    console.warn('[Anilyze] ensurePlayableProxy failed:', err);
    return null;
  }
}

export async function buildReverseProxy(
  videoId: string,
  filePath: string
): Promise<string | null> {
  if (!fs.existsSync(filePath)) return null;
  const ffmpeg = getFfmpegPath();
  if (!ffmpeg) return null;

  const revDir = path.join(app.getPath('userData'), 'reverse-cache');
  await fs.promises.mkdir(revDir, { recursive: true });
  const outPath = path.join(revDir, `${videoId}-rev.mp4`);

  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
    return outPath;
  }

  try {
    await runExecFile(
      ffmpeg,
      [
        '-y',
        '-i',
        filePath,
        '-vf',
        'reverse,scale=trunc(iw/2)*2:trunc(ih/2)*2',
        '-an',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-g',
        '1',
        '-preset',
        'veryfast',
        '-crf',
        '20',
        '-movflags',
        '+faststart',
        outPath,
      ],
      180000
    );
    return fs.existsSync(outPath) ? outPath : null;
  } catch (err) {
    console.warn('[Anilyze] buildReverseProxy failed:', err);
    return null;
  }
}
