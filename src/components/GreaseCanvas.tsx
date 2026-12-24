import React, { useEffect, useRef } from 'react';
import { useUIStore } from '@/store/uiStore';
import type { GreaseStroke, StrokePoint, StudyClipData } from '@/types/models';
import { clientToNormalized } from '@/utils/coords';
import { generateId } from '@/utils/format';

interface GreaseCanvasProps {
  stageRef: React.RefObject<HTMLDivElement | null>;
  currentFrame: number;
  strokes: GreaseStroke[];
  onionSkin: StudyClipData['onionSkin'];
  active: boolean; // true when studyTool is 'brush' or 'eraser'
  isEraser: boolean;
  color: string;
  brushSize: number;
  usePressure: boolean;
  persistent: boolean;
  flipH: boolean;
  flipV: boolean;
  spacePanning: boolean;
  onAddStroke: (stroke: GreaseStroke) => void;
}

function renderStroke(
  ctx: CanvasRenderingContext2D,
  stroke: GreaseStroke,
  w: number,
  h: number,
  overrideColor?: string
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  // Base stroke size stored relative to 1000px reference width
  const basePx = (stroke.size / 1000) * Math.max(w, h);

  ctx.save();
  if (stroke.isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#000000';
  } else {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = overrideColor ?? stroke.color;
    ctx.fillStyle = overrideColor ?? stroke.color;
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const toPx = (p: StrokePoint) => ({
    x: p.x * w,
    y: p.y * h,
    width: Math.max(1, basePx * (0.35 + p.pressure * 1.3)),
  });

  if (pts.length === 1) {
    const p = toPx(pts[0]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 1; i < pts.length; i++) {
    const prev = toPx(pts[i - 1]);
    const curr = toPx(pts[i]);
    const midX = (prev.x + curr.x) / 2;
    const midY = (prev.y + curr.y) / 2;

    ctx.lineWidth = (prev.width + curr.width) / 2;
    ctx.beginPath();
    if (i === 1) {
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(midX, midY);
    } else {
      const prev2 = toPx(pts[i - 2]);
      ctx.moveTo((prev2.x + prev.x) / 2, (prev2.y + prev.y) / 2);
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    }
    ctx.stroke();
  }

  const last = toPx(pts[pts.length - 1]);
  const prev = toPx(pts[pts.length - 2]);
  ctx.lineWidth = last.width;
  ctx.beginPath();
  ctx.moveTo((prev.x + last.x) / 2, (prev.y + last.y) / 2);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export const GreaseCanvas: React.FC<GreaseCanvasProps> = ({
  stageRef,
  currentFrame,
  strokes,
  onionSkin,
  active,
  isEraser,
  color,
  brushSize,
  usePressure,
  persistent,
  flipH,
  flipV,
  spacePanning,
  onAddStroke,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const bakedCacheRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<GreaseStroke | null>(null);
  const canvasDpiMode = useUIStore((s) => s.sceneSettings.canvasDpiMode);

  const getCanvasEl = (
    ref: React.MutableRefObject<HTMLCanvasElement | null>,
    w: number,
    h: number
  ) => {
    if (!ref.current) {
      ref.current = document.createElement('canvas');
    }
    const c = ref.current;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    return c;
  };

  const getTargetDims = (canvas: HTMLCanvasElement) => {
    const dpr =
      canvasDpiMode === '1x'
        ? 1
        : canvasDpiMode === '2x'
        ? 2
        : Math.min(2, window.devicePixelRatio || 1);
    const displayW = Math.max(1, canvas.clientWidth);
    const displayH = Math.max(1, canvas.clientHeight);
    return {
      targetW: Math.round(displayW * dpr),
      targetH: Math.round(displayH * dpr),
    };
  };

  // Optimization 1c: Fast composite of baked committed frame + single active stroke
  const compositeLive = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { targetW, targetH } = getTargetDims(canvas);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const active = activeStrokeRef.current;
    // If actively erasing while onion-skin is enabled, do a full layered redraw so eraser never cuts onion-skin ghosts
    if (active && active.isEraser && onionSkin.enabled) {
      redrawFull();
      return;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, targetW, targetH);

    const baked = bakedCacheRef.current;
    if (baked && baked.width === targetW && baked.height === targetH) {
      ctx.drawImage(baked, 0, 0);
    }

    if (active) {
      renderStroke(ctx, active, targetW, targetH);
    }
  };

  const redrawFull = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { targetW, targetH } = getTargetDims(canvas);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const off = getCanvasEl(offscreenRef, targetW, targetH);
    const offCtx = off.getContext('2d');
    if (!offCtx) return;

    const renderAllTo = (
      targetCtx: CanvasRenderingContext2D,
      includeActive: boolean
    ) => {
      targetCtx.setTransform(1, 0, 0, 1, 0, 0);
      targetCtx.clearRect(0, 0, targetW, targetH);

      const compositeLayer = (
        layerStrokes: GreaseStroke[],
        tint?: string,
        alpha = 1
      ) => {
        if (layerStrokes.length === 0) return;
        offCtx.setTransform(1, 0, 0, 1, 0, 0);
        offCtx.clearRect(0, 0, targetW, targetH);
        for (const s of layerStrokes) {
          renderStroke(offCtx, s, targetW, targetH, tint);
        }
        targetCtx.save();
        targetCtx.globalAlpha = alpha;
        targetCtx.drawImage(off, 0, 0);
        targetCtx.restore();
      };

      // 1. Onion Skinning (previous frames = red tint, next frames = cyan tint)
      if (onionSkin.enabled && onionSkin.opacity > 0) {
        for (let d = onionSkin.prevFrames; d >= 1; d--) {
          const f = currentFrame - d;
          if (f < 0) continue;
          const frameStrokes = strokes.filter((s) => s.frame === f);
          const fade =
            onionSkin.opacity * (1 - (d - 1) / (onionSkin.prevFrames + 0.6));
          compositeLayer(frameStrokes, '#ef4444', Math.max(0.08, fade));
        }

        for (let d = onionSkin.nextFrames; d >= 1; d--) {
          const f = currentFrame + d;
          const frameStrokes = strokes.filter((s) => s.frame === f);
          const fade =
            onionSkin.opacity * (1 - (d - 1) / (onionSkin.nextFrames + 0.6));
          compositeLayer(frameStrokes, '#38bdf8', Math.max(0.08, fade));
        }
      }

      // 2. Persistent layer (frame === null)
      const persistentStrokes = strokes.filter((s) => s.frame === null);
      if (
        includeActive &&
        activeStrokeRef.current &&
        activeStrokeRef.current.frame === null
      ) {
        persistentStrokes.push(activeStrokeRef.current);
      }
      compositeLayer(persistentStrokes, undefined, 1);

      // 3. Current frame-locked layer (frame === currentFrame)
      const currentStrokes = strokes.filter((s) => s.frame === currentFrame);
      if (
        includeActive &&
        activeStrokeRef.current &&
        activeStrokeRef.current.frame === currentFrame
      ) {
        currentStrokes.push(activeStrokeRef.current);
      }
      compositeLayer(currentStrokes, undefined, 1);
    };

    if (!activeStrokeRef.current) {
      // Rebuild baked cache of committed strokes + onion skin
      const baked = getCanvasEl(bakedCacheRef, targetW, targetH);
      const bakedCtx = baked.getContext('2d');
      if (bakedCtx) {
        renderAllTo(bakedCtx, false);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(baked, 0, 0);
      }
    } else {
      renderAllTo(ctx, true);
    }
  };

  useEffect(() => {
    redrawFull();
  }, [strokes, currentFrame, onionSkin, canvasDpiMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => redrawFull());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [strokes, currentFrame, onionSkin, canvasDpiMode]);

  const isInteractive = active && !spacePanning;

  const getNormalizedPoint = (e: React.PointerEvent): StrokePoint => {
    const stage = stageRef.current || canvasRef.current;
    const rect = stage!.getBoundingClientRect();
    const norm = clientToNormalized(e.clientX, e.clientY, rect, flipH, flipV);
    const pressure =
      usePressure && e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return { x: norm.x, y: norm.y, pressure };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isInteractive || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const pt = getNormalizedPoint(e);
    activeStrokeRef.current = {
      id: generateId(isEraser ? 'gers' : 'gstk'),
      frame: persistent ? null : currentFrame,
      color,
      size: isEraser ? Math.max(8, brushSize * 2.2) : brushSize,
      isEraser,
      points: [pt],
    };
    compositeLive();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeStrokeRef.current;
    if (!stroke) return;
    e.stopPropagation();

    const pt = getNormalizedPoint(e);
    const last = stroke.points[stroke.points.length - 1];
    if (last && Math.hypot(pt.x - last.x, pt.y - last.y) < 0.0012) {
      return;
    }
    stroke.points.push(pt);
    compositeLive();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const stroke = activeStrokeRef.current;
    if (!stroke) return;
    activeStrokeRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (stroke.points.length > 0) {
      onAddStroke(stroke);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ touchAction: 'none' }}
      className={`absolute inset-0 w-full h-full z-20 ${
        isInteractive
          ? isEraser
            ? 'pointer-events-auto cursor-cell'
            : 'pointer-events-auto cursor-crosshair'
          : 'pointer-events-none'
      }`}
    />
  );
};
