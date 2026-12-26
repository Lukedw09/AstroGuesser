import { useEffect, useRef } from "react";
import type { LonLat, TileLayerSpec } from "../bodies/types";
import { wrapLon } from "../engine/geo";
import {
  lonLatToWorld,
  tileUrl,
  worldSize,
  worldToLonLat,
} from "../engine/tiles";

export type MapMarker = {
  id: string;
  lon: number;
  lat: number;
  kind: "guess" | "target" | "round-guess" | "round-target" | "player-guess";
  label?: string;
  color?: string;
};

export type CropBounds = {
  west: number;
  east: number;
  south: number;
  north: number;
};

type Props = {
  layer: TileLayerSpec;
  mode: "crop" | "full";
  camera: LonLat;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  crop?: CropBounds;
  markers?: MapMarker[];
  paths?: LonLat[][];
  pathColors?: string[];
  interactivePan?: boolean;
  interactiveGuess?: boolean;
  onCameraChange?: (camera: LonLat, zoom: number) => void;
  onGuess?: (point: LonLat) => void;
  className?: string;
  ariaLabel: string;
  testId?: string;
};

type TileCache = Map<string, HTMLImageElement | "error" | "loading">;

function unwrapLon(lon: number, ref: number): number {
  let d = lon - ref;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return ref + d;
}

function cropUnwrapped(crop: CropBounds, ref: number) {
  const west = unwrapLon(crop.west, ref);
  let east = unwrapLon(crop.east, ref);
  if (east < west) east += 360;
  return { west, east, south: crop.south, north: crop.north };
}

export function LunarMap({
  layer,
  mode,
  camera,
  zoom,
  minZoom,
  maxZoom,
  crop,
  markers = [],
  paths = [],
  pathColors = [],
  interactivePan = true,
  interactiveGuess = false,
  onCameraChange,
  onGuess,
  className,
  ariaLabel,
  testId,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cacheRef = useRef<TileCache>(new Map());
  const stateRef = useRef({
    camera,
    zoom,
    dragging: false,
    moved: false,
    lastX: 0,
    lastY: 0,
    pointers: new Map<number, { x: number; y: number }>(),
    pinchDist: 0,
  });
  const propsRef = useRef({
    layer,
    mode,
    minZoom,
    maxZoom,
    crop,
    markers,
    paths,
    pathColors,
    interactivePan,
    interactiveGuess,
    onCameraChange,
    onGuess,
  });

  propsRef.current = {
    layer,
    mode,
    minZoom,
    maxZoom,
    crop,
    markers,
    paths,
    pathColors,
    interactivePan,
    interactiveGuess,
    onCameraChange,
    onGuess,
  };
  stateRef.current.camera = camera;
  stateRef.current.zoom = zoom;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let alive = true;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const loadTile = (z: number, row: number, col: number) => {
      const key = `${layer.id}:${z}/${row}/${col}`;
      const cached = cacheRef.current.get(key);
      if (cached) return cached;
      cacheRef.current.set(key, "loading");
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => {
        cacheRef.current.set(key, img);
      };
      img.onerror = () => {
        cacheRef.current.set(key, "error");
      };
      img.src = tileUrl(layer, z, row, col);
      return "loading" as const;
    };

    const fillZoom = (): number => {
      if (mode !== "crop" || !crop) return minZoom;
      const parent = canvas.parentElement;
      const viewW = parent?.clientWidth ?? canvas.clientWidth;
      const viewH = parent?.clientHeight ?? canvas.clientHeight;
      const unwrapped = cropUnwrapped(crop, camera.lon);
      const lonSpan = Math.max(0.5, unwrapped.east - unwrapped.west);
      const latSpan = Math.max(0.5, unwrapped.north - unwrapped.south);
      for (let z = minZoom; z <= maxZoom; z++) {
        const { width, height } = worldSize(layer, z);
        const cropW = (lonSpan / (layer.east - layer.west)) * width;
        const cropH = (latSpan / (layer.north - layer.south)) * height;
        if (cropW >= viewW && cropH >= viewH) return z;
      }
      return maxZoom;
    };

    const clampCamera = (next: LonLat, nextZoom: number): { camera: LonLat; zoom: number } => {
      const z = Math.max(fillZoom(), Math.min(maxZoom, Math.round(nextZoom)));
      if (mode === "full" || !crop) {
        return {
          zoom: z,
          camera: { lon: wrapLon(next.lon), lat: Math.max(-90, Math.min(90, next.lat)) },
        };
      }
      const parent = canvas.parentElement;
      const viewW = parent?.clientWidth ?? canvas.clientWidth;
      const viewH = parent?.clientHeight ?? canvas.clientHeight;
      const { width, height } = worldSize(layer, z);
      const unwrapped = cropUnwrapped(crop, next.lon);
      const westPx = lonLatToWorld(unwrapped.west, 0, layer, z).x;
      const eastPx = lonLatToWorld(unwrapped.east, 0, layer, z).x;
      const northPx = lonLatToWorld(0, unwrapped.north, layer, z).y;
      const southPx = lonLatToWorld(0, unwrapped.south, layer, z).y;
      const cropW = Math.max(1, eastPx - westPx);
      const cropH = Math.max(1, southPx - northPx);
      const halfViewLon = (viewW / 2 / width) * (layer.east - layer.west);
      const halfViewLat = (viewH / 2 / height) * (layer.north - layer.south);

      let lon = unwrapLon(next.lon, (unwrapped.west + unwrapped.east) / 2);
      let lat = next.lat;
      if (cropW <= viewW) {
        lon = (unwrapped.west + unwrapped.east) / 2;
      } else {
        lon = Math.max(unwrapped.west + halfViewLon, Math.min(unwrapped.east - halfViewLon, lon));
      }
      if (cropH <= viewH) {
        lat = (unwrapped.south + unwrapped.north) / 2;
      } else {
        lat = Math.max(unwrapped.south + halfViewLat, Math.min(unwrapped.north - halfViewLat, lat));
      }
      return { zoom: z, camera: { lon: wrapLon(lon), lat } };
    };

    const screenToLonLat = (sx: number, sy: number): LonLat | null => {
      const parent = canvas.parentElement;
      const viewW = parent?.clientWidth ?? 1;
      const viewH = parent?.clientHeight ?? 1;
      const z = stateRef.current.zoom;
      const cam = stateRef.current.camera;
      if (mode === "full") {
        const { width, height } = worldSize(layer, z);
        const scale = Math.min(viewW / width, viewH / height);
        const drawW = width * scale;
        const drawH = height * scale;
        const ox = (viewW - drawW) / 2;
        const oy = (viewH - drawH) / 2;
        if (sx < ox || sy < oy || sx > ox + drawW || sy > oy + drawH) return null;
        const x = (sx - ox) / scale;
        const y = (sy - oy) / scale;
        return worldToLonLat(x, y, layer, z);
      }
      const center = lonLatToWorld(cam.lon, cam.lat, layer, z);
      const x = center.x + (sx - viewW / 2);
      const y = center.y + (sy - viewH / 2);
      const geo = worldToLonLat(x, y, layer, z);
      return { lon: wrapLon(geo.lon), lat: geo.lat };
    };

    const drawMarker = (
      sx: number,
      sy: number,
      kind: MapMarker["kind"],
      label?: string,
      color?: string,
    ) => {
      ctx.save();
      if (kind === "guess" || kind === "round-guess" || kind === "player-guess") {
        ctx.fillStyle = color ?? "#f8f090";
        ctx.strokeStyle = "#05070b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, kind === "round-guess" ? 5 : 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = "#78c8f8";
        ctx.fillStyle = "#78c8f8";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sx - 11, sy);
        ctx.lineTo(sx + 11, sy);
        ctx.moveTo(sx, sy - 11);
        ctx.lineTo(sx, sy + 11);
        ctx.stroke();
      }
      if (label) {
        ctx.font = "11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
        ctx.fillStyle = "#fcfcfc";
        ctx.strokeStyle = "rgba(5,7,11,0.85)";
        ctx.lineWidth = 3;
        ctx.strokeText(label, sx + 10, sy - 10);
        ctx.fillText(label, sx + 10, sy - 10);
      }
      ctx.restore();
    };

    const project = (lon: number, lat: number): { x: number; y: number } | null => {
      const parent = canvas.parentElement;
      const viewW = parent?.clientWidth ?? 1;
      const viewH = parent?.clientHeight ?? 1;
      const z = stateRef.current.zoom;
      const cam = stateRef.current.camera;
      if (mode === "full") {
        const { width, height } = worldSize(layer, z);
        const scale = Math.min(viewW / width, viewH / height);
        const drawW = width * scale;
        const drawH = height * scale;
        const ox = (viewW - drawW) / 2;
        const oy = (viewH - drawH) / 2;
        const p = lonLatToWorld(lon, lat, layer, z);
        return { x: ox + p.x * scale, y: oy + p.y * scale };
      }
      const center = lonLatToWorld(cam.lon, cam.lat, layer, z);
      const p = lonLatToWorld(unwrapLon(lon, cam.lon), lat, layer, z);
      // world x may need wrap
      const { width } = worldSize(layer, z);
      let x = p.x;
      if (x - center.x > width / 2) x -= width;
      if (center.x - x > width / 2) x += width;
      return { x: viewW / 2 + (x - center.x), y: viewH / 2 + (p.y - center.y) };
    };

    const draw = () => {
      if (!alive) return;
      const parent = canvas.parentElement;
      const viewW = parent?.clientWidth ?? 1;
      const viewH = parent?.clientHeight ?? 1;
      ctx.clearRect(0, 0, viewW, viewH);
      ctx.fillStyle = "#05070b";
      ctx.fillRect(0, 0, viewW, viewH);

      const z = stateRef.current.zoom;
      const cam = stateRef.current.camera;
      const live = propsRef.current;
      const { width, height } = worldSize(layer, z);
      const cols = 2 ** (z + 1);
      const rows = 2 ** z;
      const tile = layer.tileSize;

      const drawTile = (col: number, row: number, dx: number, dy: number, dw: number, dh: number) => {
        const wrappedCol = ((col % cols) + cols) % cols;
        if (row < 0 || row >= rows) return;
        const img = loadTile(z, row, wrappedCol);
        if (img && img !== "loading" && img !== "error") {
          ctx.drawImage(img, dx, dy, dw, dh);
        } else {
          ctx.fillStyle = "#12161f";
          ctx.fillRect(dx, dy, dw, dh);
        }
      };

      if (mode === "full") {
        const scale = Math.min(viewW / width, viewH / height);
        const drawW = width * scale;
        const drawH = height * scale;
        const ox = (viewW - drawW) / 2;
        const oy = (viewH - drawH) / 2;
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox, oy, drawW, drawH);
        ctx.clip();
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            drawTile(col, row, ox + col * tile * scale, oy + row * tile * scale, tile * scale, tile * scale);
          }
        }
        ctx.restore();
        ctx.strokeStyle = "rgba(84,156,168,0.55)";
        ctx.strokeRect(ox + 0.5, oy + 0.5, drawW - 1, drawH - 1);
      } else {
        const center = lonLatToWorld(cam.lon, cam.lat, layer, z);
        const left = center.x - viewW / 2;
        const top = center.y - viewH / 2;
        const col0 = Math.floor(left / tile) - 1;
        const row0 = Math.floor(top / tile) - 1;
        const col1 = Math.ceil((left + viewW) / tile) + 1;
        const row1 = Math.ceil((top + viewH) / tile) + 1;

        ctx.save();
        if (crop) {
          const unwrapped = cropUnwrapped(crop, cam.lon);
          const nw = project(unwrapped.west, unwrapped.north);
          const se = project(unwrapped.east, unwrapped.south);
          if (nw && se && se.x > nw.x && se.y > nw.y) {
            ctx.beginPath();
            ctx.rect(nw.x, nw.y, se.x - nw.x, se.y - nw.y);
            ctx.clip();
          }
        }
        for (let row = row0; row <= row1; row++) {
          for (let col = col0; col <= col1; col++) {
            const dx = col * tile - left;
            const dy = row * tile - top;
            drawTile(col, row, dx, dy, tile, tile);
          }
        }
        ctx.restore();
      }

      ctx.save();
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      live.paths.forEach((segment, index) => {
        ctx.strokeStyle = live.pathColors?.[index] ?? "#f8f090";
        ctx.beginPath();
        segment.forEach((pt, i) => {
          const p = project(pt.lon, pt.lat);
          if (!p) return;
          if (i === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      });
      ctx.restore();

      for (const marker of live.markers) {
        const p = project(marker.lon, marker.lat);
        if (!p) continue;
        drawMarker(p.x, p.y, marker.kind, marker.label, marker.color);
      }

      raf = requestAnimationFrame(draw);
    };

    const onPointerDown = (ev: PointerEvent) => {
      ev.preventDefault();
      canvas.setPointerCapture(ev.pointerId);
      stateRef.current.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      stateRef.current.dragging = true;
      stateRef.current.moved = false;
      stateRef.current.lastX = ev.clientX;
      stateRef.current.lastY = ev.clientY;
      if (stateRef.current.pointers.size === 2) {
        const pts = [...stateRef.current.pointers.values()];
        stateRef.current.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!stateRef.current.pointers.has(ev.pointerId)) return;
      ev.preventDefault();
      stateRef.current.pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      if (stateRef.current.pointers.size === 2 && propsRef.current.interactivePan) {
        const pts = [...stateRef.current.pointers.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (stateRef.current.pinchDist > 0) {
          const ratio = dist / stateRef.current.pinchDist;
          if (ratio > 1.12) {
            const next = clampCamera(stateRef.current.camera, stateRef.current.zoom + 1);
            propsRef.current.onCameraChange?.(next.camera, next.zoom);
            stateRef.current.pinchDist = dist;
          } else if (ratio < 0.88) {
            const next = clampCamera(stateRef.current.camera, stateRef.current.zoom - 1);
            propsRef.current.onCameraChange?.(next.camera, next.zoom);
            stateRef.current.pinchDist = dist;
          }
        }
        return;
      }
      if (!stateRef.current.dragging || !propsRef.current.interactivePan || mode === "full") return;
      const dx = ev.clientX - stateRef.current.lastX;
      const dy = ev.clientY - stateRef.current.lastY;
      if (Math.hypot(dx, dy) > 3) stateRef.current.moved = true;
      stateRef.current.lastX = ev.clientX;
      stateRef.current.lastY = ev.clientY;
      const z = stateRef.current.zoom;
      const { width, height } = worldSize(layer, z);
      const dLon = (-dx / width) * (layer.east - layer.west);
      const dLat = (dy / height) * (layer.north - layer.south);
      const next = clampCamera(
        { lon: stateRef.current.camera.lon + dLon, lat: stateRef.current.camera.lat + dLat },
        z,
      );
      propsRef.current.onCameraChange?.(next.camera, next.zoom);
    };

    const onPointerUp = (ev: PointerEvent) => {
      const wasMoved = stateRef.current.moved;
      stateRef.current.pointers.delete(ev.pointerId);
      if (stateRef.current.pointers.size < 2) stateRef.current.pinchDist = 0;
      if (stateRef.current.pointers.size === 0) stateRef.current.dragging = false;
      if (wasMoved) return;
      if (!propsRef.current.interactiveGuess) return;
      const rect = canvas.getBoundingClientRect();
      const point = screenToLonLat(ev.clientX - rect.left, ev.clientY - rect.top);
      if (point) propsRef.current.onGuess?.(point);
    };

    const onWheel = (ev: WheelEvent) => {
      if (!propsRef.current.interactivePan) return;
      ev.preventDefault();
      const delta = ev.deltaY > 0 ? -1 : 1;
      const next = clampCamera(stateRef.current.camera, stateRef.current.zoom + delta);
      propsRef.current.onCameraChange?.(next.camera, next.zoom);
    };

    const enforceFillZoom = () => {
      if (mode !== "crop") return;
      const needed = fillZoom();
      if (stateRef.current.zoom < needed) {
        const next = clampCamera(stateRef.current.camera, needed);
        propsRef.current.onCameraChange?.(next.camera, next.zoom);
      }
    };

    resize();
    enforceFillZoom();
    const ro = new ResizeObserver(() => {
      resize();
      enforceFillZoom();
    });
    if (canvas.parentElement) ro.observe(canvas.parentElement);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    raf = requestAnimationFrame(draw);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [layer, mode, minZoom, maxZoom, crop]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={ariaLabel}
      data-testid={testId}
    />
  );
}

