'use client';

import { useState, useEffect, useCallback } from 'react';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { X, Loader2, ChevronRight } from 'lucide-react';

interface Props {
  recordId: string;
  projectId: string;
  onClose: () => void;
}

export function RecordDrawer({ recordId, projectId, onClose }: Props) {
  const api = useApi();
  const [data, setData] = useState<{
    record: Record<string, unknown>;
    related: Record<string, Record<string, unknown>[]>;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!api.isReady) return;
    setLoading(true);
    try {
      const res = await api.get(`/v1/sense/projects/${projectId}/records/${recordId}/related`);
      if (!res.ok) { setData(null); return; }
      const json = await res.json();
      setData({ record: json.record ?? {}, related: json.related ?? {} });
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [projectId, recordId, api.isReady]);

  useEffect(() => { load(); }, [load]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div className="fixed right-0 top-0 bottom-0 w-[480px] bg-background border-l shadow-2xl flex flex-col z-50">
      {/* Header */}
      <div className="sticky top-0 flex items-center justify-between px-4 py-3 border-b bg-background/95 backdrop-blur shrink-0">
        <h3 className="font-semibold text-sm">Record Detail</h3>
        <Button size="icon" variant="ghost" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="flex items-center justify-center h-40">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        )}

        {!loading && !data && (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">
            Failed to load record details.
          </div>
        )}

        {!loading && data && (
          <div className="p-4 space-y-6">
            {/* Main record fields */}
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Fields</h4>
              <div className="rounded-lg border divide-y">
                {Object.entries(data.record || {})
                  .filter(([k]) => !k.startsWith('_'))
                  .map(([key, val]) => (
                    <div key={key} className="grid grid-cols-2 gap-2 px-3 py-2 text-sm">
                      <span className="text-muted-foreground truncate font-medium">{key}</span>
                      <span className="truncate text-foreground">
                        {val == null ? <span className="text-muted-foreground/50 italic">null</span> : String(val)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Related records */}
            {Object.entries(data.related).map(([tableName, records]) =>
              records.length > 0 ? (
                <div key={tableName}>
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
                    <ChevronRight className="h-3 w-3" />
                    {tableName}
                    <span className="text-muted-foreground/60 font-normal normal-case">({records.length})</span>
                  </h4>
                  <div className="space-y-2">
                    {records.map((r, i) => (
                      <div key={i} className="rounded-lg border bg-muted/10 p-3 text-sm">
                        {Object.entries(r)
                          .filter(([k]) => !k.startsWith('_'))
                          .slice(0, 5)
                          .map(([k, v]) => (
                            <div key={k} className="grid grid-cols-2 gap-2 py-0.5">
                              <span className="text-muted-foreground truncate">{k}</span>
                              <span className="font-medium truncate">{v == null ? '—' : String(v)}</span>
                            </div>
                          ))}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null
            )}

            {Object.values(data.related).every((r) => !r.length) && (
              <p className="text-sm text-muted-foreground text-center py-4">
                No related records found from other tables.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
