import React, { useEffect, useRef } from 'react';
import { useProjectStore } from '@/store/projectStore';
import { useUIStore } from '@/store/uiStore';
import type { BoardStroke, BoardStrokePoint, ViewportTransform } from '@/types/models';
import { generateId } from '@/utils/format';

interface BoardDrawLayerProps {
  camera: ViewportTransform;
  spacePressed: boolean;
}

function drawStrokeOnContext(
  ctx: CanvasRenderingContext2D,
  stroke: BoardStroke,
  camera: ViewportTransform
): void {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.globalCompositeOperation = stroke.isEraser ? 'destination-out' : 'source-over';
  ctx.strokeStyle = stroke.isEraser ? '#000000' : stroke.color;
  ctx.fillStyle = stroke.isEraser ? '#000000' : stroke.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const toScreen = (p: BoardStrokePoint) => ({
    x: camera.x + p.x * camera.zoom,
    y: camera.y + p.y * camera.zoom,
    w: Math.max(0.75, stroke.size * camera.zoom * (0.45 + p.pressure * 1.1)),
  });

  if (pts.length === 1) {
    const p = toScreen(pts[0]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  for (let i = 1; i < pts.length; i++) {
    const prev = toScreen(pts[i - 1]);
    const curr = toScreen(pts[i]);
    const midX = (prev.x + curr.x) / 2;
    const midY = (prev.y + curr.y) / 2;

    ctx.lineWidth = (prev.w + curr.w) / 2;
    ctx.beginPath();
    if (i === 1) {
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(midX, midY);
    } else {
      const prev2 = toScreen(pts[i - 2]);
      const prevMidX = (prev2.x + prev.x) / 2;
      const prevMidY = (prev2.y + prev.y) / 2;
      ctx.moveTo(prevMidX, prevMidY);
      ctx.quadraticCurveTo(prev.x, prev.y, midX, midY);
    }
    ctx.stroke();
  }

  // Finish final segment
  const last = toScreen(pts[pts.length - 1]);
  const prev = toScreen(pts[pts.length - 2]);
  ctx.lineWidth = last.w;
  ctx.beginPath();
  ctx.moveTo((prev.x + last.x) / 2, (prev.y + last.y) / 2);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();
}

export const BoardDrawLayer: React.FC<BoardDrawLayerProps> = ({
  camera,
  spacePressed,
}) => {
  const boardStrokes = useProjectStore((s) => s.boardStrokes);
  const addBoardStroke = useProjectStore((s) => s.addBoardStroke);
  const eraseBoardStrokesAt = useProjectStore((s) => s.eraseBoardStrokesAt);
  const pushBoardUndoSnapshot = useProjectStore((s) => s.pushBoardUndoSnapshot);

  const boardTool = useUIStore((s) => s.boardTool);
  const boardEraserMode = useUIStore((s) => s.boardEraserMode);
  const boardBrushColor = useUIStore((s) => s.boardBrushColor);
  const boardBrushSize = useUIStore((s) => s.boardBrushSize);
  const canvasDpiMode = useUIStore((s) => s.sceneSettings.canvasDpiMode);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cacheCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<BoardStroke | null>(null);
  const isErasingRef = useRef(false);

  const getDpr = () =>
    canvasDpiMode === '1x'
      ? 1
      : canvasDpiMode === '2x'
      ? 2
      : window.devicePixelRatio || 1;

  // Optimization 1c: Composite cached committed strokes + single live active stroke
  const compositeDisplay = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = getDpr();
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;

    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, targetW, targetH);

    const cache = cacheCanvasRef.current;
    if (cache && cache.width === targetW && cache.height === targetH) {
      ctx.drawImage(cache, 0, 0);
    }

    if (activeStrokeRef.current) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawStrokeOnContext(ctx, activeStrokeRef.current, camera);
    }
  };

  // Rebuild the offscreen cache only when committed strokes, camera, or size change
  const rebuildCache = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = getDpr();
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;

    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);

    if (!cacheCanvasRef.current) {
      cacheCanvasRef.current = document.createElement('canvas');
    }
    const cache = cacheCanvasRef.current;
    if (cache.width !== targetW || cache.height !== targetH) {
      cache.width = targetW;
      cache.height = targetH;
    }

    const cacheCtx = cache.getContext('2d');
    if (!cacheCtx) return;
    cacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cacheCtx.clearRect(0, 0, width, height);

    for (const stroke of boardStrokes) {
      drawStrokeOnContext(cacheCtx, stroke, camera);
    }

    compositeDisplay();
  };

  useEffect(() => {
    rebuildCache();
  }, [boardStrokes, camera, canvasDpiMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => rebuildCache());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [boardStrokes, camera, canvasDpiMode]);

  const isInteractive = (boardTool === 'draw' || boardTool === 'erase') && !spacePressed;

  const clientToWorld = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - camera.x) / camera.zoom,
      y: (sy - camera.y) / camera.zoom,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isInteractive || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const world = clientToWorld(e.clientX, e.clientY);

    if (boardTool === 'erase' && boardEraserMode === 'stroke') {
      isErasingRef.current = true;
      pushBoardUndoSnapshot();
      const radiusWorld = Math.max(10, boardBrushSize * 2.5) / camera.zoom;
      eraseBoardStrokesAt(world.x, world.y, radiusWorld);
      return;
    }

    const isPenEraser = boardTool === 'erase' && boardEraserMode === 'pen';
    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    activeStrokeRef.current = {
      id: generateId(isPenEraser ? 'ers' : 'stk'),
      color: boardBrushColor,
      isEraser: isPenEraser,
      // Store stroke size normalized to world units so zooming in/out scales naturally
      size: (isPenEraser ? Math.max(6, boardBrushSize * 2) : boardBrushSize) / camera.zoom,
      points: [{ x: world.x, y: world.y, pressure }],
    };
    compositeDisplay();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isErasingRef.current) {
      e.stopPropagation();
      const world = clientToWorld(e.clientX, e.clientY);
      const radiusWorld = Math.max(10, boardBrushSize * 2.5) / camera.zoom;
      eraseBoardStrokesAt(world.x, world.y, radiusWorld);
      return;
    }

    const stroke = activeStrokeRef.current;
    if (!stroke) return;
    e.stopPropagation();

    const world = clientToWorld(e.clientX, e.clientY);
    const last = stroke.points[stroke.points.length - 1];
    const minDist = 1.5 / camera.zoom;
    if (last && Math.hypot(world.x - last.x, world.y - last.y) < minDist) {
      return;
    }

    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    stroke.points.push({ x: world.x, y: world.y, pressure });
    compositeDisplay();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isErasingRef.current) {
      isErasingRef.current = false;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      return;
    }

    const stroke = activeStrokeRef.current;
    if (!stroke) return;
    activeStrokeRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (stroke.points.length > 0) {
      addBoardStroke(stroke);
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
          ? boardTool === 'erase'
            ? 'pointer-events-auto cursor-cell'
            : 'pointer-events-auto cursor-crosshair'
          : 'pointer-events-none'
      }`}
    />
  );
};
