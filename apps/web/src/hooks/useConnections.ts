'use client';

import { useState, useEffect } from 'react';
import { useApi } from './useApi';

export interface ConnectionsState {
  hasLLM: boolean;
  hasVector: boolean;
  loading: boolean;
}

/**
 * Checks whether the user has at least one LLM config and one vector config saved.
 * Used to gate AI features (Agent Chat, Code Converter, Wisdom AI, Index to Qdrant).
 */
export function useConnections(): ConnectionsState {
  const { apiFetch, isReady } = useApi();
  const [hasLLM, setHasLLM] = useState(false);
  const [hasVector, setHasVector] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isReady) return;
    let cancelled = false;

    Promise.all([
      apiFetch('/api/llm/configs').then((d: any) => (d.configs?.length ?? 0) > 0),
      apiFetch('/api/vector/configs').then((d: any) => (d.configs?.length ?? 0) > 0),
    ])
      .then(([llm, vec]) => {
        if (cancelled) return;
        setHasLLM(llm);
        setHasVector(vec);
      })
      .catch(() => {
        if (cancelled) return;
        setHasLLM(false);
        setHasVector(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isReady, apiFetch]);

  return { hasLLM, hasVector, loading };
}
