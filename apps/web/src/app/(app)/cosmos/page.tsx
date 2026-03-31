'use client';

import { useState, useEffect, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { Loader2 } from 'lucide-react';

// next/dynamic with ssr:false — Next.js generates the correct chunk URL.
// The mounted gate below ensures R3F only renders after full client hydration.
const CosmosScene = dynamic(() => import('./_scene'), { ssr: false });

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
          <CosmosScene />
        </Suspense>
      ) : (
        <LoadingState />
      )}
    </div>
  );
}
