import { Hono } from 'hono';
import { authMiddleware, adminMiddleware } from '../middleware/auth';
import { query } from '../services/database';

const admin = new Hono();

// All admin routes require auth + admin role
admin.use('/api/admin/*', authMiddleware, adminMiddleware);

// Admin stats
admin.get('/api/admin/stats', async (c) => {
  const [users, pending, orgsResult, docs] = await Promise.all([
    query('SELECT COUNT(*) FROM users'),
    query("SELECT COUNT(*) FROM users WHERE approval_status = 'pending'"),
    query('SELECT COUNT(*) FROM salesforce_orgs'),
    query('SELECT COUNT(*) FROM documents'),
  ]);

  return c.json({
    totalUsers: parseInt(users.rows[0].count),
    pendingApprovals: parseInt(pending.rows[0].count),
    totalOrgs: parseInt(orgsResult.rows[0].count),
    totalDocuments: parseInt(docs.rows[0].count),
  });
});

// List all users
admin.get('/api/admin/users', async (c) => {
  const result = await query(
    `SELECT id, email, name, avatar_url, role, approval_status, is_active, created_at, last_login_at
     FROM users ORDER BY created_at DESC`
  );

  return c.json({
    users: result.rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      avatarUrl: r.avatar_url,
      role: r.role,
      approvalStatus: r.approval_status,
      isActive: r.is_active,
      createdAt: r.created_at,
      lastLoginAt: r.last_login_at,
    })),
  });
});

// Pending users
admin.get('/api/admin/users/pending', async (c) => {
  const result = await query(
    `SELECT id, email, name, avatar_url, created_at
     FROM users WHERE approval_status = 'pending' ORDER BY created_at ASC`
  );

  return c.json({
    users: result.rows.map((r) => ({
      id: r.id,
      email: r.email,
      name: r.name,
      avatarUrl: r.avatar_url,
      createdAt: r.created_at,
    })),
  });
});

// Approve user
admin.post('/api/admin/users/:userId/approve', async (c) => {
  const adminUser = c.get('user');
  const userId = c.req.param('userId');

  await query(
    `UPDATE users SET approval_status = 'approved', approved_by = $1, approved_at = NOW(), updated_at = NOW()
     WHERE id = $2`,
    [adminUser.id, userId]
  );

  return c.json({ message: 'User approved' });
});

// Reject user
admin.post('/api/admin/users/:userId/reject', async (c) => {
  const userId = c.req.param('userId');
  const body = await c.req.json().catch(() => ({}));

  await query(
    `UPDATE users SET approval_status = 'rejected', rejection_reason = $1, updated_at = NOW()
     WHERE id = $2`,
    [body.reason || null, userId]
  );

  return c.json({ message: 'User rejected' });
});

// Change user role
admin.patch('/api/admin/users/:userId/role', async (c) => {
  const userId = c.req.param('userId');
  const body = await c.req.json();

  if (!['admin', 'user'].includes(body.role)) {
    return c.json({ error: 'Invalid role' }, 400);
  }

  await query('UPDATE users SET role = $1, updated_at = NOW() WHERE id = $2', [body.role, userId]);
  return c.json({ message: 'Role updated' });
});

// System settings
admin.get('/api/admin/settings', async (c) => {
  const result = await query('SELECT key, value, description FROM system_settings ORDER BY key');
  return c.json({
    settings: result.rows.map((r) => ({
      key: r.key,
      value: JSON.parse(JSON.stringify(r.value)),
      description: r.description,
    })),
  });
});

admin.put('/api/admin/settings', async (c) => {
  const adminUser = c.get('user');
  const body = await c.req.json();

  for (const setting of body.settings) {
    await query(
      `UPDATE system_settings SET value = $1, updated_by = $2, updated_at = NOW() WHERE key = $3`,
      [JSON.stringify(setting.value), adminUser.id, setting.key]
    );
  }

  return c.json({ message: 'Settings updated' });
});

// Documents
admin.get('/api/admin/documents', async (c) => {
  const result = await query(
    `SELECT d.id, d.name, d.status, d.chunk_count, d.created_at, c.name as category
     FROM documents d
     LEFT JOIN document_categories c ON d.category_id = c.id
     ORDER BY d.created_at DESC`
  );

  return c.json({
    documents: result.rows.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      chunkCount: r.chunk_count,
      status: r.status,
      createdAt: r.created_at,
    })),
  });
});

export default admin;
