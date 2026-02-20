import { query } from './database';
import { encrypt, decrypt } from '../utils/encryption';

export async function createVectorConfig(data: {
  userId: string;
  provider: 'pinecone' | 'qdrant';
  apiKey: string;
  url?: string;
  displayName?: string;
  embeddingModel?: string | null;
  vectorSize?: number | null;
  isDefault?: boolean;
}) {
  const apiKeyEncrypted = encrypt(data.apiKey);

  if (data.isDefault) {
    await query(
      'UPDATE vector_configs SET is_default = 0, updated_at = NOW() WHERE user_id = $1',
      [data.userId]
    );
  }

  const result = await query(
    `INSERT INTO vector_configs (user_id, provider, api_key_encrypted, url, display_name, embedding_model, vector_size, is_default)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, user_id, provider, url, display_name, embedding_model, vector_size, is_default, created_at`,
    [
      data.userId,
      data.provider,
      apiKeyEncrypted,
      data.url || null,
      data.displayName || `${data.provider}`,
      data.embeddingModel || null,
      data.vectorSize ?? null,
      data.isDefault ? 1 : 0,
    ]
  );

  return result.rows[0];
}

export async function getVectorConfigsByUser(userId: string) {
  const result = await query(
    `SELECT id, provider, url, display_name, embedding_model, vector_size, is_default, created_at
     FROM vector_configs WHERE user_id = $1 ORDER BY is_default DESC, created_at DESC`,
    [userId]
  );
  return result.rows;
}

export async function getVectorConfigById(id: string, userId: string) {
  const result = await query(
    'SELECT id, provider, url, display_name, is_default, created_at FROM vector_configs WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  return result.rows[0] || null;
}

/** Get config by id with decrypted API key (for server-side test only). */
export async function getVectorConfigByIdWithKey(id: string, userId: string) {
  const result = await query(
    'SELECT id, provider, api_key_encrypted, url, display_name, embedding_model, vector_size FROM vector_configs WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
  if (!result.rows[0]) return null;
  const row = result.rows[0];
  return {
    id: row.id,
    provider: row.provider,
    apiKey: decrypt(row.api_key_encrypted),
    url: row.url,
    displayName: row.display_name,
    embeddingModel: row.embedding_model ?? undefined,
    vectorSize: row.vector_size ?? undefined,
  };
}

export async function getDefaultVectorConfig(userId: string) {
  const result = await query(
    'SELECT id, provider, api_key_encrypted, url, display_name, embedding_model, vector_size FROM vector_configs WHERE user_id = $1 AND is_default = 1',
    [userId]
  );
  if (!result.rows[0]) return null;
  const row = result.rows[0];
  return {
    id: row.id,
    provider: row.provider,
    apiKey: decrypt(row.api_key_encrypted),
    url: row.url,
    displayName: row.display_name,
    embeddingModel: row.embedding_model ?? undefined,
    vectorSize: row.vector_size ?? undefined,
  };
}

/** Default config, or first config if none is default (so Index to Qdrant always uses user's Connect Vector). */
export async function getDefaultOrFirstVectorConfig(userId: string) {
  const defaultConfig = await getDefaultVectorConfig(userId);
  if (defaultConfig) return defaultConfig;
  const result = await query(
    'SELECT id, provider, api_key_encrypted, url, display_name, embedding_model, vector_size FROM vector_configs WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1',
    [userId]
  );
  if (!result.rows[0]) return null;
  const row = result.rows[0];
  return {
    id: row.id,
    provider: row.provider,
    apiKey: decrypt(row.api_key_encrypted),
    url: row.url,
    displayName: row.display_name,
    embeddingModel: row.embedding_model ?? undefined,
    vectorSize: row.vector_size ?? undefined,
  };
}

export async function updateVectorConfig(
  id: string,
  userId: string,
  data: {
    provider?: 'pinecone' | 'qdrant';
    apiKey?: string;
    url?: string;
    displayName?: string;
    embeddingModel?: string | null;
    vectorSize?: number | null;
  }
) {
  const updates: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (data.provider) {
    updates.push(`provider = $${paramIndex++}`);
    values.push(data.provider);
  }
  if (data.apiKey !== undefined) {
    updates.push(`api_key_encrypted = $${paramIndex++}`);
    values.push(encrypt(data.apiKey));
  }
  if (data.url !== undefined) {
    updates.push(`url = $${paramIndex++}`);
    values.push(data.url);
  }
  if (data.displayName !== undefined) {
    updates.push(`display_name = $${paramIndex++}`);
    values.push(data.displayName);
  }
  if (data.embeddingModel !== undefined) {
    updates.push(`embedding_model = $${paramIndex++}`);
    values.push(data.embeddingModel || null);
  }
  if (data.vectorSize !== undefined) {
    updates.push(`vector_size = $${paramIndex++}`);
    values.push(data.vectorSize ?? null);
  }

  if (updates.length === 0) return;

  updates.push('updated_at = NOW()');
  values.push(id, userId);

  await query(
    `UPDATE vector_configs SET ${updates.join(', ')} WHERE id = $${paramIndex++} AND user_id = $${paramIndex}`,
    values
  );
}

export async function setDefaultVectorConfig(id: string, userId: string) {
  await query(
    'UPDATE vector_configs SET is_default = 0, updated_at = NOW() WHERE user_id = $1',
    [userId]
  );
  await query(
    'UPDATE vector_configs SET is_default = 1, updated_at = NOW() WHERE id = $1 AND user_id = $2',
    [id, userId]
  );
}

export async function deleteVectorConfig(id: string, userId: string) {
  await query('DELETE FROM vector_configs WHERE id = $1 AND user_id = $2', [id, userId]);
}
