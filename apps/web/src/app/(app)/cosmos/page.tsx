'use client';

import { useState, useEffect, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';

// Load from @/components (not under app/(app)/...) — dynamic chunks from paths with
// parentheses can resolve to /_next/undefined in Next.js 14 dev (ChunkLoadError).
const CosmosScene = dynamic(() => import('@/components/cosmos/CosmosScene'), { ssr: false });

/** Compatible with `useSearchParams()` (ReadonlyURLSearchParams) and URLSearchParams */
type CosmosSearchParams = Pick<URLSearchParams, 'get'>;

/** Resolve ?planet=physiq | ?app=physiq | ?physiq=1 → planet id for initial camera + panel */
function resolveCosmosPlanetFocus(searchParams: CosmosSearchParams): string | null {
  const planet = searchParams.get('planet')?.trim();
  if (planet && /^[a-z0-9_-]+$/i.test(planet)) return planet;
  if (searchParams.get('app') === 'physiq') return 'physiq';
  const ph = searchParams.get('physiq')?.toLowerCase();
  if (ph === '1' || ph === 'true') return 'physiq';
  return null;
}

const SITE_ID_RE = /^[a-z0-9_-]{6,80}$/i;

/** PhysIQ site id to expand + highlight in Cosmos industry map */
function resolveCosmosSiteId(searchParams: CosmosSearchParams): string | null {
  const raw = searchParams.get('site')?.trim();
  // Accept UUIDs and existing non-UUID site ids (legacy/demo seeds).
  if (raw && SITE_ID_RE.test(raw)) return raw;
  return null;
}

function CosmosWithSearchParams() {
  const searchParams = useSearchParams();
  const initialSiteId = resolveCosmosSiteId(searchParams);
  let initialPlanetId = resolveCosmosPlanetFocus(searchParams);
  if (initialSiteId && !initialPlanetId) {
    initialPlanetId = 'physiq';
  }
  return <CosmosScene initialPlanetId={initialPlanetId} initialSiteId={initialSiteId} />;
}

function LoadingState() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', height: '100%', background: '#000005' }}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <Loader2 style={{ width: 32, height: 32, color: '#FFD700', animation: 'spin 1s linear infinite' }} />
        <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 11, letterSpacing: '0.15em' }}>
          INITIALISING UNIVERSE…
        </p>
      </div>
    </div>
  );
}

export default function CosmosPage() {
  const [mounted, setMounted] = useState(false);

  // Only render R3F after full client hydration so React internals are available
  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <div style={{ width: '100%', height: '100%', background: '#000005', overflow: 'hidden' }}>
      {mounted ? (
        <Suspense fallback={<LoadingState />}>
          <CosmosWithSearchParams />
        </Suspense>
      ) : (
        <LoadingState />
      )}
    </div>
  );
}
