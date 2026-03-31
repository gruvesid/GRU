'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  BookOpen, Plus, Trash2, Edit2, Search, Tag, CheckCircle2,
  Clock, FolderOpen, FileText, X, Save, ChevronRight, Loader2, Globe,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

// ── Types ─────────────────────────────────────────────────────────────────────

interface Collection {
  id: string;
  name: string;
  slug: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
}

interface Article {
  id: string;
  collectionId: string;
  title: string;
  slug: string;
  content?: string;
  contentMd?: string;
  tags: string[];
  status: 'draft' | 'published';
  vectorIndexed: boolean;
  createdAt: string;
  updatedAt: string;
}

// ── API helpers ───────────────────────────────────────────────────────────────

async function api(path: string, opts?: RequestInit) {
  const res = await fetch(`/api-backend${path}`, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ── Article Editor Modal ──────────────────────────────────────────────────────

function ArticleModal({
  article,
  collectionId,
  onClose,
  onSaved,
}: {
  article: Article | null;
  collectionId: string;
  onClose: () => void;
  onSaved: (a: Article) => void;
}) {
  const [title, setTitle] = useState(article?.title ?? '');
  const [content, setContent] = useState(article?.contentMd ?? article?.content ?? '');
  const [tagsRaw, setTagsRaw] = useState((article?.tags ?? []).join(', '));
  const [status, setStatus] = useState<'draft' | 'published'>(article?.status ?? 'draft');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!title.trim()) { toast.error('Title is required'); return; }
    setSaving(true);
    try {
      const body = {
        title: title.trim(),
        content_md: content,
        content,
        tags: tagsRaw.split(',').map(t => t.trim()).filter(Boolean),
        status,
        collectionId,
      };
      let saved: Article;
      if (article) {
        const res = await api(`/knowledge/articles/${article.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        saved = res.article ?? res;
      } else {
        const res = await api('/knowledge/articles', { method: 'POST', body: JSON.stringify(body) });
        saved = res.article ?? res;
      }
      toast.success(article ? 'Article updated' : 'Article created');
      onSaved(saved);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-card border border-border rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <FileText className="h-4 w-4 text-muted-foreground" />
            {article ? 'Edit Article' : 'New Article'}
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">TITLE</label>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Article title…" className="text-sm" />
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">CONTENT (Markdown)</label>
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder="Write your content here…"
              rows={14}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono resize-y focus:outline-none focus:ring-1 focus:ring-ring placeholder:text-muted-foreground"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">TAGS (comma separated)</label>
              <Input value={tagsRaw} onChange={e => setTagsRaw(e.target.value)} placeholder="tag1, tag2…" className="text-sm" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1.5 block">STATUS</label>
              <div className="flex gap-2">
                {(['draft', 'published'] as const).map(s => (
                  <button
                    key={s}
                    onClick={() => setStatus(s)}
                    className={cn(
                      'flex-1 py-2 text-xs font-medium rounded-md border transition-all',
                      status === s
                        ? s === 'published'
                          ? 'bg-green-500/15 border-green-500/40 text-green-400'
                          : 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                        : 'border-border text-muted-foreground hover:border-muted-foreground'
                    )}
                  >
                    {s === 'published' ? '✓ Published' : '○ Draft'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-border shrink-0">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving}>
            {saving ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : <Save className="h-4 w-4 mr-1" />}
            Save
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Collection Form ───────────────────────────────────────────────────────────

function CollectionForm({ onCreated }: { onCreated: (c: Collection) => void }) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const res = await api('/knowledge/collections', { method: 'POST', body: JSON.stringify({ name: name.trim(), description: desc.trim() || undefined }) });
      toast.success('Collection created');
      onCreated(res.collection ?? res);
      setName('');
      setDesc('');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-3 border border-border rounded-lg bg-muted/30 space-y-2">
      <Input value={name} onChange={e => setName(e.target.value)} placeholder="Collection name…" className="text-sm h-8" onKeyDown={e => e.key === 'Enter' && save()} />
      <Input value={desc} onChange={e => setDesc(e.target.value)} placeholder="Description (optional)" className="text-sm h-8" />
      <Button size="sm" className="w-full h-7 text-xs" onClick={save} disabled={saving || !name.trim()}>
        {saving ? <Loader2 className="h-3 w-3 animate-spin mr-1" /> : <Plus className="h-3 w-3 mr-1" />} Create
      </Button>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function KnowledgePage() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [selectedCol, setSelectedCol] = useState<Collection | null>(null);
  const [articles, setArticles] = useState<Article[]>([]);
  const [search, setSearch] = useState('');
  const [loadingCols, setLoadingCols] = useState(true);
  const [loadingArts, setLoadingArts] = useState(false);
  const [showNewCol, setShowNewCol] = useState(false);
  const [editArticle, setEditArticle] = useState<Article | null | 'new'>('new' as any);
  const [articleModal, setArticleModal] = useState<{ article: Article | null } | null>(null);
  const [deletingCol, setDeletingCol] = useState<string | null>(null);
  const [deletingArt, setDeletingArt] = useState<string | null>(null);

  // Load collections
  useEffect(() => {
    api('/knowledge/collections').then(d => {
      setCollections(d.collections ?? []);
      if (d.collections?.length > 0) setSelectedCol(d.collections[0]);
    }).catch(() => {}).finally(() => setLoadingCols(false));
  }, []);

  // Load articles for selected collection
  useEffect(() => {
    if (!selectedCol) return;
    setLoadingArts(true);
    api(`/knowledge/articles?collectionId=${selectedCol.id}`)
      .then(d => setArticles(d.articles ?? []))
      .catch(() => setArticles([]))
      .finally(() => setLoadingArts(false));
  }, [selectedCol]);

  const deleteCollection = async (col: Collection) => {
    if (!confirm(`Delete "${col.name}"? All articles will be removed.`)) return;
    setDeletingCol(col.id);
    try {
      await api(`/knowledge/collections/${col.id}`, { method: 'DELETE' });
      const next = collections.filter(c => c.id !== col.id);
      setCollections(next);
      if (selectedCol?.id === col.id) setSelectedCol(next[0] ?? null);
      toast.success('Collection deleted');
    } catch (e: any) { toast.error(e.message); }
    finally { setDeletingCol(null); }
  };

  const deleteArticle = async (art: Article) => {
    if (!confirm(`Delete "${art.title}"?`)) return;
    setDeletingArt(art.id);
    try {
      await api(`/knowledge/articles/${art.id}`, { method: 'DELETE' });
      setArticles(a => a.filter(x => x.id !== art.id));
      toast.success('Article deleted');
    } catch (e: any) { toast.error(e.message); }
    finally { setDeletingArt(null); }
  };

  const onArticleSaved = (saved: Article) => {
    setArticles(prev => {
      const idx = prev.findIndex(a => a.id === saved.id);
      if (idx >= 0) { const n = [...prev]; n[idx] = saved; return n; }
      return [saved, ...prev];
    });
    setArticleModal(null);
  };

  const filteredArticles = articles.filter(a =>
    !search || a.title.toLowerCase().includes(search.toLowerCase()) ||
    a.tags.some(t => t.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="flex h-full">
      {/* Collections sidebar */}
      <aside className="w-64 shrink-0 border-r border-border flex flex-col bg-muted/20">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-semibold">Knowledge Base</span>
          </div>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setShowNewCol(v => !v)}>
            <Plus className="h-3.5 w-3.5" />
          </Button>
        </div>

        {showNewCol && (
          <div className="p-3 border-b border-border">
            <CollectionForm onCreated={col => {
              setCollections(c => [...c, col]);
              setSelectedCol(col);
              setShowNewCol(false);
            }} />
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {loadingCols ? (
            <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : collections.length === 0 ? (
            <div className="text-center py-8 text-xs text-muted-foreground">No collections yet.<br />Create one above.</div>
          ) : (
            collections.map(col => (
              <div
                key={col.id}
                className={cn(
                  'group flex items-center gap-2 px-2.5 py-2 rounded-md cursor-pointer text-sm transition-colors',
                  selectedCol?.id === col.id
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
                onClick={() => setSelectedCol(col)}
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 truncate">{col.name}</span>
                <button
                  onClick={e => { e.stopPropagation(); deleteCollection(col); }}
                  className="opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive/80 transition-opacity"
                  disabled={deletingCol === col.id}
                >
                  {deletingCol === col.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Articles panel */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="flex items-center gap-3 px-5 py-3 border-b border-border shrink-0">
          {selectedCol ? (
            <>
              <div className="flex items-center gap-1.5 text-muted-foreground text-xs">
                <FolderOpen className="h-3.5 w-3.5" />
                <span>{selectedCol.name}</span>
                <ChevronRight className="h-3 w-3" />
                <span className="text-foreground font-medium">{articles.length} articles</span>
              </div>
              <div className="relative flex-1 max-w-xs">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search articles…"
                  className="pl-8 h-8 text-sm"
                />
              </div>
              <Button size="sm" className="ml-auto h-8 gap-1.5 text-xs" onClick={() => setArticleModal({ article: null })}>
                <Plus className="h-3.5 w-3.5" /> New Article
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Select or create a collection to get started.</p>
          )}
        </div>

        {/* Articles list */}
        <div className="flex-1 overflow-y-auto p-5">
          {!selectedCol ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
              <BookOpen className="h-10 w-10 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">No collection selected</p>
              <p className="text-xs text-muted-foreground/60">Create a collection in the sidebar to start adding articles.</p>
            </div>
          ) : loadingArts ? (
            <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
          ) : filteredArticles.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
              <FileText className="h-10 w-10 text-muted-foreground/30" />
              <p className="text-sm text-muted-foreground">{search ? 'No articles match your search' : 'No articles yet'}</p>
              {!search && (
                <Button size="sm" variant="outline" onClick={() => setArticleModal({ article: null })}>
                  <Plus className="h-3.5 w-3.5 mr-1" /> Create first article
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-3">
              {filteredArticles.map(art => (
                <div key={art.id} className="group flex items-start gap-4 p-4 rounded-lg border border-border bg-card hover:border-muted-foreground/30 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium truncate">{art.title}</span>
                      <span className={cn(
                        'shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full',
                        art.status === 'published'
                          ? 'bg-green-500/15 text-green-400'
                          : 'bg-amber-500/15 text-amber-400'
                      )}>
                        {art.status === 'published' ? '✓ Published' : '○ Draft'}
                      </span>
                      {art.vectorIndexed && (
                        <span className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-blue-500/15 text-blue-400">
                          🔍 Indexed
                        </span>
                      )}
                    </div>

                    {art.tags.length > 0 && (
                      <div className="flex items-center gap-1 flex-wrap mb-1.5">
                        {art.tags.map(t => (
                          <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground">{t}</span>
                        ))}
                      </div>
                    )}

                    <p className="text-[11px] text-muted-foreground">
                      Updated {new Date(art.updatedAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setArticleModal({ article: art })}>
                      <Edit2 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      onClick={() => deleteArticle(art)}
                      disabled={deletingArt === art.id}
                    >
                      {deletingArt === art.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Article modal */}
      {articleModal && selectedCol && (
        <ArticleModal
          article={articleModal.article}
          collectionId={selectedCol.id}
          onClose={() => setArticleModal(null)}
          onSaved={onArticleSaved}
        />
      )}
    </div>
  );
}
