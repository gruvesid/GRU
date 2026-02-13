# Phase 2: Frontend Development

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 2 - Frontend Development |
| Version | 1.0 |
| Prerequisites | Phase 1 - Authentication |
| Estimated Time | 3-4 days |

---

## 1. Overview

This phase implements:
- Dashboard with org management
- Salesforce connection flow (OAuth with custom credentials)
- Chat interface with AI assistant
- Migration reports and code viewer
- Responsive design

---

## 2. Page Structure

```
apps/web/src/app/
├── (auth)/
│   ├── login/
│   │   └── page.tsx           # Login page (Phase 1)
│   └── layout.tsx             # Auth layout (no sidebar)
│
├── (app)/
│   ├── dashboard/
│   │   └── page.tsx           # Main dashboard
│   ├── orgs/
│   │   ├── page.tsx           # List connected orgs
│   │   ├── connect/
│   │   │   └── page.tsx       # Connect new org
│   │   └── [orgId]/
│   │       ├── page.tsx       # Org details
│   │       ├── chat/
│   │       │   └── page.tsx   # Chat interface
│   │       └── migration/
│   │           └── page.tsx   # Migration plan
│   ├── settings/
│   │   └── page.tsx           # User settings
│   └── layout.tsx             # App layout (with sidebar)
│
├── api/
│   └── auth/
│       └── [...nextauth]/
│           └── route.ts       # NextAuth API
│
├── layout.tsx                 # Root layout
└── page.tsx                   # Landing/redirect
```

---

## 3. App Layout with Sidebar

Create `apps/web/src/app/(app)/layout.tsx`:

```typescript
'use client';

import { useSession, signOut } from 'next-auth/react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import {
  LayoutDashboard,
  Database,
  MessageSquare,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Plus,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Salesforce Orgs', href: '/orgs', icon: Database },
  { name: 'Settings', href: '/settings', icon: Settings },
];

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  if (!session) {
    router.push('/login');
    return null;
  }

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900">
      {/* Sidebar */}
      <aside
        className={cn(
          'flex flex-col bg-white dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 transition-all duration-300',
          sidebarCollapsed ? 'w-16' : 'w-64'
        )}
      >
        {/* Logo */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-gray-200 dark:border-gray-700">
          {!sidebarCollapsed && (
            <Link href="/dashboard" className="flex items-center space-x-2">
              <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">SF</span>
              </div>
              <span className="font-semibold text-gray-900 dark:text-white">
                SF2D365
              </span>
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="ml-auto"
          >
            {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </Button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-2">
          {navigation.map((item) => {
            const isActive = pathname.startsWith(item.href);
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  'flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-primary text-white'
                    : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'
                )}
              >
                <item.icon size={20} />
                {!sidebarCollapsed && <span className="ml-3">{item.name}</span>}
              </Link>
            );
          })}
          
          {/* Connect New Org Button */}
          <Link
            href="/orgs/connect"
            className={cn(
              'flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors',
              'text-primary border border-primary hover:bg-primary hover:text-white'
            )}
          >
            <Plus size={20} />
            {!sidebarCollapsed && <span className="ml-3">Connect Org</span>}
          </Link>
        </nav>

        {/* User Menu */}
        <div className="p-4 border-t border-gray-200 dark:border-gray-700">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                className={cn(
                  'w-full justify-start',
                  sidebarCollapsed && 'justify-center px-2'
                )}
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={session.user?.image || ''} />
                  <AvatarFallback>
                    {session.user?.name?.[0] || 'U'}
                  </AvatarFallback>
                </Avatar>
                {!sidebarCollapsed && (
                  <div className="ml-3 text-left">
                    <p className="text-sm font-medium truncate max-w-[140px]">
                      {session.user?.name}
                    </p>
                    <p className="text-xs text-gray-500 truncate max-w-[140px]">
                      {session.user?.email}
                    </p>
                  </div>
                )}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <User className="mr-2 h-4 w-4" />
                  Profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => signOut({ callbackUrl: '/login' })}
                className="text-red-600"
              >
                <LogOut className="mr-2 h-4 w-4" />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
}
```

---

## 4. Dashboard Page

Create `apps/web/src/app/(app)/dashboard/page.tsx`:

```typescript
'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Database, MessageSquare, FileCode, Plus, ArrowRight } from 'lucide-react';

interface OrgSummary {
  id: string;
  orgName: string;
  connectionStatus: string;
  metadataStatus: string;
  lastSyncAt: string | null;
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const [orgs, setOrgs] = useState<OrgSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchOrgs() {
      try {
        const res = await fetch('/api/orgs');
        const data = await res.json();
        setOrgs(data.orgs || []);
      } catch (error) {
        console.error('Failed to fetch orgs:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchOrgs();
  }, []);

  const getStatusBadge = (status: string) => {
    const variants: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
      connected: 'default',
      completed: 'default',
      pending: 'secondary',
      extracting: 'secondary',
      error: 'destructive',
    };
    return <Badge variant={variants[status] || 'outline'}>{status}</Badge>;
  };

  return (
    <div className="p-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
          Welcome back, {session?.user?.name?.split(' ')[0]}!
        </h1>
        <p className="mt-2 text-gray-600 dark:text-gray-400">
          Manage your Salesforce to Dynamics 365 migrations
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Connected Orgs</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{orgs.length}</div>
            <p className="text-xs text-muted-foreground">
              {orgs.filter(o => o.connectionStatus === 'connected').length} active
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Chat Sessions</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">-</div>
            <p className="text-xs text-muted-foreground">Across all orgs</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Code Migrations</CardTitle>
            <FileCode className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">-</div>
            <p className="text-xs text-muted-foreground">Apex to C# conversions</p>
          </CardContent>
        </Card>
      </div>

      {/* Connected Orgs */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Your Salesforce Orgs</CardTitle>
            <CardDescription>
              Connect and analyze Salesforce orgs for migration
            </CardDescription>
          </div>
          <Button asChild>
            <Link href="/orgs/connect">
              <Plus className="mr-2 h-4 w-4" />
              Connect Org
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
          ) : orgs.length === 0 ? (
            <div className="text-center py-8">
              <Database className="mx-auto h-12 w-12 text-gray-400" />
              <h3 className="mt-4 text-lg font-medium text-gray-900 dark:text-white">
                No orgs connected
              </h3>
              <p className="mt-2 text-gray-500">
                Connect your first Salesforce org to get started
              </p>
              <Button asChild className="mt-4">
                <Link href="/orgs/connect">
                  <Plus className="mr-2 h-4 w-4" />
                  Connect Salesforce Org
                </Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              {orgs.map((org) => (
                <div
                  key={org.id}
                  className="flex items-center justify-between p-4 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                >
                  <div className="flex items-center space-x-4">
                    <div className="w-10 h-10 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center">
                      <Database className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div>
                      <h4 className="font-medium text-gray-900 dark:text-white">
                        {org.orgName}
                      </h4>
                      <div className="flex items-center space-x-2 mt-1">
                        {getStatusBadge(org.connectionStatus)}
                        {org.metadataStatus && getStatusBadge(org.metadataStatus)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link href={`/orgs/${org.id}/chat`}>
                        <MessageSquare className="mr-2 h-4 w-4" />
                        Chat
                      </Link>
                    </Button>
                    <Button variant="ghost" size="icon" asChild>
                      <Link href={`/orgs/${org.id}`}>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
```

---

## 5. Connect Salesforce Org Page

Create `apps/web/src/app/(app)/orgs/connect/page.tsx`:

```typescript
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Info, ExternalLink, Loader2 } from 'lucide-react';
import Link from 'next/link';

export default function ConnectOrgPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [environment, setEnvironment] = useState<'production' | 'sandbox'>('production');
  
  const [formData, setFormData] = useState({
    clientId: '',
    clientSecret: '',
    customDomain: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/orgs/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          environment,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to connect');
      }

      // Redirect to Salesforce OAuth
      if (data.authUrl) {
        window.location.href = data.authUrl;
      } else {
        router.push('/orgs');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-2xl mx-auto">
      {/* Back Button */}
      <Button variant="ghost" asChild className="mb-6">
        <Link href="/orgs">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Orgs
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Connect Salesforce Org</CardTitle>
          <CardDescription>
            Enter your Connected App credentials to connect your Salesforce org
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Instructions */}
          <Alert className="mb-6">
            <Info className="h-4 w-4" />
            <AlertDescription>
              You need to create a Connected App in Salesforce first.{' '}
              <a
                href="https://help.salesforce.com/s/articleView?id=sf.connected_app_create.htm"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline inline-flex items-center"
              >
                Learn how <ExternalLink className="ml-1 h-3 w-3" />
              </a>
            </AlertDescription>
          </Alert>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Environment Selection */}
            <div className="space-y-2">
              <Label>Environment</Label>
              <Tabs value={environment} onValueChange={(v) => setEnvironment(v as any)}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="production">Production</TabsTrigger>
                  <TabsTrigger value="sandbox">Sandbox</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            {/* Client ID */}
            <div className="space-y-2">
              <Label htmlFor="clientId">Consumer Key (Client ID)</Label>
              <Input
                id="clientId"
                type="text"
                placeholder="3MVG9..."
                value={formData.clientId}
                onChange={(e) => setFormData({ ...formData, clientId: e.target.value })}
                required
              />
              <p className="text-xs text-muted-foreground">
                Found in Connected App settings under "Consumer Key"
              </p>
            </div>

            {/* Client Secret */}
            <div className="space-y-2">
              <Label htmlFor="clientSecret">Consumer Secret</Label>
              <Input
                id="clientSecret"
                type="password"
                placeholder="Enter your consumer secret"
                value={formData.clientSecret}
                onChange={(e) => setFormData({ ...formData, clientSecret: e.target.value })}
                required
              />
              <p className="text-xs text-muted-foreground">
                Found in Connected App settings under "Consumer Secret"
              </p>
            </div>

            {/* Custom Domain (Optional) */}
            <div className="space-y-2">
              <Label htmlFor="customDomain">Custom Domain (Optional)</Label>
              <Input
                id="customDomain"
                type="text"
                placeholder="mycompany.my.salesforce.com"
                value={formData.customDomain}
                onChange={(e) => setFormData({ ...formData, customDomain: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Only needed if you have a custom Salesforce domain
              </p>
            </div>

            {/* Error Message */}
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {/* Submit Button */}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Connecting...
                </>
              ) : (
                'Connect to Salesforce'
              )}
            </Button>
          </form>

          {/* Setup Instructions */}
          <div className="mt-8 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <h4 className="font-medium mb-3">Connected App Setup Requirements:</h4>
            <ul className="text-sm text-muted-foreground space-y-2">
              <li>✓ Enable OAuth Settings</li>
              <li>✓ Callback URL: <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">
                {process.env.NEXT_PUBLIC_APP_URL}/api/auth/salesforce/callback
              </code></li>
              <li>✓ Selected OAuth Scopes:
                <ul className="ml-4 mt-1">
                  <li>• Full access (full)</li>
                  <li>• Perform requests at any time (refresh_token)</li>
                  <li>• Access unique user identifiers (openid)</li>
                </ul>
              </li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

---

## 6. Chat Interface

Create `apps/web/src/app/(app)/orgs/[orgId]/chat/page.tsx`:

```typescript
'use client';

import { useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Send, Square, Bot, User, Copy, Check, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: string[];
  isStreaming?: boolean;
}

export default function ChatPage() {
  const params = useParams();
  const orgId = params.orgId as string;
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [abortController, setAbortController] = useState<AbortController | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setIsLoading(true);

    // Add user message
    const userMsgId = crypto.randomUUID();
    setMessages(prev => [...prev, {
      id: userMsgId,
      role: 'user',
      content: userMessage,
    }]);

    // Add placeholder for assistant
    const assistantMsgId = crypto.randomUUID();
    setMessages(prev => [...prev, {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      isStreaming: true,
    }]);

    const controller = new AbortController();
    setAbortController(controller);

    try {
      const res = await fetch(`/api/orgs/${orgId}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMessage,
          sessionId,
        }),
        signal: controller.signal,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to get response');
      }

      // Update session ID
      if (data.sessionId) {
        setSessionId(data.sessionId);
      }

      // Update assistant message
      setMessages(prev => prev.map(msg =>
        msg.id === assistantMsgId
          ? { ...msg, content: data.response, sources: data.sources, isStreaming: false }
          : msg
      ));
    } catch (error: any) {
      if (error.name === 'AbortError') {
        setMessages(prev => prev.map(msg =>
          msg.id === assistantMsgId
            ? { ...msg, content: '*Response stopped*', isStreaming: false }
            : msg
        ));
      } else {
        setMessages(prev => prev.map(msg =>
          msg.id === assistantMsgId
            ? { ...msg, content: `Error: ${error.message}`, isStreaming: false }
            : msg
        ));
      }
    } finally {
      setIsLoading(false);
      setAbortController(null);
    }
  };

  const handleStop = () => {
    abortController?.abort();
  };

  const CopyButton = ({ text }: { text: string }) => {
    const [copied, setCopied] = useState(false);
    
    const handleCopy = async () => {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    };

    return (
      <Button variant="ghost" size="icon" onClick={handleCopy} className="h-6 w-6">
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      </Button>
    );
  };

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <div className="border-b px-6 py-4">
        <h1 className="text-xl font-semibold">Migration Assistant</h1>
        <p className="text-sm text-muted-foreground">
          Ask questions about your Salesforce metadata and migration
        </p>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.length === 0 && (
          <div className="text-center py-12">
            <Bot className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">How can I help you?</h3>
            <p className="text-muted-foreground mb-6">
              Ask about your Salesforce metadata or migration to Dynamics 365
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {[
                'How many objects are there?',
                'List all Apex classes',
                'Show me the migration plan',
                'Migrate EmailHandler to C#',
              ].map((query) => (
                <Button
                  key={query}
                  variant="outline"
                  size="sm"
                  onClick={() => setInput(query)}
                >
                  {query}
                </Button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={cn(
              'flex gap-4',
              msg.role === 'user' ? 'justify-end' : 'justify-start'
            )}
          >
            {msg.role === 'assistant' && (
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary text-white">
                  <Bot className="h-4 w-4" />
                </AvatarFallback>
              </Avatar>
            )}
            
            <div
              className={cn(
                'max-w-[80%] rounded-lg p-4',
                msg.role === 'user'
                  ? 'bg-primary text-white'
                  : 'bg-muted'
              )}
            >
              {msg.isStreaming ? (
                <div className="flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm">Thinking...</span>
                </div>
              ) : msg.role === 'assistant' ? (
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      code({ node, className, children, ...props }) {
                        const match = /language-(\w+)/.exec(className || '');
                        const code = String(children).replace(/\n$/, '');
                        
                        if (match) {
                          return (
                            <div className="relative group">
                              <div className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                <CopyButton text={code} />
                              </div>
                              <pre className={className}>
                                <code {...props}>{children}</code>
                              </pre>
                            </div>
                          );
                        }
                        return <code className={className} {...props}>{children}</code>;
                      },
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                </div>
              ) : (
                <p>{msg.content}</p>
              )}
            </div>

            {msg.role === 'user' && (
              <Avatar className="h-8 w-8">
                <AvatarFallback>
                  <User className="h-4 w-4" />
                </AvatarFallback>
              </Avatar>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t p-4">
        <form onSubmit={handleSubmit} className="flex gap-2">
          <Textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your Salesforce metadata..."
            className="min-h-[50px] max-h-[200px] resize-none"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          />
          {isLoading ? (
            <Button type="button" size="icon" onClick={handleStop}>
              <Square className="h-4 w-4" />
            </Button>
          ) : (
            <Button type="submit" size="icon" disabled={!input.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          )}
        </form>
      </div>
    </div>
  );
}
```

---

## 7. API Route Handlers

Create `apps/web/src/app/api/orgs/route.ts`:

```typescript
import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '../auth/[...nextauth]/route';

const API_URL = process.env.API_URL || 'http://localhost:4000';

export async function GET() {
  const session = await getServerSession(authOptions);
  
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const res = await fetch(`${API_URL}/api/users/${session.user.id}/orgs`, {
      headers: {
        'Authorization': `Bearer ${session.accessToken}`,
      },
    });

    const data = await res.json();
    return NextResponse.json(data);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch orgs' }, { status: 500 });
  }
}
```

---

## 8. Checklist

- [ ] App layout with sidebar created
- [ ] Dashboard page with org summary
- [ ] Connect Salesforce org page with form
- [ ] Chat interface with markdown support
- [ ] API route handlers for backend communication
- [ ] Protected route middleware working
- [ ] Responsive design verified
- [ ] Dark mode support

---

## 9. Next Phase

After completing Phase 2:
1. Test all UI components
2. Verify navigation and routing
3. Check responsive design on mobile
4. Proceed to **Phase 3: Backend API**

---

## Document References

| Phase | Document |
|-------|----------|
| Previous | [Phase-1-Authentication-MultiTenancy.md](./Phase-1-Authentication-MultiTenancy.md) |
| Next | [Phase-3-Backend-API.md](./Phase-3-Backend-API.md) |
