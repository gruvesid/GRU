'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type OverlayExtractionMatch = {
  asset_id: string;
  asset_name: string;
  matched_text: string | null;
  confidence: number;
  approved?: boolean;
  position: { x: number; y: number; z: number };
  bbox?: [number, number, number, number] | null;
};

function clampBbox(b: [number, number, number, number], nw: number, nh: number): [number, number, number, number] {
  let [x1, y1, x2, y2] = b;
  if (x1 > x2) [x1, x2] = [x2, x1];
  if (y1 > y2) [y1, y2] = [y2, y1];
  const bw = Math.max(4, x2 - x1);
  const bh = Math.max(4, y2 - y1);
  let nx1 = x1;
  let ny1 = y1;
  if (nx1 < 0) nx1 = 0;
  if (ny1 < 0) ny1 = 0;
  if (nx1 + bw > nw) nx1 = Math.max(0, nw - bw);
  if (ny1 + bh > nh) ny1 = Math.max(0, nh - bh);
  return [nx1, ny1, nx1 + bw, ny1 + bh];
}

function positionFromBboxCenter(
  bbox: [number, number, number, number],
  naturalWidth: number,
  naturalHeight: number
): { x: number; y: number; z: number } {
  const [x1, y1, x2, y2] = bbox;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const w = Math.max(naturalWidth, 1);
  const h = Math.max(naturalHeight, 1);
  const nx = (cx / w) * 2 - 1;
  const ny = (cy / h) * 2 - 1;
  return {
    x: Number((nx * 12).toFixed(3)),
    y: 0,
    z: Number((ny * 8).toFixed(3)),
  };
}

type DragState = {
  idx: number;
  startClientX: number;
  startClientY: number;
  initial: [number, number, number, number];
};

type Props = {
  src: string;
  alt?: string;
  matches: OverlayExtractionMatch[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
  onMatchesChange: (next: OverlayExtractionMatch[]) => void;
};

export function DiagramExtractionOverlay({
  src,
  alt = 'Diagram',
  matches,
  selectedIndex,
  onSelectIndex,
  onMatchesChange,
}: Props) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [displayTick, setDisplayTick] = useState(0);
  const drag = useRef<DragState | null>(null);
  const moved = useRef(false);
  const matchesRef = useRef(matches);
  matchesRef.current = matches;
  const onChangeRef = useRef(onMatchesChange);
  onChangeRef.current = onMatchesChange;
  const onSelectRef = useRef(onSelectIndex);
  onSelectRef.current = onSelectIndex;

  const bump = useCallback(() => setDisplayTick((t) => t + 1), []);

  useEffect(() => {
    const el = imgRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => bump());
    ro.observe(el);
    return () => ro.disconnect();
  }, [bump]);

  useEffect(() => {
    const onUp = () => {
      const d = drag.current;
      drag.current = null;
      if (!d) return;
      if (!moved.current) {
        onSelectRef.current(d.idx);
      }
      moved.current = false;
    };
    const onMove = (e: MouseEvent) => {
      const d = drag.current;
      const img = imgRef.current;
      if (!d || !img) return;
      const scale = img.clientWidth / Math.max(1, img.naturalWidth);
      if (scale <= 0) return;
      const dxNat = (e.clientX - d.startClientX) / scale;
      const dyNat = (e.clientY - d.startClientY) / scale;
      if (Math.abs(e.clientX - d.startClientX) + Math.abs(e.clientY - d.startClientY) > 4) {
        moved.current = true;
      }
      const init = d.initial;
      const raw: [number, number, number, number] = [
        init[0] + dxNat,
        init[1] + dyNat,
        init[2] + dxNat,
        init[3] + dyNat,
      ];
      const nw = Math.max(1, img.naturalWidth);
      const nh = Math.max(1, img.naturalHeight);
      const nb = clampBbox(raw, nw, nh);
      const pos = positionFromBboxCenter(nb, nw, nh);
      const list = matchesRef.current;
      onChangeRef.current(list.map((m, i) => (i === d.idx ? { ...m, bbox: nb, position: { ...m.position, ...pos } } : m)));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const scale = (() => {
    void displayTick;
    const img = imgRef.current;
    if (!img || !img.naturalWidth) return 1;
    return img.clientWidth / Math.max(1, img.naturalWidth);
  })();

  const withBbox = matches.some((m) => m.bbox && m.bbox.length === 4);

  return (
    <div className="relative inline-block max-w-full align-top">
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        className="max-w-full h-auto block select-none"
        draggable={false}
        onLoad={() => {
          bump();
        }}
      />
      {withBbox ? (
        <div className="absolute inset-0 pointer-events-none">
          {matches.map((m, idx) => {
            if (!m.bbox || m.bbox.length !== 4) return null;
            const [x1, y1, x2, y2] = m.bbox;
            const w = Math.max(4, (x2 - x1) * scale);
            const h = Math.max(4, (y2 - y1) * scale);
            const left = x1 * scale;
            const top = y1 * scale;
            const selected = idx === selectedIndex;
            return (
              <button
                key={`bbox-${m.asset_id}-${idx}`}
                type="button"
                className={`absolute box-border text-left pointer-events-auto cursor-grab active:cursor-grabbing border-2 ${
                  m.approved === false
                    ? 'border-slate-400/90'
                    : selected
                      ? 'border-sky-400 ring-1 ring-sky-300'
                      : 'border-emerald-400/90'
                } bg-transparent p-0`}
                style={{ left, top, width: w, height: h }}
                onMouseDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  moved.current = false;
                  onSelectRef.current(idx);
                  drag.current = {
                    idx,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    initial: [...m.bbox!] as [number, number, number, number],
                  };
                }}
              >
                <span className="pointer-events-none text-[10px] leading-none px-1 py-0.5 bg-black/70 text-white">
                  {m.asset_name}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground mt-1">
          No OCR bounding boxes for this diagram. Validation still compares plan labels to system asset names (and optional
          readings).
        </p>
      )}
    </div>
  );
}
