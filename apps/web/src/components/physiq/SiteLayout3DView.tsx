'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type LayoutPos = { x: number; y: number; z: number };

type LayoutLine = { id: string; name: string; type: string | null; position: LayoutPos };
type LayoutAsset = {
  id: string;
  name: string;
  asset_type: string | null;
  line_id: string | null;
  health_score?: number | null;
  position: LayoutPos;
};

export type SiteLayout3D = {
  site: { id: string; name: string; industry: string | null };
  lines: LayoutLine[];
  assets: LayoutAsset[];
};

type HoverInfo = {
  kind: 'line' | 'asset';
  id: string;
  name: string;
  type?: string | null;
  health?: number | null;
  position: LayoutPos;
};

function spread(index: number, count: number, gap: number): number {
  if (count <= 1) return 0;
  const start = -((count - 1) * gap) / 2;
  return start + index * gap;
}

function healthColorHex(h: number | null | undefined): number {
  if (h == null) return 0x64748b;
  if (h >= 80) return 0x22c55e;
  if (h >= 60) return 0xeab308;
  if (h >= 40) return 0xf97316;
  return 0xef4444;
}

function centerOf(layout: SiteLayout3D): THREE.Vector3 {
  const pts: THREE.Vector3[] = [];
  for (const l of layout.lines) pts.push(new THREE.Vector3(l.position.x, l.position.y, l.position.z));
  for (const a of layout.assets) pts.push(new THREE.Vector3(a.position.x, a.position.y, a.position.z));
  if (!pts.length) return new THREE.Vector3(0, 0, 0);
  return new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
}

function makeTextSprite(text: string, bg = '#0b1220', fg = '#e5e7eb') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = bg;
  ctx.globalAlpha = 0.88;
  const radius = 16;
  ctx.beginPath();
  ctx.moveTo(radius, 8);
  ctx.lineTo(canvas.width - radius, 8);
  ctx.quadraticCurveTo(canvas.width - 8, 8, canvas.width - 8, radius);
  ctx.lineTo(canvas.width - 8, canvas.height - radius);
  ctx.quadraticCurveTo(canvas.width - 8, canvas.height - 8, canvas.width - radius, canvas.height - 8);
  ctx.lineTo(radius, canvas.height - 8);
  ctx.quadraticCurveTo(8, canvas.height - 8, 8, canvas.height - radius);
  ctx.lineTo(8, radius);
  ctx.quadraticCurveTo(8, 8, radius, 8);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = fg;
  ctx.font = '600 34px Inter, Segoe UI, Arial';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 22, canvas.height / 2 + 2);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.8, 1.2, 1);
  return sprite;
}

function buildDisplayPositions(layout: SiteLayout3D) {
  const lineOrder = [...layout.lines];
  const linesById = new Map(layout.lines.map((l) => [l.id, l]));
  const lineX = new Map<string, number>();
  const lineGap = 14;
  for (let i = 0; i < lineOrder.length; i++) {
    lineX.set(lineOrder[i].id, spread(i, lineOrder.length, lineGap));
  }

  const grouped = new Map<string, LayoutAsset[]>();
  for (const a of layout.assets) {
    const key = a.line_id && linesById.has(a.line_id) ? a.line_id : '__unassigned__';
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(a);
  }

  const displayLinePos = new Map<string, LayoutPos>();
  for (const l of lineOrder) {
    displayLinePos.set(l.id, { x: lineX.get(l.id) ?? 0, y: l.position.y, z: 0 });
  }

  const displayAssetPos = new Map<string, LayoutPos>();
  for (const [key, list] of grouped.entries()) {
    const sorted = [...list].sort((a, b) => a.position.z - b.position.z);
    const laneX =
      key === '__unassigned__'
        ? spread(lineOrder.length, lineOrder.length + (grouped.has('__unassigned__') ? 1 : 0), lineGap)
        : lineX.get(key) ?? 0;
    const assetGap = 3.6;
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i];
      const dx = (a.position.x - laneX) * 0.15; // preserve slight raw variation
      displayAssetPos.set(a.id, { x: laneX + dx, y: a.position.y, z: spread(i, sorted.length, assetGap) });
    }
  }

  return { displayLinePos, displayAssetPos };
}

export function SiteLayout3DView({ layout }: { layout: SiteLayout3D }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<HoverInfo | null>(null);
  const [selected, setSelected] = useState<HoverInfo | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [blinkCritical, setBlinkCritical] = useState(true);
  const [viewMode, setViewMode] = useState<'iso' | 'top'>('iso');

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const alive = { current: true };
    const rafRef = { current: 0 };
    let teardown: (() => void) | null = null;

    void (async () => {
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      if (!alive.current || mountRef.current !== container) return;

      const W = () => Math.max(1, container.clientWidth);
      const H = () => Math.max(1, container.clientHeight);
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#060811');
      scene.fog = new THREE.Fog(0x060811, 45, 180);
      scene.add(new THREE.AmbientLight(0xffffff, 0.42));
      const dir = new THREE.DirectionalLight(0xffffff, 1.15);
      dir.position.set(18, 28, 16);
      scene.add(dir);
      const fill = new THREE.DirectionalLight(0x8cc6ff, 0.38);
      fill.position.set(-14, 10, -12);
      scene.add(fill);

      const grid = new THREE.GridHelper(80, 80, 0x334155, 0x111827);
      const gm = grid.material;
      if (Array.isArray(gm)) gm.forEach((m) => ((m.opacity = 0.5), (m.transparent = true)));
      else ((gm as THREE.Material).opacity = 0.5), ((gm as THREE.Material).transparent = true);
      scene.add(grid);

      const { displayLinePos, displayAssetPos } = buildDisplayPositions(layout);
      const displayLayout: SiteLayout3D = {
        ...layout,
        lines: layout.lines.map((l) => ({ ...l, position: displayLinePos.get(l.id) ?? l.position })),
        assets: layout.assets.map((a) => ({ ...a, position: displayAssetPos.get(a.id) ?? a.position })),
      };
      const center = centerOf(displayLayout);
      const root = new THREE.Group();
      root.position.set(-center.x, 0, -center.z);
      const points = [...displayLayout.lines.map((l) => l.position), ...displayLayout.assets.map((a) => a.position)];
      const minX = Math.min(...points.map((p) => p.x), -1);
      const maxX = Math.max(...points.map((p) => p.x), 1);
      const minZ = Math.min(...points.map((p) => p.z), -1);
      const maxZ = Math.max(...points.map((p) => p.z), 1);
      const span = Math.max(maxX - minX, maxZ - minZ, 1);
      const scale = span < 8 ? 4.2 : span < 16 ? 2.8 : span < 28 ? 1.9 : 1.2;
      root.scale.setScalar(scale);
      scene.add(root);

      const pickables: THREE.Object3D[] = [];
      const criticalMats: THREE.MeshStandardMaterial[] = [];
      const labels: THREE.Sprite[] = [];
      let selectedMesh: THREE.Mesh | null = null;

      const lineColorById = new Map<string, number>();
      const linePalette = [0x60a5fa, 0x22d3ee, 0xa78bfa, 0xf59e0b, 0x34d399, 0xf472b6];
      displayLayout.lines.forEach((l, i) => lineColorById.set(l.id, linePalette[i % linePalette.length]));

      // Render line lanes as elongated plates.
      for (const l of displayLayout.lines) {
        const geo = new THREE.BoxGeometry(12, 0.2, 1.45);
        const mat = new THREE.MeshStandardMaterial({
          color: lineColorById.get(l.id) ?? 0x334155,
          roughness: 0.6,
          metalness: 0.12,
          emissive: lineColorById.get(l.id) ?? 0x334155,
          emissiveIntensity: 0.08,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(l.position.x, 0.12, l.position.z);
        mesh.userData = {
          kind: 'line',
          id: l.id,
          name: l.name,
          type: l.type,
          position: l.position,
          baseColor: mat.color.getHex(),
        };
        root.add(mesh);
        pickables.push(mesh);
        const lbl = showLabels ? makeTextSprite(`Line: ${l.name}`, '#0f172a', '#bae6fd') : null;
        if (showLabels && lbl) {
          lbl.position.set(l.position.x, 1.05, l.position.z);
          root.add(lbl);
          labels.push(lbl);
        }
      }

      for (const a of displayLayout.assets) {
        const geo = new THREE.BoxGeometry(1.8, 1.45, 1.8);
        const c = healthColorHex(a.health_score);
        const mat = new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.32,
          metalness: 0.2,
          emissive: c,
          emissiveIntensity: a.health_score != null && a.health_score < 40 ? 0.4 : 0.13,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(a.position.x, 0.9, a.position.z);
        mesh.userData = {
          kind: 'asset',
          id: a.id,
          name: a.name,
          type: a.asset_type,
          health: a.health_score ?? null,
          position: layout.assets.find((x) => x.id === a.id)?.position ?? a.position,
          baseColor: mat.color.getHex(),
        };
        root.add(mesh);
        pickables.push(mesh);
        if (a.health_score != null && a.health_score < 40) criticalMats.push(mat);
        const health = a.health_score == null ? '—' : Math.round(a.health_score);
        const lbl = showLabels ? makeTextSprite(`${a.name} · ${health}`, '#111827', '#f8fafc') : null;
        if (showLabels && lbl) {
          lbl.position.set(a.position.x, 2.05, a.position.z);
          root.add(lbl);
          labels.push(lbl);
        }
      }

      const camera = new THREE.PerspectiveCamera(46, W() / H(), 0.1, 500);
      camera.position.set(30, 24, 30);
      camera.lookAt(0, 0, 0);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(W(), H());
      if (!alive.current || mountRef.current !== container) return;
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.target.set(0, 0, 0);
      controls.minDistance = 8;
      controls.maxDistance = 140;
      controls.maxPolarAngle = Math.PI / 2.02;
      controls.minPolarAngle = 0.15;
      controls.update();
      const targetDist = Math.max(14, span * scale * (viewMode === 'top' ? 1.55 : 1.35));
      const dirUnit = viewMode === 'top' ? new THREE.Vector3(0.01, 1, 0.01).normalize() : new THREE.Vector3(1, 0.8, 1).normalize();
      camera.position.copy(dirUnit.multiplyScalar(targetDist));
      controls.target.set(0, 0, 0);
      controls.update();

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let hoveredMesh: THREE.Mesh | null = null;

      const meshToInfo = (m: THREE.Mesh): HoverInfo | null => {
        const d = m.userData as Record<string, unknown>;
        if (!d?.kind || !d?.id || !d?.name || !d?.position) return null;
        return {
          kind: d.kind as 'line' | 'asset',
          id: String(d.id),
          name: String(d.name),
          type: (d.type as string | null | undefined) ?? null,
          health: (d.health as number | null | undefined) ?? null,
          position: d.position as LayoutPos,
        };
      };

      const restoreMesh = (m: THREE.Mesh | null) => {
        if (!m) return;
        const mat = m.material as THREE.MeshStandardMaterial;
        const base = (m.userData?.baseColor as number | undefined) ?? mat.color.getHex();
        mat.color.setHex(base);
      };

      const highlightMesh = (m: THREE.Mesh) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        const base = (m.userData?.baseColor as number | undefined) ?? mat.color.getHex();
        const c = new THREE.Color(base).offsetHSL(0, 0, 0.1);
        mat.color.copy(c);
      };

      const updateHover = (ev: MouseEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(pickables, false);
        const mesh = (hits[0]?.object as THREE.Mesh | undefined) ?? null;
        if (mesh === hoveredMesh) return;
        if (hoveredMesh && hoveredMesh !== selectedMesh) restoreMesh(hoveredMesh);
        hoveredMesh = mesh;
        if (hoveredMesh && hoveredMesh !== selectedMesh) highlightMesh(hoveredMesh);
        setHovered(hoveredMesh ? meshToInfo(hoveredMesh) : null);
      };

      const onClick = () => {
        if (!hoveredMesh) {
          if (selectedMesh) restoreMesh(selectedMesh);
          selectedMesh = null;
          setSelected(null);
          return;
        }
        if (selectedMesh && selectedMesh !== hoveredMesh) restoreMesh(selectedMesh);
        selectedMesh = hoveredMesh;
        highlightMesh(selectedMesh);
        setSelected(meshToInfo(selectedMesh));
      };

      renderer.domElement.addEventListener('mousemove', updateHover);
      renderer.domElement.addEventListener('mouseleave', () => {
        if (hoveredMesh && hoveredMesh !== selectedMesh) restoreMesh(hoveredMesh);
        hoveredMesh = null;
        setHovered(null);
      });
      renderer.domElement.addEventListener('click', onClick);

      const ro = new ResizeObserver(() => {
        camera.aspect = W() / H();
        camera.updateProjectionMatrix();
        renderer.setSize(W(), H());
      });
      ro.observe(container);

      const tick = () => {
        if (!alive.current) return;
        rafRef.current = requestAnimationFrame(tick);
        const t = performance.now() * 0.005;
        for (const m of criticalMats) {
          // Blinking critical assets: red emissive pulse.
          m.emissiveIntensity = blinkCritical ? 0.28 + (Math.sin(t) + 1) * 0.42 : 0.18;
        }
        for (const s of labels) {
          s.quaternion.copy(camera.quaternion);
        }
        controls.update();
        renderer.render(scene, camera);
      };
      tick();

      teardown = () => {
        cancelAnimationFrame(rafRef.current);
        ro.disconnect();
        renderer.domElement.removeEventListener('mousemove', updateHover);
        renderer.domElement.removeEventListener('click', onClick);
        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
        scene.traverse((obj) => {
          const meshLike = obj as THREE.Mesh & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
          meshLike.geometry?.dispose();
          const m = meshLike.material;
          if (!m) return;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        });
      };
    })();

    return () => {
      alive.current = false;
      cancelAnimationFrame(rafRef.current);
      teardown?.();
      container.innerHTML = '';
    };
  }, [layout, showLabels, blinkCritical, viewMode]);

  return (
    <div className="space-y-3">
      <div className="relative h-[420px] w-full rounded-md border bg-[#060811] overflow-hidden">
        <div className="absolute left-2 bottom-2 z-10 flex gap-1.5">
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'iso' ? 'top' : 'iso'))}
            className="text-[11px] px-2 py-1 rounded border bg-background/85 hover:bg-background"
          >
            View: {viewMode === 'iso' ? 'Isometric' : 'Top'}
          </button>
          <button
            type="button"
            onClick={() => setShowLabels((v) => !v)}
            className="text-[11px] px-2 py-1 rounded border bg-background/85 hover:bg-background"
          >
            Labels: {showLabels ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={() => setBlinkCritical((v) => !v)}
            className="text-[11px] px-2 py-1 rounded border bg-background/85 hover:bg-background"
          >
            Critical blink: {blinkCritical ? 'On' : 'Off'}
          </button>
        </div>
        <div className="absolute left-2 top-2 z-10 text-[11px] px-2 py-1 rounded bg-background/85 border text-muted-foreground">
          Drag rotate · Scroll zoom · Click block to pin details
        </div>
        {(selected || hovered) && (
          <div className="absolute right-2 top-2 z-10 text-[11px] max-w-[280px] px-3 py-2 rounded bg-background/90 border shadow-lg">
            {(() => {
              const info = selected ?? hovered;
              if (!info) return null;
              return (
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">
                    {info.kind === 'asset' ? 'Asset' : 'Line'}: {info.name}
                  </p>
                  <p className="text-muted-foreground">Type: {info.type || '—'}</p>
                  {info.kind === 'asset' ? <p className="text-muted-foreground">Health: {info.health ?? '—'}</p> : null}
                  <p className="font-mono text-[10px] text-muted-foreground">
                    x:{info.position.x.toFixed(2)} y:{info.position.y.toFixed(2)} z:{info.position.z.toFixed(2)}
                  </p>
                </div>
              );
            })()}
          </div>
        )}
        <div className="h-full w-full" ref={mountRef} />
      </div>
      <div className="flex flex-wrap gap-2 text-[11px]">
        <span className="px-2 py-0.5 rounded border bg-slate-700/20 border-slate-500/40">Line lanes</span>
        <span className="px-2 py-0.5 rounded border bg-green-500/20 border-green-400/40">Asset health ≥ 80</span>
        <span className="px-2 py-0.5 rounded border bg-yellow-500/20 border-yellow-400/40">60–79</span>
        <span className="px-2 py-0.5 rounded border bg-orange-500/20 border-orange-400/40">40–59</span>
        <span className="px-2 py-0.5 rounded border bg-red-500/20 border-red-400/40">&lt; 40</span>
        <span className="px-2 py-0.5 rounded border bg-slate-500/20 border-slate-400/40">No health</span>
      </div>
      <div className="rounded-md border bg-background/50 p-3 text-xs">
        <p className="font-medium mb-2">Always-visible details</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {layout.assets.map((a) => (
            <div key={a.id} className="rounded border px-2 py-1.5">
              <p className="font-semibold">{a.name}</p>
              <p className="text-muted-foreground">
                {a.asset_type || 'asset'} · health: {a.health_score == null ? '—' : Math.round(a.health_score)}
              </p>
              <p className="font-mono text-[10px] text-muted-foreground">
                x:{a.position.x.toFixed(2)} y:{a.position.y.toFixed(2)} z:{a.position.z.toFixed(2)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
