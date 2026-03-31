'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Search, Database, Columns, ExternalLink } from 'lucide-react';

interface CatalogTable {
  id: string;
  name: string;
  display_name: string | null;
  description: string | null;
  record_count: number;
  project_name: string;
  project_id: string;
  connector_name: string;
}

interface CatalogColumn {
  name: string;
  display_name: string | null;
  description: string | null;
  data_type: string;
  table_name: string;
  table_id: string;
  project_name: string;
  project_id: string;
}

export default function SenseCatalogPage() {
  const { api } = useApi();
  const [q, setQ] = useState('');
  const [type, setType] = useState<'all' | 'table' | 'column'>('all');
  const [tables, setTables] = useState<CatalogTable[]>([]);
  const [columns, setColumns] = useState<CatalogColumn[]>([]);
  const [loading, setLoading] = useState(false);

  const search = useCallback(async (query: string, filterType: string) => {
    setLoading(true);
    try {
      const res = await api.get(`/v1/sense/catalog?q=${encodeURIComponent(query)}&type=${filterType}`);
      if (res.ok) {
        const data = await res.json();
        setTables(data.tables ?? []);
        setColumns(data.columns ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { search(q, type); }, [q, type]);

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center gap-2 text-sm text-muted-foreground mb-6">
        <Link href="/sense" className="hover:text-foreground flex items-center gap-1">
          <ArrowLeft className="h-3.5 w-3.5" />
          Sense
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">Data Catalog</span>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-1">Data Catalog</h1>
        <p className="text-muted-foreground text-sm">Search across all tables and columns in your Sense projects</p>
      </div>

      {/* Search + filter */}
      <div className="flex gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search tables, columns, descriptions…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full pl-9 pr-4 py-2 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex gap-1">
          {(['all', 'table', 'column'] as const).map((t) => (
            <Button
              key={t}
              size="sm"
              variant={type === t ? 'default' : 'outline'}
              onClick={() => setType(t)}
              className="capitalize"
            >
              {t}
            </Button>
          ))}
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          <Search className="h-5 w-5 animate-pulse mr-2" />
          Searching…
        </div>
      )}

      {!loading && (
        <div className="space-y-6">
          {/* Tables */}
          {tables.length > 0 && type !== 'column' && (
            <div>
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2">
                <Database className="h-4 w-4" />
                Tables ({tables.length})
              </h2>
              <div className="space-y-2">
                {tables.map((table) => (
                  <div key={table.id} className="rounded-lg border bg-card p-4 flex items-start justify-between hover:border-primary/40 transition-colors">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-semibold text-sm">{table.display_name || table.name}</span>
                        <Badge variant="outline" className="text-xs">{table.record_count?.toLocaleString() ?? 0} records</Badge>
                      </div>
                      {table.description && (
                        <p className="text-xs text-muted-foreground mb-1">{table.description}</p>
                      )}
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{table.project_name}</span>
                        <span>·</span>
                        <span>{table.connector_name}</span>
                      </div>
                    </div>
                    <Link href={`/sense/projects/${table.project_id}?tab=data`}>
                      <Button size="sm" variant="ghost">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Columns */}
          {columns.length > 0 && type !== 'table' && (
            <div>
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3 flex items-center gap-2">
                <Columns className="h-4 w-4" />
                Columns ({columns.length})
              </h2>
              <div className="rounded-lg border divide-y">
                {columns.map((col, i) => (
                  <div key={i} className="flex items-start justify-between px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2 mb-0.5">
                        <span className="font-medium text-sm font-mono">{col.name}</span>
                        <Badge variant="outline" className="text-[10px] py-0">{col.data_type}</Badge>
                        <span className="text-xs text-muted-foreground">in {col.table_name}</span>
                      </div>
                      {col.description && (
                        <p className="text-xs text-muted-foreground">{col.description}</p>
                      )}
                      <p className="text-xs text-muted-foreground/70 mt-0.5">{col.project_name}</p>
                    </div>
                    <Link href={`/sense/projects/${col.project_id}?tab=data`}>
                      <Button size="sm" variant="ghost">
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!loading && !tables.length && !columns.length && q && (
            <div className="text-center py-12 text-muted-foreground">
              <Search className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="font-medium">No results for "{q}"</p>
              <p className="text-sm mt-1">Try a different search term or filter</p>
            </div>
          )}

          {!loading && !tables.length && !columns.length && !q && (
            <div className="text-center py-12 text-muted-foreground">
              <Database className="h-8 w-8 mx-auto mb-2 opacity-30" />
              <p className="font-medium">No data yet</p>
              <p className="text-sm mt-1">Create a Sense project and sync data to populate the catalog</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
