'use client';

import { useState, useEffect, useRef } from 'react';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Sparkles, X, Send, Loader2, Trash2, ChevronDown, ChevronRight, Database, Search, BarChart2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { formatCellValue } from '@/lib/format-cell';
import type { ChatPreset, ChatQuickChip } from '@/lib/agent-chat-presets';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  queryType?: 'lookup' | 'aggregate' | 'explore' | string;
  evidence?: any[];
  sqlResult?: any[] | null;
}

interface Props {
  projectId: string;
  projectName: string;
  onClose: () => void;
  // When provided, the chat panel renders Pulse-style preset questions + chips.
  // This keeps the Orbit/Keka agent chat GUI consistent across the app.
  presetQuestions?: ChatPreset[];
  quickChips?: ChatQuickChip[];
}

const QUERY_TYPE_META: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  lookup:    { label: 'LOOKUP',    icon: Search,    color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  aggregate: { label: 'AGGREGATE', icon: BarChart2,  color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  explore:   { label: 'EXPLORE',   icon: Sparkles,   color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300' },
};

function QueryTypeBadge({ queryType }: { queryType: string }) {
  const meta = QUERY_TYPE_META[queryType] ?? QUERY_TYPE_META.explore;
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase tracking-wide ${meta.color}`}>
      <Icon className="h-2.5 w-2.5" />
      {meta.label}
    </span>
  );
}

function EvidenceSection({ evidence }: { evidence: any[] }) {
  const [open, setOpen] = useState(false);
  if (!evidence.length) return null;

  return (
    <div className="mt-2 border-t border-border/50 pt-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
      >
        {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
        <Database className="h-3 w-3" />
        {evidence.length} source{evidence.length !== 1 ? 's' : ''}
      </button>
      {open && (
        <ul className="mt-1.5 space-y-1">
          {evidence.slice(0, 5).map((ev, i) => {
            const text = typeof ev === 'string'
              ? ev
              : ev.table
                ? `${ev.table}${ev.column ? `.${ev.column}` : ''}`
                : JSON.stringify(ev);
            return (
              <li key={i} className="text-[11px] text-muted-foreground bg-muted/40 rounded px-2 py-1 truncate">
                {text}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SqlResultTable({ rows }: { rows: any[] }) {
  if (!rows.length) return null;
  const cols = Object.keys(rows[0]).slice(0, 6);
  return (
    <div className="mt-2 border border-border rounded-lg overflow-hidden">
      <div className="px-2 py-1 bg-muted/40 border-b flex items-center gap-1.5">
        <Database className="h-3 w-3 text-muted-foreground" />
        <span className="text-[11px] text-muted-foreground font-medium">Query result · {rows.length} row{rows.length !== 1 ? 's' : ''}</span>
      </div>
      <div className="overflow-x-auto max-h-40">
        <table className="w-full text-xs">
          <thead className="bg-muted/20 sticky top-0">
            <tr>
              {cols.map((c) => (
                <th key={c} className="text-left px-2 py-1.5 font-medium text-muted-foreground whitespace-nowrap">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 10).map((row, i) => (
              <tr key={i} className="border-t">
                {cols.map((c) => (
                  <td key={c} className="px-2 py-1 text-muted-foreground whitespace-nowrap max-w-[120px] truncate">
                    {formatCellValue(row[c])}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SenseChatPanel({ projectId, projectName, onClose, presetQuestions: presetQuestionsProp, quickChips: quickChipsProp }: Props) {
  const api = useApi();
  // Default to backend-generated suggestions when no presets/chips are provided.
  const presetQuestions = presetQuestionsProp ?? [];
  const quickChips = quickChipsProp ?? [];
  const [messages, setMessages] = useState<Message[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const s = localStorage.getItem(`sense_chat_${projectId}`);
      return s ? JSON.parse(s) : [];
    } catch {
      return [];
    }
  });
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load suggested questions when chat is empty
  useEffect(() => {
    if (messages.length > 0) return;
    // If we have preset questions, we don't need API suggestions.
    if (presetQuestions?.length) return;
    api.get(`/v1/sense/projects/${projectId}/chat/suggestions`)
      .then((r) => r.json())
      .then((d) => setSuggestions(d.questions ?? []))
      .catch(() => {});
  }, [projectId, presetQuestions, api, messages.length]);

  // Persist messages to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(`sense_chat_${projectId}`, JSON.stringify(messages.slice(-30)));
    } catch {}
  }, [messages, projectId]);

  // Auto-scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (text = inputValue) => {
    if (!text.trim() || loading) return;
    const userMsg: Message = { role: 'user', content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setLoading(true);

    try {
      const res = await api.post(`/v1/sense/projects/${projectId}/chat`, {
        question: text,
        history: messages.slice(-6).map(({ role, content }) => ({ role, content })),
      });
      const data = await res.json();
      const assistantMsg: Message = {
        role: 'assistant',
        content: data.answer || 'I could not find an answer to that question.',
        queryType: data.queryType ?? 'explore',
        evidence: Array.isArray(data.evidence) ? data.evidence : [],
        sqlResult: Array.isArray(data.sqlResult) ? data.sqlResult : null,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Sorry — I had trouble answering that. Please try again.' },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleClear = () => {
    setMessages([]);
    setSuggestions([]);
    try { localStorage.removeItem(`sense_chat_${projectId}`); } catch {}
    api.get(`/v1/sense/projects/${projectId}/chat/suggestions`)
      .then((r) => r.json())
      .then((d) => setSuggestions(d.questions ?? []))
      .catch(() => {});
  };

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-xl bg-background border-l shadow-2xl flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-muted/30 shrink-0">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-500" />
          <div className="min-w-0">
            <p className="font-semibold text-sm">AI Chat</p>
            <p className="text-xs text-muted-foreground truncate">{projectName} · Ask about your data</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {messages.length > 0 && (
            <Button size="icon" variant="ghost" onClick={handleClear} title="Clear chat">
              <Trash2 className="h-4 w-4 text-muted-foreground" />
            </Button>
          )}
          <Button size="icon" variant="ghost" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Preset questions (shown when chat is empty) */}
        {messages.length === 0 && (presetQuestions?.length || suggestions.length > 0) && (
          <div className="text-center py-8">
            <div className="mx-auto max-w-md text-left space-y-3">
              {presetQuestions?.length ? (
                <>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground font-medium">
                    <Sparkles className="h-4 w-4 text-primary/50" />
                    Click a question below
                  </div>
                  <div className="space-y-1.5">
                    {presetQuestions.map(({ icon, label, q }) => (
                      <button
                        key={q}
                        onClick={() => handleSend(q)}
                        className="flex items-center gap-2 w-full text-xs text-left px-3 py-2 rounded-lg border border-input hover:bg-muted hover:border-primary/30 transition-colors"
                      >
                        <span className="text-base leading-none">{icon}</span>
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground font-medium">Suggested questions:</p>
                  {suggestions.map((q, i) => (
                    <button
                      key={i}
                      onClick={() => handleSend(q)}
                      className="w-full text-left text-sm px-3 py-2 rounded-lg border hover:bg-muted/50 transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Fallback empty state (only when presets are empty and suggestions haven't loaded) */}
        {messages.length === 0 && (!presetQuestions?.length && suggestions.length === 0) && (
          <div className="flex flex-col items-center justify-center h-full text-center gap-3 py-12">
            <Sparkles className="h-10 w-10 text-violet-300" />
            <div>
              <p className="font-medium text-sm">Ask anything about your data</p>
              <p className="text-xs text-muted-foreground mt-1">
                Try: "How many records are in total?" or "What columns does the data have?"
              </p>
            </div>
          </div>
        )}

        {/* Message list */}
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                msg.role === 'user'
                  ? 'bg-primary text-primary-foreground rounded-br-sm'
                  : 'bg-muted rounded-bl-sm'
              }`}
            >
              {msg.role === 'user' ? (
                <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
              ) : (
                <>
                  {/* Query type badge */}
                  {msg.queryType && (
                    <div className="mb-1.5">
                      <QueryTypeBadge queryType={msg.queryType} />
                    </div>
                  )}

                  {/* Answer text (markdown) */}
                  <div className="prose prose-sm dark:prose-invert max-w-none leading-relaxed
                    [&>p]:my-1 [&>ul]:my-1 [&>ol]:my-1 [&>li]:my-0.5
                    [&>pre]:my-2 [&>pre]:rounded [&>pre]:p-2 [&>pre]:bg-background/60
                    [&>code]:bg-background/60 [&>code]:px-1 [&>code]:rounded
                    [&_table]:w-full [&_table]:text-xs [&_table]:my-2 [&_table]:border-collapse
                    [&_th]:text-left [&_th]:px-2 [&_th]:py-1 [&_th]:border [&_th]:bg-muted/30 [&_th]:font-medium
                    [&_td]:px-2 [&_td]:py-1 [&_td]:border [&_td]:align-top
                    [&_tr:hover]:bg-muted/10 [&_blockquote]:border-l-2 [&_blockquote]:border-muted-foreground/30 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-muted-foreground">
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  </div>

                  {/* SQL result table */}
                  {msg.sqlResult && msg.sqlResult.length > 0 && (
                    <SqlResultTable rows={msg.sqlResult} />
                  )}

                  {/* Evidence sources */}
                  {msg.evidence && msg.evidence.length > 0 && (
                    <EvidenceSection evidence={msg.evidence} />
                  )}
                </>
              )}
            </div>
          </div>
        ))}

        {/* Loading indicator */}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-2xl rounded-bl-sm px-4 py-3">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t bg-muted/20 shrink-0">
        {/* Quick chips — always visible */}
        {quickChips?.length > 0 && (
          <div className="flex gap-1.5 flex-wrap mb-2">
            {quickChips.map(({ label, q }) => (
              <button
                key={q}
                onClick={() => handleSend(q)}
                disabled={loading}
                className="text-xs px-2.5 py-1 rounded-full border border-input bg-muted/50 hover:bg-muted hover:border-primary/40 transition-colors disabled:opacity-50"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSend()}
            placeholder="Ask anything about your data…"
            disabled={loading}
            className="flex-1 rounded-xl border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
          />
          <Button
            size="icon"
            onClick={() => handleSend()}
            disabled={!inputValue.trim() || loading}
            className="shrink-0"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
        <p className="text-xs text-muted-foreground mt-1.5 text-center">
          Answers generated from your connected data
        </p>
      </div>
    </div>
  );
}
