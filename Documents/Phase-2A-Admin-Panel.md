# Phase 2A: Admin Panel

## Document Information
| Property | Value |
|----------|-------|
| Document | Phase 2A - Admin Panel |
| Version | 1.0 |
| Prerequisites | Phase 1, Phase 2 |
| Purpose | Admin dashboard, user management, approval workflow |

---

## 1. Overview

This phase implements:
- Admin dashboard with system metrics
- User management (view, edit, suspend, delete)
- User approval workflow for new signups
- Role-based access control (Admin, User)
- Document management (upload D365 docs)
- System settings and configuration

---

## 2. Admin Features

### 2.1 Feature Matrix

| Feature | Description | Priority |
|---------|-------------|----------|
| Dashboard | System metrics, user stats, org counts | High |
| User Management | List, search, edit, suspend users | High |
| Approval Workflow | Approve/reject new user registrations | High |
| Role Management | Assign admin/user roles | High |
| Document Upload | Upload D365 documentation PDFs | Medium |
| System Settings | Configure app settings | Medium |
| Audit Logs | View system activity | Low |

---

## 3. Database Schema Additions

### 3.1 User Roles & Approval Status

```sql
-- Add to users table
ALTER TABLE users ADD COLUMN role VARCHAR(50) DEFAULT 'user';  -- 'admin', 'user'
ALTER TABLE users ADD COLUMN approval_status VARCHAR(50) DEFAULT 'pending';  -- 'pending', 'approved', 'rejected'
ALTER TABLE users ADD COLUMN approved_by UUID REFERENCES users(id);
ALTER TABLE users ADD COLUMN approved_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE users ADD COLUMN rejection_reason TEXT;

-- Create index for filtering
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_approval ON users(approval_status);
```

### 3.2 System Settings Table

```sql
CREATE TABLE system_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    key VARCHAR(100) UNIQUE NOT NULL,
    value JSONB NOT NULL,
    description TEXT,
    updated_by UUID REFERENCES users(id),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert default settings
INSERT INTO system_settings (key, value, description) VALUES
('require_approval', 'true', 'Require admin approval for new users'),
('max_orgs_per_user', '5', 'Maximum Salesforce orgs per user'),
('allowed_domains', '[]', 'Allowed email domains for signup (empty = all)'),
('maintenance_mode', 'false', 'Enable maintenance mode');
```

---

## 4. Page Structure

```
apps/web/src/app/
├── (app)/
│   ├── admin/                      # Admin-only pages
│   │   ├── layout.tsx              # Admin layout with sidebar
│   │   ├── page.tsx                # Admin dashboard
│   │   ├── users/
│   │   │   ├── page.tsx            # User list
│   │   │   ├── [userId]/
│   │   │   │   └── page.tsx        # User details
│   │   │   └── pending/
│   │   │       └── page.tsx        # Pending approvals
│   │   ├── documents/
│   │   │   └── page.tsx            # Document management
│   │   ├── settings/
│   │   │   └── page.tsx            # System settings
│   │   └── logs/
│   │       └── page.tsx            # Audit logs
```

---

## 5. Admin Layout

Create `apps/web/src/app/(app)/admin/layout.tsx`:

```typescript
'use client';

import { useSession } from 'next-auth/react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  FileText,
  Settings,
  ScrollText,
  Shield,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const adminNavigation = [
  { name: 'Dashboard', href: '/admin', icon: LayoutDashboard },
  { name: 'All Users', href: '/admin/users', icon: Users },
  { name: 'Pending Approvals', href: '/admin/users/pending', icon: UserCheck },
  { name: 'Documents', href: '/admin/documents', icon: FileText },
  { name: 'Settings', href: '/admin/settings', icon: Settings },
  { name: 'Audit Logs', href: '/admin/logs', icon: ScrollText },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function checkAdmin() {
      if (status === 'loading') return;
      
      if (!session) {
        router.push('/login');
        return;
      }

      try {
        const res = await fetch('/api/auth/me');
        const data = await res.json();
        
        if (data.role !== 'admin') {
          router.push('/dashboard');
          return;
        }
        
        setIsAdmin(true);
      } catch (error) {
        router.push('/dashboard');
      } finally {
        setLoading(false);
      }
    }
    
    checkAdmin();
  }, [session, status, router]);

  if (loading || !isAdmin) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-100 dark:bg-gray-900">
      {/* Admin Sidebar */}
      <aside className="w-64 bg-gray-900 text-white">
        <div className="p-4 border-b border-gray-800">
          <div className="flex items-center space-x-2">
            <Shield className="h-6 w-6 text-yellow-500" />
            <span className="font-bold text-lg">Admin Panel</span>
          </div>
        </div>
        
        <nav className="p-4 space-y-1">
          {adminNavigation.map((item) => {
            const isActive = pathname === item.href || 
              (item.href !== '/admin' && pathname.startsWith(item.href));
            
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  'flex items-center px-3 py-2 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-yellow-600 text-white'
                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                )}
              >
                <item.icon className="h-5 w-5 mr-3" />
                {item.name}
              </Link>
            );
          })}
        </nav>
        
        <div className="absolute bottom-4 left-4 right-4">
          <Link
            href="/dashboard"
            className="flex items-center px-3 py-2 text-sm text-gray-400 hover:text-white"
          >
            ← Back to App
          </Link>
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

## 6. Admin Dashboard

Create `apps/web/src/app/(app)/admin/page.tsx`:

```typescript
'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Users, Database, MessageSquare, FileCode, UserCheck, Clock } from 'lucide-react';

interface DashboardStats {
  totalUsers: number;
  pendingApprovals: number;
  activeUsers: number;
  totalOrgs: number;
  totalChats: number;
  totalMigrations: number;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentUsers, setRecentUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchStats() {
      try {
        const res = await fetch('/api/admin/stats');
        const data = await res.json();
        setStats(data.stats);
        setRecentUsers(data.recentUsers || []);
      } catch (error) {
        console.error('Failed to fetch stats:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="p-8">
      <h1 className="text-3xl font-bold mb-8">Admin Dashboard</h1>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Total Users</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalUsers || 0}</div>
            <p className="text-xs text-muted-foreground">
              {stats?.activeUsers || 0} active
            </p>
          </CardContent>
        </Card>

        <Card className="border-yellow-500">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Pending Approvals</CardTitle>
            <UserCheck className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">
              {stats?.pendingApprovals || 0}
            </div>
            <p className="text-xs text-muted-foreground">Awaiting review</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Connected Orgs</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalOrgs || 0}</div>
            <p className="text-xs text-muted-foreground">Salesforce orgs</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Chat Sessions</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalChats || 0}</div>
            <p className="text-xs text-muted-foreground">Total conversations</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Code Migrations</CardTitle>
            <FileCode className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.totalMigrations || 0}</div>
            <p className="text-xs text-muted-foreground">Apex to C# conversions</p>
          </CardContent>
        </Card>
      </div>

      {/* Recent Users */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Users</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {recentUsers.length === 0 ? (
              <p className="text-muted-foreground text-center py-4">No users yet</p>
            ) : (
              recentUsers.map((user: any) => (
                <div
                  key={user.id}
                  className="flex items-center justify-between p-3 rounded-lg border"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                      {user.name?.[0] || user.email[0]}
                    </div>
                    <div>
                      <p className="font-medium">{user.name || 'No name'}</p>
                      <p className="text-sm text-muted-foreground">{user.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className={`px-2 py-1 text-xs rounded-full ${
                      user.approval_status === 'approved'
                        ? 'bg-green-100 text-green-700'
                        : user.approval_status === 'pending'
                        ? 'bg-yellow-100 text-yellow-700'
                        : 'bg-red-100 text-red-700'
                    }`}>
                      {user.approval_status}
                    </span>
                    <Clock className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">
                      {new Date(user.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

---

## 7. User Approval Page

Create `apps/web/src/app/(app)/admin/users/pending/page.tsx`:

```typescript
'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Check, X, Clock, Mail } from 'lucide-react';

interface PendingUser {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export default function PendingApprovalsPage() {
  const [users, setUsers] = useState<PendingUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [rejectDialog, setRejectDialog] = useState<{ open: boolean; userId: string | null }>({
    open: false,
    userId: null,
  });
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    fetchPendingUsers();
  }, []);

  async function fetchPendingUsers() {
    try {
      const res = await fetch('/api/admin/users?status=pending');
      const data = await res.json();
      setUsers(data.users || []);
    } catch (error) {
      console.error('Failed to fetch users:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleApprove(userId: string) {
    setProcessingId(userId);
    try {
      const res = await fetch(`/api/admin/users/${userId}/approve`, {
        method: 'POST',
      });
      
      if (res.ok) {
        setUsers(users.filter(u => u.id !== userId));
      }
    } catch (error) {
      console.error('Failed to approve user:', error);
    } finally {
      setProcessingId(null);
    }
  }

  async function handleReject() {
    if (!rejectDialog.userId) return;
    
    setProcessingId(rejectDialog.userId);
    try {
      const res = await fetch(`/api/admin/users/${rejectDialog.userId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason }),
      });
      
      if (res.ok) {
        setUsers(users.filter(u => u.id !== rejectDialog.userId));
        setRejectDialog({ open: false, userId: null });
        setRejectReason('');
      }
    } catch (error) {
      console.error('Failed to reject user:', error);
    } finally {
      setProcessingId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">Pending Approvals</h1>
          <p className="text-muted-foreground">
            {users.length} user{users.length !== 1 ? 's' : ''} awaiting approval
          </p>
        </div>
      </div>

      {users.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Check className="h-12 w-12 text-green-500 mb-4" />
            <h3 className="text-lg font-medium">All caught up!</h3>
            <p className="text-muted-foreground">No pending approvals</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {users.map((user) => (
            <Card key={user.id}>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <div className="w-12 h-12 rounded-full bg-yellow-100 flex items-center justify-center">
                      <span className="text-yellow-700 font-medium text-lg">
                        {user.name?.[0] || user.email[0]}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-medium text-lg">{user.name || 'No name provided'}</h3>
                      <div className="flex items-center text-muted-foreground">
                        <Mail className="h-4 w-4 mr-1" />
                        {user.email}
                      </div>
                      <div className="flex items-center text-sm text-muted-foreground mt-1">
                        <Clock className="h-3 w-3 mr-1" />
                        Registered {new Date(user.created_at).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-2">
                    <Button
                      variant="outline"
                      className="text-red-600 border-red-600 hover:bg-red-50"
                      onClick={() => setRejectDialog({ open: true, userId: user.id })}
                      disabled={processingId === user.id}
                    >
                      <X className="h-4 w-4 mr-1" />
                      Reject
                    </Button>
                    <Button
                      className="bg-green-600 hover:bg-green-700"
                      onClick={() => handleApprove(user.id)}
                      disabled={processingId === user.id}
                    >
                      <Check className="h-4 w-4 mr-1" />
                      Approve
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Reject Dialog */}
      <Dialog open={rejectDialog.open} onOpenChange={(open) => setRejectDialog({ open, userId: null })}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject User</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejection. This will be sent to the user.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Reason for rejection..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            rows={4}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialog({ open: false, userId: null })}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleReject} disabled={!rejectReason.trim()}>
              Reject User
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
```

---

## 8. User Management Page

Create `apps/web/src/app/(app)/admin/users/page.tsx`:

```typescript
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Search, MoreHorizontal, Shield, User as UserIcon } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface User {
  id: string;
  email: string;
  name: string;
  role: string;
  approval_status: string;
  org_count: number;
  created_at: string;
  last_login_at: string;
}

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    fetchUsers();
  }, [roleFilter, statusFilter]);

  async function fetchUsers() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (roleFilter !== 'all') params.append('role', roleFilter);
      if (statusFilter !== 'all') params.append('status', statusFilter);
      
      const res = await fetch(`/api/admin/users?${params}`);
      const data = await res.json();
      setUsers(data.users || []);
    } catch (error) {
      console.error('Failed to fetch users:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleRoleChange(userId: string, newRole: string) {
    try {
      await fetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      fetchUsers();
    } catch (error) {
      console.error('Failed to update role:', error);
    }
  }

  async function handleSuspend(userId: string) {
    if (!confirm('Are you sure you want to suspend this user?')) return;
    
    try {
      await fetch(`/api/admin/users/${userId}/suspend`, { method: 'POST' });
      fetchUsers();
    } catch (error) {
      console.error('Failed to suspend user:', error);
    }
  }

  const filteredUsers = users.filter(user =>
    user.email.toLowerCase().includes(search.toLowerCase()) ||
    user.name?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-8">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold">User Management</h1>
        <Badge variant="outline">{users.length} total users</Badge>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardContent className="pt-6">
          <div className="flex gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by email or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="user">User</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Users Table */}
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Orgs</TableHead>
              <TableHead>Last Login</TableHead>
              <TableHead className="w-10"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8">
                  Loading...
                </TableCell>
              </TableRow>
            ) : filteredUsers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8">
                  No users found
                </TableCell>
              </TableRow>
            ) : (
              filteredUsers.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        {user.role === 'admin' ? (
                          <Shield className="h-4 w-4 text-yellow-600" />
                        ) : (
                          <UserIcon className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <p className="font-medium">{user.name || 'No name'}</p>
                        <p className="text-sm text-muted-foreground">{user.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.role === 'admin' ? 'default' : 'secondary'}>
                      {user.role}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        user.approval_status === 'approved'
                          ? 'default'
                          : user.approval_status === 'pending'
                          ? 'secondary'
                          : 'destructive'
                      }
                    >
                      {user.approval_status}
                    </Badge>
                  </TableCell>
                  <TableCell>{user.org_count || 0}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {user.last_login_at
                      ? new Date(user.last_login_at).toLocaleDateString()
                      : 'Never'}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link href={`/admin/users/${user.id}`}>View Details</Link>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        {user.role === 'user' ? (
                          <DropdownMenuItem onClick={() => handleRoleChange(user.id, 'admin')}>
                            Make Admin
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onClick={() => handleRoleChange(user.id, 'user')}>
                            Remove Admin
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-red-600"
                          onClick={() => handleSuspend(user.id)}
                        >
                          Suspend User
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
```

---

## 9. Admin API Endpoints

Add to `apps/api/src/routes/admin.ts`:

```typescript
import { Hono } from 'hono';
import { query } from '../services/database';
import { AuthUser } from '../middleware/auth';

export const adminRoutes = new Hono<{ Variables: { user: AuthUser } }>();

// Middleware: Check if user is admin
adminRoutes.use('*', async (c, next) => {
  const user = c.get('user');
  if (user.role !== 'admin') {
    return c.json({ error: 'Admin access required' }, 403);
  }
  await next();
});

// Get dashboard stats
adminRoutes.get('/stats', async (c) => {
  const [userStats, orgStats, chatStats] = await Promise.all([
    query(`
      SELECT 
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE approval_status = 'pending') as pending,
        COUNT(*) FILTER (WHERE is_active = true) as active
      FROM users
    `),
    query('SELECT COUNT(*) as total FROM salesforce_orgs'),
    query('SELECT COUNT(*) as total FROM chat_sessions'),
  ]);

  const recentUsers = await query(`
    SELECT id, email, name, approval_status, created_at
    FROM users
    ORDER BY created_at DESC
    LIMIT 10
  `);

  return c.json({
    stats: {
      totalUsers: parseInt(userStats.rows[0].total),
      pendingApprovals: parseInt(userStats.rows[0].pending),
      activeUsers: parseInt(userStats.rows[0].active),
      totalOrgs: parseInt(orgStats.rows[0].total),
      totalChats: parseInt(chatStats.rows[0].total),
    },
    recentUsers: recentUsers.rows,
  });
});

// List users
adminRoutes.get('/users', async (c) => {
  const role = c.req.query('role');
  const status = c.req.query('status');

  let sql = `
    SELECT u.id, u.email, u.name, u.role, u.approval_status, 
           u.created_at, u.last_login_at,
           COUNT(o.id) as org_count
    FROM users u
    LEFT JOIN salesforce_orgs o ON o.user_id = u.id
    WHERE 1=1
  `;
  const params: any[] = [];

  if (role) {
    params.push(role);
    sql += ` AND u.role = $${params.length}`;
  }
  if (status) {
    params.push(status);
    sql += ` AND u.approval_status = $${params.length}`;
  }

  sql += ' GROUP BY u.id ORDER BY u.created_at DESC';

  const { rows } = await query(sql, params);
  return c.json({ users: rows });
});

// Approve user
adminRoutes.post('/users/:userId/approve', async (c) => {
  const admin = c.get('user');
  const userId = c.req.param('userId');

  await query(
    `UPDATE users SET 
      approval_status = 'approved',
      approved_by = $1,
      approved_at = NOW()
     WHERE id = $2`,
    [admin.id, userId]
  );

  // TODO: Send approval email

  return c.json({ message: 'User approved' });
});

// Reject user
adminRoutes.post('/users/:userId/reject', async (c) => {
  const userId = c.req.param('userId');
  const { reason } = await c.req.json();

  await query(
    `UPDATE users SET 
      approval_status = 'rejected',
      rejection_reason = $1
     WHERE id = $2`,
    [reason, userId]
  );

  // TODO: Send rejection email

  return c.json({ message: 'User rejected' });
});

// Change user role
adminRoutes.patch('/users/:userId/role', async (c) => {
  const userId = c.req.param('userId');
  const { role } = await c.req.json();

  if (!['admin', 'user'].includes(role)) {
    return c.json({ error: 'Invalid role' }, 400);
  }

  await query('UPDATE users SET role = $1 WHERE id = $2', [role, userId]);
  return c.json({ message: 'Role updated' });
});

// Suspend user
adminRoutes.post('/users/:userId/suspend', async (c) => {
  const userId = c.req.param('userId');
  await query('UPDATE users SET is_active = false WHERE id = $1', [userId]);
  return c.json({ message: 'User suspended' });
});
```

---

## 10. Approval Workflow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                    USER APPROVAL WORKFLOW                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   ┌──────────┐      ┌──────────────┐      ┌──────────────┐      │
│   │   User   │      │   System     │      │    Admin     │      │
│   │ Signs Up │─────►│ Creates User │─────►│   Reviews    │      │
│   │ (Google) │      │ (pending)    │      │   Request    │      │
│   └──────────┘      └──────────────┘      └──────┬───────┘      │
│                                                   │              │
│                                           ┌───────┴───────┐      │
│                                           ▼               ▼      │
│                                    ┌──────────┐    ┌──────────┐  │
│                                    │ Approved │    │ Rejected │  │
│                                    └────┬─────┘    └────┬─────┘  │
│                                         │               │        │
│                                         ▼               ▼        │
│                                  ┌────────────┐  ┌────────────┐  │
│                                  │   Email    │  │   Email    │  │
│                                  │  Welcome   │  │  Rejection │  │
│                                  └────────────┘  └────────────┘  │
│                                         │                        │
│                                         ▼                        │
│                                  ┌────────────┐                  │
│                                  │ User Can   │                  │
│                                  │ Access App │                  │
│                                  └────────────┘                  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

---

## 11. Checklist

- [ ] Database schema updated with role and approval fields
- [ ] Admin layout with sidebar created
- [ ] Admin dashboard with stats
- [ ] User management page (list, search, filter)
- [ ] Pending approvals page with approve/reject
- [ ] Role management functionality
- [ ] Admin API endpoints
- [ ] Admin-only middleware
- [ ] Email notifications (optional)

---

## Document References

| Phase | Document |
|-------|----------|
| Previous | [Phase-2-Frontend-Development.md](./Phase-2-Frontend-Development.md) |
| Next | [Phase-3-Backend-API.md](./Phase-3-Backend-API.md) |
