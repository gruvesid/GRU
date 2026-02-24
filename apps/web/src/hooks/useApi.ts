'use client';

import { useApiToken } from './useApiToken';
import { useCallback } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4001';

export function useApi() {
  const { token, userData, connectionError } = useApiToken();

  const apiFetch = useCallback(
    async (path: string, options: RequestInit & { returnRawResponse?: boolean } = {}) => {
      const { returnRawResponse, ...fetchOptions } = options;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(fetchOptions.headers as Record<string, string>),
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(`${API_URL}${path}`, {
        ...fetchOptions,
        headers,
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: 'Request failed' }));
        throw new Error(error.error || 'Request failed');
      }

      if (returnRawResponse) return res;
      return res.json();
    },
    [token]
  );

  /**
   * Stream SSE events from an API endpoint.
   * Returns an async generator that yields parsed SSE data objects.
   * Pass an AbortController signal via options.signal to allow cancellation.
   */
  const apiStream = useCallback(
    async function* (path: string, options: RequestInit = {}): AsyncGenerator<any> {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: 'Stream failed' }));
        throw new Error(error.error || 'Stream failed');
      }

      if (!res.body) {
        throw new Error('No response body');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';

          for (const part of parts) {
            const line = part.trim();
            if (line.startsWith('data: ')) {
              try {
                yield JSON.parse(line.slice(6));
              } catch {
                // skip malformed JSON
              }
            }
          }
        }

        // Process any remaining buffer
        if (buffer.trim().startsWith('data: ')) {
          try {
            yield JSON.parse(buffer.trim().slice(6));
          } catch {}
        }
      } finally {
        reader.releaseLock();
      }
    },
    [token]
  );

  return { apiFetch, apiStream, isReady: !!token, userData, connectionError };
}
