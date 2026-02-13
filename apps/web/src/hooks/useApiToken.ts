'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';

export function useApiToken() {
  const { data: session } = useSession();
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    async function getToken() {
      if (!session?.user?.email) return;

      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/auth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: session.user.email,
            name: session.user.name,
            id: session.user.id,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          setToken(data.token);
        }
      } catch (error) {
        console.error('Failed to get API token:', error);
      }
    }

    getToken();
  }, [session]);

  return token;
}
