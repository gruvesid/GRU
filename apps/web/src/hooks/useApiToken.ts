'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState, useRef } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export interface CurrentUserData {
  id: string;
  plan: string;
  role: string;
  features: Record<string, boolean>;
  trialEndsAt: string | null;
  preferences: Record<string, unknown>;
}

export function useApiToken() {
  const { data: session } = useSession();
  const [token, setToken] = useState<string | null>(null);
  const [userData, setUserData] = useState<CurrentUserData | null>(null);
  const [connectionError, setConnectionError] = useState<boolean>(false);
  const loggedRef = useRef(false);

  useEffect(() => {
    async function getToken() {
      if (!session?.user?.email) {
        setConnectionError(false);
        return;
      }

      try {
        const res = await fetch(`${API_URL}/api/auth/token`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: session.user.email,
            name: session.user.name,
            id: session.user.id,
          }),
        });

        if (res.ok) {
          setConnectionError(false);
          const data = await res.json();
          setToken(data.token);

          // Fetch fresh user data (plan, features) directly from DB
          try {
            const meRes = await fetch(`${API_URL}/api/auth/me`, {
              headers: { Authorization: `Bearer ${data.token}` },
            });
            if (meRes.ok) {
              const me = await meRes.json();
              let features: Record<string, boolean> = {};
              try {
                if (me.features) {
                  features = typeof me.features === 'string' ? JSON.parse(me.features) : me.features;
                }
              } catch {}
              let preferences: Record<string, unknown> = {};
              try {
                if (me.preferences) {
                  preferences = typeof me.preferences === 'string' ? JSON.parse(me.preferences) : me.preferences;
                }
              } catch {}
              setUserData({
                id: me.id,
                plan: me.plan || 'free',
                role: me.role || 'user',
                features,
                trialEndsAt: me.trial_ends_at ?? null,
                preferences,
              });
            }
          } catch (meErr) {
            console.error('Failed to fetch current user data:', meErr);
          }
        }
      } catch (error) {
        setConnectionError(true);
        if (!loggedRef.current) {
          loggedRef.current = true;
          console.error('Failed to get API token. Is the API server running?', error);
        }
      }
    }

    loggedRef.current = false;
    getToken();
  }, [session]);

  return { token, userData, connectionError };
}
