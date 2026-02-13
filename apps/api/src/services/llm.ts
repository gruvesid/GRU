import { query } from './database';
import { encrypt, decrypt } from '../utils/encryption';

export interface LLMConfig {
  id: string;
  userId: string;
  provider: string;
  model: string;
  displayName: string | null;
  isDefault: boolean;
  createdAt: string;
}

export async function createLLMConfig(data: {
  userId: string;
  provider: string;
  apiKey: string;
  model: string;
  displayName?: string;
  isDefault?: boolean;
}) {
  const apiKeyEncrypted = encrypt(data.apiKey);

  // If setting as default, clear other defaults first
  if (data.isDefault) {
    await query(
      'UPDATE llm_configs SET is_default = 0, updated_at = NOW() WHERE user_id = $1',
      [data.userId]
    );
  }

  const result = await query(
    `INSERT INTO llm_configs (user_id, provider, api_key_encrypted, model, display_name, is_default)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, user_id, provider, model, display_name, is_default, created_at`,
    [
      data.userId,
      data.provider,
      apiKeyEncrypted,
      data.model,
      data.displayName || `${data.provider} - ${data.model}`,
      data.isDefault ? 1 : 0,
    ]
  );

  return result.rows[0];
}

export async function getLLMConfigsByUser(userId: string) {
  const result = await query(
    `SELECT id, provider, model, display_name, is_default, created_at
     FROM llm_configs WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return result.rows;
}

export async function getLLMConfigById(id: string, userId: string) {
  const result = await query(
    'SELECT id, provider, model, display_name, is_default, created_at FROM llm_configs WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  return result.rows[0] || null;
}

export async function getDefaultLLMConfig(userId: string) {
  const result = await query(
    'SELECT id, provider, api_key_encrypted, model, display_name FROM llm_configs WHERE user_id = $1 AND is_default = 1',
    [userId]
  );
  if (!result.rows[0]) return null;
  const row = result.rows[0];
  return {
    id: row.id,
    provider: row.provider,
    apiKey: decrypt(row.api_key_encrypted),
    model: row.model,
    displayName: row.display_name,
  };
}

export async function updateLLMConfig(id: string, userId: string, data: {
  provider?: string;
  apiKey?: string;
  model?: string;
  displayName?: string;
}) {
  const updates: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (data.provider) {
    updates.push(`provider = $${paramIndex++}`);
    values.push(data.provider);
  }
  if (data.apiKey) {
    updates.push(`api_key_encrypted = $${paramIndex++}`);
    values.push(encrypt(data.apiKey));
  }
  if (data.model) {
    updates.push(`model = $${paramIndex++}`);
    values.push(data.model);
  }
  if (data.displayName !== undefined) {
    updates.push(`display_name = $${paramIndex++}`);
    values.push(data.displayName);
  }

  if (updates.length === 0) return;

  updates.push('updated_at = NOW()');
  values.push(id, userId);

  await query(
    `UPDATE llm_configs SET ${updates.join(', ')} WHERE id = $${paramIndex++} AND user_id = $${paramIndex}`,
    values
  );
}

export async function setDefaultLLMConfig(id: string, userId: string) {
  // Clear all defaults for user
  await query(
    'UPDATE llm_configs SET is_default = 0, updated_at = NOW() WHERE user_id = $1',
    [userId]
  );
  // Set selected as default
  await query(
    'UPDATE llm_configs SET is_default = 1, updated_at = NOW() WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
}

export async function deleteLLMConfig(id: string, userId: string) {
  await query(
    'DELETE FROM llm_configs WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
}
