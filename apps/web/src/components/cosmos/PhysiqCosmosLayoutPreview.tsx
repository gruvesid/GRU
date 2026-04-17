'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import * as THREE from 'three';

function getAuthToken(): string | null {
  try {
    const raw = sessionStorage.getItem('gruveon_api_token');
    if (!raw) return null;
    const { token, expiresAt } = JSON.parse(raw);
    if (Date.now() > expiresAt) return null;
    return token ?? null;
  } catch {
    return null;
  }
}

type LayoutPayload = {
  site: { id: string; name: string };
  lines: Array<{ id: string; name: string; position: { x: number; y: number; z: number } }>;
  assets: Array<{
    id: string;
    name: string;
    health_score: number | null;
    position: { x: number; y: number; z: number };
  }>;
};

function healthColorHex(h: number | null): number {
  if (h == null) return 0x64748b;
  if (h >= 80) return 0x22c55e;
  if (h >= 60) return 0xeab308;
  if (h >= 40) return 0xf97316;
  return 0xef4444;
}

function layoutCenter(data: LayoutPayload): THREE.Vector3 {
  const pts: THREE.Vector3[] = [];
  for (const l of data.lines) {
    pts.push(new THREE.Vector3(l.position.x, l.position.y, l.position.z));
  }
  for (const a of data.assets) {
    pts.push(new THREE.Vector3(a.position.x, a.position.y, a.position.z));
  }
  if (pts.length === 0) return new THREE.Vector3(0, 0, 0);
  return new THREE.Box3().setFromPoints(pts).getCenter(new THREE.Vector3());
}

/**
 * Mini 3D floor preview when Cosmos opens with `?planet=physiq&site=<uuid>`.
 * Uses imperative THREE (same as CosmosScene) — avoids @react-three/fiber + Next/webpack reconciler issues.
 */
export function PhysiqCosmosLayoutPreview({ siteId }: { siteId: string }) {
  const [data, setData] = useState<LayoutPayload | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      try {
        const token = getAuthToken();
        const headers: Record<string, string> = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(`/api-backend/v1/physiq/cosmos/sites/${encodeURIComponent(siteId)}/layout`, { headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as LayoutPayload;
        if (!cancelled) setData(json);
      } catch (e) {
        if (!cancelled) {
          setErr(e instanceof Error ? e.message : 'Failed to load layout');
          setData(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [siteId]);

  const empty = !!(data && data.lines.length === 0 && data.assets.length === 0);
  const showCanvas = !!(data && !empty);

  useEffect(() => {
    if (!showCanvas || !data) return;
    const container = mountRef.current;
    if (!container) return;

    const aliveRef = { current: true };
    const rafRef = { current: 0 };
    let teardown: (() => void) | null = null;

    void (async () => {
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js');
      if (!aliveRef.current || mountRef.current !== container) return;

      const W = () => Math.max(1, container.clientWidth);
      const H = () => 220;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#07070f');

      scene.add(new THREE.AmbientLight(0xffffff, 0.5));
      const dir = new THREE.DirectionalLight(0xffffff, 0.95);
      dir.position.set(10, 18, 8);
      scene.add(dir);

      const grid = new THREE.GridHelper(36, 36, 0xf97316, 0x27272f);
      const gm = grid.material;
      if (Array.isArray(gm)) {
        gm.forEach((m) => {
          (m as THREE.Material).transparent = true;
          (m as THREE.Material).opacity = 0.45;
        });
      } else {
        (gm as THREE.Material).transparent = true;
        (gm as THREE.Material).opacity = 0.45;
      }
      scene.add(grid);

      const center = layoutCenter(data);
      const root = new THREE.Group();
      root.position.set(-center.x, 0, -center.z);

      for (const l of data.lines) {
        const geo = new THREE.BoxGeometry(2.4, 0.2, 0.6);
        const mat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8, metalness: 0.1 });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(l.position.x, 0.12, l.position.z);
        root.add(mesh);
      }

      for (const a of data.assets) {
        const geo = new THREE.BoxGeometry(1.4, 1.2, 1.4);
        const c = healthColorHex(a.health_score);
        const mat = new THREE.MeshStandardMaterial({
          color: c,
          roughness: 0.45,
          metalness: 0.15,
          emissive: c,
          emissiveIntensity: 0.12,
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(a.position.x, 0.85, a.position.z);
        root.add(mesh);
      }

      scene.add(root);

      const camera = new THREE.PerspectiveCamera(48, W() / H(), 0.1, 200);
      camera.position.set(14, 12, 14);
      camera.lookAt(0, 0, 0);

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(W(), H());
      if (!aliveRef.current || mountRef.current !== container) return;
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.target.set(0, 0, 0);
      controls.minPolarAngle = 0.2;
      controls.maxPolarAngle = Math.PI / 2.05;
      controls.update();

      const onResize = () => {
        camera.aspect = W() / H();
        camera.updateProjectionMatrix();
        renderer.setSize(W(), H());
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(container);

      const loop = () => {
        if (!aliveRef.current) return;
        rafRef.current = requestAnimationFrame(loop);
        controls.update();
        renderer.render(scene, camera);
      };
      loop();

      teardown = () => {
        cancelAnimationFrame(rafRef.current);
        ro.disconnect();
        controls.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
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
      aliveRef.current = false;
      cancelAnimationFrame(rafRef.current);
      teardown?.();
      container.innerHTML = '';
    };
  }, [data, showCanvas]);

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 18,
        right: 18,
        zIndex: 55,
        width: 360,
        maxWidth: 'calc(100vw - 36px)',
        pointerEvents: 'auto',
        background: 'rgba(5,5,18,0.92)',
        backdropFilter: 'blur(14px)',
        border: '1px solid rgba(249,115,22,0.28)',
        borderRadius: 12,
        overflow: 'hidden',
        boxShadow: '0 8px 32px rgba(0,0,0,0.45)',
      }}
    >
      <div
        style={{
          padding: '8px 12px',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div>
          <div style={{ fontSize: 8, color: 'rgba(249,115,22,0.85)', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
            PhysIQ · Site layout (3D)
          </div>
          <div style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,0.92)' }}>{data?.site.name ?? (loading ? 'Loading…' : '—')}</div>
        </div>
        <Link href={`/physiq/sites/${siteId}`} style={{ fontSize: 10, color: '#fb923c', textDecoration: 'none', whiteSpace: 'nowrap' }}>
          Site details →
        </Link>
      </div>
      {err ? (
        <div style={{ padding: 12, fontSize: 11, color: '#fca5a5' }}>{err}</div>
      ) : loading && !data ? (
        <div style={{ padding: 36, textAlign: 'center', fontSize: 11, color: 'rgba(255,255,255,0.4)' }}>Loading layout…</div>
      ) : empty ? (
        <div style={{ padding: 12, fontSize: 11, color: 'rgba(255,255,255,0.45)' }}>No lines or assets in this layout.</div>
      ) : showCanvas ? (
        <div ref={mountRef} style={{ height: 220, width: '100%' }} />
      ) : null}
      {showCanvas ? (
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.28)', padding: '4px 10px 8px' }}>
          Drag to orbit · scroll to zoom · same data as site page layout table
        </div>
      ) : null}
    </div>
  );
}
