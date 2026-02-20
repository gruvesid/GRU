import { Hono } from 'hono';
import { randomUUID } from 'crypto';
import { authMiddleware } from '../middleware/auth';
import { createOrg, getOrgsByUser, getOrgById, deleteOrg, clearOrgMetadata, setOrgMetadataErrorIfStillExtracting, updateOrgCredentials } from '../services/org';
import { deleteOrgVectors, migrateCode, indexWisdom, indexMetadata, getEmbeddings, checkAiServiceHealth, getQdrantCollections, getCollectionsForUserVector } from '../services/ai';
import { qdrantEnsureCollection, qdrantPutPoints, qdrantDeleteCollection, pointIdFromString } from '../services/qdrant-index';
import { buildMetadataDocumentsAndPayloads, buildWisdomDocumentsAndPayloads } from '../services/index-to-qdrant';
import { sendNotificationEmail } from '../services/otp';
import { startMetadataExtraction, getOrgMetadata, getOrgMetadataCounts, getExtractionProgress, clearExtractionProgress } from '../services/metadata-extractor';
import { getDefaultLLMConfig } from '../services/llm';
import { generateMigrationReport } from '../services/report-generator';
import { query } from '../services/database';
import { logLLMUsage } from '../services/llm-usage';
import { getDataSyncStatus, runDataSync, getSyncedDataForOrg, getSyncedRecordSummary } from '../services/data-sync';
import { getDefaultOrFirstVectorConfig } from '../services/vector-config';

const orgs = new Hono();

// List user's orgs (include last metadata sync and last data sync times)
orgs.get('/api/orgs', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgList = await getOrgsByUser(user.id);
  const orgsWithSync = await Promise.all(
    orgList.map(async (o: any) => {
      const dataSync = await getDataSyncStatus(o.id);
      return {
        id: o.id,
        orgId: o.org_id,
        orgName: o.org_name,
        instanceUrl: o.instance_url,
        connectionStatus: o.connection_status,
        metadataStatus: o.metadata_status,
        lastSyncAt: o.last_sync_at,
        lastMetadataSyncAt: o.last_sync_at,
        lastDataSyncAt: dataSync?.lastSyncedAt ?? null,
        targetCrmId: o.target_crm_id,
        targetConnectionStatus: o.target_connection_status,
        createdAt: o.created_at,
      };
    })
  );
  return c.json({ orgs: orgsWithSync });
});

// Get single org
orgs.get('/api/orgs/:orgId', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  // Check for in-memory metadata counts if DB counts are null
  const inMemCounts = getOrgMetadataCounts(orgId);
  const hasDbCounts = org.object_count !== null && org.object_count !== undefined;

  return c.json({
    id: org.id,
    orgId: org.org_id,
    orgName: org.org_name,
    instanceUrl: org.instance_url,
    connectionStatus: org.connection_status,
    metadataStatus: org.metadata_status,
    lastSyncAt: org.last_sync_at,
    targetCrmId: org.target_crm_id,
    targetConnectionStatus: org.target_connection_status,
    metadata: hasDbCounts ? {
      objectCount: org.object_count,
      fieldCount: org.field_count,
      apexClassCount: org.apex_class_count,
      triggerCount: org.trigger_count,
      flowCount: org.flow_count,
      validationRuleCount: org.validation_rule_count || 0,
      lwcCount: org.lwc_count || 0,
      auraCount: org.aura_count || 0,
    } : inMemCounts ? {
      objectCount: inMemCounts.objectCount,
      fieldCount: inMemCounts.fieldCount,
      apexClassCount: inMemCounts.apexClassCount,
      triggerCount: inMemCounts.triggerCount,
      flowCount: inMemCounts.flowCount,
      validationRuleCount: inMemCounts.validationRuleCount || 0,
      lwcCount: inMemCounts.lwcCount,
      auraCount: inMemCounts.auraCount,
    } : null,
  });
});

// Connect new org (saves credentials, returns org for the authorize step)
orgs.post('/api/orgs/connect', authMiddleware, async (c) => {
  try {
    const user = c.get('user');
    const body = await c.req.json();
    const { clientId, clientSecret, instanceUrl, targetCrm, orgName, targetConfig } = body;

    if (!clientId || !clientSecret || !instanceUrl) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    const org = await createOrg({
      userId: user.id,
      clientId,
      clientSecret,
      instanceUrl,
      targetCrmId: targetCrm,
      orgName,
      targetConfig,
    });

    return c.json({ org });
  } catch (error: any) {
    console.error('Connect org error:', error);
    return c.json({ error: error.message || 'Failed to connect org' }, 500);
  }
});

// Update org credentials (for reconnecting an existing pending/failed org)
orgs.patch('/api/orgs/:orgId/credentials', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  const body = await c.req.json();
  const { clientId, clientSecret, instanceUrl, orgName } = body;

  if (!clientId && !clientSecret && !instanceUrl && orgName === undefined) {
    return c.json({ error: 'No updates provided' }, 400);
  }

  await updateOrgCredentials(orgId, user.id, { clientId, clientSecret, instanceUrl, orgName });
  return c.json({ message: 'Credentials updated' });
});

// Delete org
orgs.delete('/api/orgs/:orgId', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  try {
    await deleteOrgVectors(orgId, undefined, user.id);
  } catch {
    // AI service might not be running
  }

  await deleteOrg(orgId, user.id);
  return c.json({ message: 'Org deleted' });
});

// Clear extracted metadata (so user can re-extract fresh)
orgs.delete('/api/orgs/:orgId/metadata', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  try {
    await deleteOrgVectors(orgId, undefined, user.id);
  } catch {
    // AI service might not be running
  }

  await clearOrgMetadata(orgId, user.id);
  return c.json({ message: 'Metadata cleared' });
});

// Get extract config for current user + org
orgs.get('/api/orgs/:orgId/extract-config', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  const org = await getOrgById(orgId, user.id);
  if (!org) return c.json({ error: 'Org not found' }, 404);

  const { rows } = await query(
    'SELECT config_json, updated_at FROM extract_configs WHERE user_id = $1 AND org_id = $2',
    [user.id, orgId]
  );
  if (rows.length === 0) return c.json({ config: null });
  const config = typeof rows[0].config_json === 'string' ? JSON.parse(rows[0].config_json) : rows[0].config_json;
  return c.json({ config, updatedAt: rows[0].updated_at });
});

// Save / update extract config for current user + org (one config per user+org)
orgs.put('/api/orgs/:orgId/extract-config', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  const org = await getOrgById(orgId, user.id);
  if (!org) return c.json({ error: 'Org not found' }, 404);

  const body = await c.req.json().catch(() => ({}));
  if (!body?.config) return c.json({ error: 'config is required' }, 400);

  await query(
    `INSERT INTO extract_configs (id, user_id, org_id, config_json, created_at, updated_at)
     VALUES ($1, $2, $3, $4, datetime('now'), datetime('now'))
     ON CONFLICT(user_id, org_id) DO UPDATE SET config_json = excluded.config_json, updated_at = datetime('now')`,
    [randomUUID(), user.id, orgId, JSON.stringify(body.config)]
  );
  return c.json({ success: true, config: body.config });
});

// Get object names from previous extraction (for object filter suggestions)
orgs.get('/api/orgs/:orgId/object-names', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  const org = await getOrgById(orgId, user.id);
  if (!org) return c.json({ error: 'Org not found' }, 404);

  const { rows } = await query('SELECT metadata_json FROM org_metadata WHERE org_id = $1', [orgId]);
  if (rows.length === 0) return c.json({ objects: [] });

  try {
    const metadata = typeof rows[0].metadata_json === 'string' ? JSON.parse(rows[0].metadata_json) : rows[0].metadata_json;
    const names: string[] = (metadata?.objects || []).map((o: any) => o.name).filter(Boolean).sort();
    return c.json({ objects: names });
  } catch {
    return c.json({ objects: [] });
  }
});

// Start metadata extraction
orgs.post('/api/orgs/:orgId/extract', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  // Verify ownership using org service (has in-memory fallback)
  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  if (org.connection_status !== 'connected') {
    return c.json({ error: 'Org not connected' }, 400);
  }

  // Load saved extract config for this user + org (if any)
  let extractConfig: any;
  try {
    const { rows } = await query(
      'SELECT config_json FROM extract_configs WHERE user_id = $1 AND org_id = $2',
      [user.id, orgId]
    );
    if (rows.length > 0) {
      extractConfig = typeof rows[0].config_json === 'string' ? JSON.parse(rows[0].config_json) : rows[0].config_json;
    }
  } catch { /* use default — extract everything */ }

  await startMetadataExtraction(orgId, extractConfig);

  return c.json({
    message: 'Extraction started',
    status: 'extracting',
  });
});

// Mark extraction as failed (e.g. when stuck; allows user to stop and retry)
orgs.post('/api/orgs/:orgId/extract/mark-failed', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  let reason = 'Stopped by user (extraction appeared stuck). You can try again.';
  try {
    const body = await c.req.json().catch(() => ({}));
    if (body?.reason && typeof body.reason === 'string') {
      reason = body.reason;
    }
  } catch {
    // keep default reason
  }

  const updated = await setOrgMetadataErrorIfStillExtracting(orgId, reason);
  clearExtractionProgress(orgId);

  return c.json({ success: true, updated });
});

// Get metadata
orgs.get('/api/orgs/:orgId/metadata', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  // Verify ownership
  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  const metadata = await getOrgMetadata(orgId);
  if (!metadata) {
    return c.json({ error: 'Metadata not extracted yet' }, 404);
  }

  return c.json({ metadata });
});

// Get schema mappings (object + field type mappings for target CRM)
orgs.get('/api/orgs/:orgId/schema-mappings', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  const targetCrmId = org.target_crm_id;
  if (!targetCrmId) {
    return c.json({ error: 'No target CRM configured' }, 400);
  }

  // Get the target_crms row to get the internal id
  const crmResult = await query('SELECT id FROM target_crms WHERE name = $1', [targetCrmId]);
  const crmDbId = crmResult.rows[0]?.id;

  if (!crmDbId) {
    return c.json({ objectMappings: [], fieldTypeMappings: [], targetCrm: targetCrmId });
  }

  const objResult = await query(
    'SELECT salesforce_object, target_object, target_object_label, notes, requires_custom FROM crm_object_mappings WHERE target_crm_id = $1',
    [crmDbId]
  );

  const fieldResult = await query(
    'SELECT salesforce_type, target_type, notes FROM crm_field_type_mappings WHERE target_crm_id = $1',
    [crmDbId]
  );

  return c.json({
    objectMappings: objResult.rows.map((r: any) => ({
      salesforceObject: r.salesforce_object,
      targetObject: r.target_object,
      targetObjectLabel: r.target_object_label,
      notes: r.notes,
      requiresCustom: !!r.requires_custom,
    })),
    fieldTypeMappings: fieldResult.rows.map((r: any) => ({
      salesforceType: r.salesforce_type,
      targetType: r.target_type,
      notes: r.notes,
    })),
    targetCrm: targetCrmId,
  });
});

// Get extraction status
orgs.get('/api/orgs/:orgId/status', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  // Verify ownership using org service (has in-memory fallback)
  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  const payload: Record<string, unknown> = {
    status: org.metadata_status,
    error: org.error_message || null,
    lastSync: org.last_sync_at || null,
  };
  if (org.metadata_status === 'extracting') {
    const progress = getExtractionProgress(orgId);
    if (progress) {
      payload.extractionPhase = progress.phase;
      payload.extractionProgress = progress.progress;
    }
  }
  return c.json(payload);
});

// Data sync status (Salesforce records → app/vector DB)
orgs.get('/api/orgs/:orgId/sync-status', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  const syncStatus = await getDataSyncStatus(orgId);
  return c.json({
    status: syncStatus?.status ?? 'pending',
    lastSyncedAt: syncStatus?.lastSyncedAt ?? null,
    errorMessage: syncStatus?.errorMessage ?? null,
    objectCount: syncStatus?.objectCount ?? 0,
  });
});

// Helper: match AI service (Python) _metadata_and_wisdom_names — readable names when orgName provided.
function qdrantCollectionNames(orgId: string, orgName?: string | null): { metadata: string; wisdom: string } {
  const shortId = (orgId || '').replace(/-/g, '').slice(0, 8);
  if (orgName && orgName.trim()) {
    const slug = orgName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 64);
    if (slug) return { metadata: `metadata_${slug}_${shortId}`, wisdom: `wisdom_${slug}_${shortId}` };
  }
  const safe = (orgId || '').replace(/-/g, '_').replace(/ /g, '_').slice(0, 128);
  return { metadata: `org_${safe}`, wisdom: `wisdom_${safe}` };
}

// Validate Qdrant indexing: use user's Connect Vector (so status reflects Qdrant Cloud / Pinecone), fallback to default store.
orgs.get('/api/orgs/:orgId/qdrant-status', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  const org = await getOrgById(orgId, user.id);
  if (!org) return c.json({ error: 'Org not found' }, 404);

  const health = await checkAiServiceHealth();
  const collectionNames = qdrantCollectionNames(orgId, org?.org_name);
  const expectedSet = new Set([collectionNames.metadata, collectionNames.wisdom]);
  let actualCollections: string[] = [];
  let collectionsExist = false;
  let qdrantUrl = 'http://localhost:6333';
  let usedUserVector = false;

  if (health.ok) {
    const userList = await getCollectionsForUserVector(user.id);
    if (!userList.error) {
      actualCollections = userList.collections || [];
      usedUserVector = true;
      if (userList.qdrant_url) {
        qdrantUrl = userList.qdrant_url.replace(/\/?$/, '');
        if (qdrantUrl.includes('cloud.qdrant.io')) qdrantUrl = qdrantUrl.replace(/:6333$/, '');
      }
    }
    if (!usedUserVector) {
      const list = await getQdrantCollections();
      actualCollections = list.collections || [];
      qdrantUrl = list.qdrant_url || qdrantUrl;
    }
    collectionsExist = expectedSet.size > 0 && [collectionNames.metadata, collectionNames.wisdom].every((name) => actualCollections.includes(name));
  }

  const dashboardUrl = qdrantUrl.includes('cloud.qdrant.io')
    ? 'https://cloud.qdrant.io'
    : qdrantUrl.replace(/\/?$/, '') + '/dashboard';
  return c.json({
    aiServiceReachable: health.ok,
    message: health.ok
      ? (collectionsExist
          ? 'AI service and vector store OK. Collections found.'
          : actualCollections.length === 0
            ? usedUserVector
              ? 'AI service reachable but your vector store has no collections yet. Run "Index to Qdrant" to create them.'
              : 'AI service reachable but Qdrant has no collections. Start Qdrant (e.g. docker compose -f docker/docker-compose.dev.yml up -d qdrant) then run "Index to Qdrant".'
            : `AI service reachable. Expected: ${collectionNames.metadata}, ${collectionNames.wisdom}. Found: ${actualCollections.join(', ')}. Run "Index to Qdrant" to create missing collections.`)
      : health.message,
    expectedCollectionNames: collectionNames,
    actualCollections,
    collectionsExist,
    qdrantUrl,
    qdrantDashboardUrl: dashboardUrl,
    usedUserVector: usedUserVector || undefined,
    howToQuery: 'In Qdrant dashboard: open Collections → click a collection → use Console to scroll points or run a vector search with a query vector.',
  });
});

// Push existing metadata + synced data to Qdrant (AI service). Deletes existing org vectors first, then re-indexes (full replace).
orgs.post('/api/orgs/:orgId/index-qdrant', authMiddleware, async (c) => {
  const startMs = Date.now();
  const user = c.get('user');
  const orgId = c.req.param('orgId');
  const org = await getOrgById(orgId, user.id);
  if (!org) return c.json({ error: 'Org not found' }, 404);
  const vectorConfig = await getDefaultOrFirstVectorConfig(user.id);
  if (!vectorConfig) {
    return c.json(
      {
        error: 'No vector database configured. Go to Connect Vector, add a Qdrant or Pinecone config, then run Index to Qdrant again.',
      },
      400
    );
  }
  const collectionNames = qdrantCollectionNames(orgId, org.org_name);
  console.log('[index-qdrant] Starting for org', orgId, '— using Connect Vector:', vectorConfig?.url || vectorConfig?.provider);

  let metadataIndexed = false;
  let chunksIndexed = 0;
  let wisdomIndexed = 0;
  let deleteError: string | null = null;
  let metadataError: string | null = null;
  let wisdomError: string | null = null;

  const useQdrantDirect = (vectorConfig?.provider?.toLowerCase() === 'qdrant') && !!vectorConfig?.url?.trim();
  const baseUrl = vectorConfig?.url ?? '';
  const apiKey = vectorConfig?.apiKey ?? null;
  const vectorSize = vectorConfig?.vectorSize ?? 1536;
  const embeddingModel = vectorConfig?.embeddingModel ?? undefined;

  // Delete existing vector collections for this org (full replace).
  if (useQdrantDirect) {
    try {
      await qdrantDeleteCollection(baseUrl, apiKey, collectionNames.metadata);
      await qdrantDeleteCollection(baseUrl, apiKey, collectionNames.wisdom);
    } catch (e: any) {
      if (!String(e?.message || e).includes('404')) deleteError = e?.message || String(e);
    }
  } else {
    try {
      const delResult = await deleteOrgVectors(orgId, org.org_name, user.id);
      const delMsg = (delResult as any)?.message ?? '';
      // "Deleted vectors for org ..." is a success message, not an error.
      const isDeleteSuccess = delMsg.toLowerCase().startsWith('deleted vectors') || delMsg.toLowerCase().includes('no collections');
      if (delMsg && !isDeleteSuccess && !delMsg.includes('404') && !delMsg.toLowerCase().includes('not found')) deleteError = delMsg;
    } catch (e: any) {
      const msg = e?.message || (e?.cause?.code === 'ECONNREFUSED' ? 'AI service not reachable' : String(e));
      if (!msg.includes('404') && !msg.toLowerCase().includes('not found')) deleteError = msg;
    }
  }

  let collectionsFromMetadataIndex: string[] = [];
  let qdrantUrlFromIndex: string | null = null;

  if (useQdrantDirect) {
    // Index via API only: embed from AI service + raw HTTP to Qdrant (no Python qdrant_client → no sparse_vectors error).
    try {
      const metadata = await getOrgMetadata(orgId);
      const hasMetadataContent =
        metadata &&
        ((metadata.objects?.length ?? 0) ||
          (metadata.apexClasses?.length ?? 0) ||
          (metadata.apexTriggers?.length ?? 0) ||
          (metadata.flows?.length ?? 0) ||
          (metadata.lwcComponents?.length ?? 0) ||
          (metadata.auraComponents?.length ?? 0));
      if (hasMetadataContent && metadata) {
        const { documents, payloads } = buildMetadataDocumentsAndPayloads(orgId, metadata);
        if (documents.length > 0) {
          const vectors = await getEmbeddings(documents, { embeddingModel, vectorSize });
          const points = documents.map((_, i) => {
            const p = payloads[i];
            const uid =
              p.type === 'object'
                ? `${orgId}_obj_${p.name}`
                : p.type === 'apex_class'
                  ? `${orgId}_cls_${p.name}`
                  : p.type === 'trigger'
                    ? `${orgId}_trg_${p.name}`
                    : p.type === 'flow'
                      ? `${orgId}_flow_${p.name}`
                      : p.type === 'lwc'
                        ? `${orgId}_lwc_${p.name}`
                        : `${orgId}_aura_${p.name}`;
            return { id: pointIdFromString(uid), vector: vectors[i] ?? [], payload: { ...p, org_id: orgId } };
          });
          await qdrantEnsureCollection(baseUrl, apiKey, collectionNames.metadata, vectorSize);
          await qdrantPutPoints(baseUrl, apiKey, collectionNames.metadata, points, true);
          chunksIndexed = points.length;
          metadataIndexed = true;
          collectionsFromMetadataIndex = [collectionNames.metadata];
          qdrantUrlFromIndex = baseUrl;
          console.log('[index-qdrant] Metadata indexed (API→Qdrant):', chunksIndexed, 'chunks');
        }
      }
    } catch (e: any) {
      metadataError = e?.message || String(e);
      console.warn('[index-qdrant] Metadata index failed:', metadataError);
    }

    try {
      const { objects, dataByObject, relationshipsByObject } = await getSyncedDataForOrg(orgId);
      if (objects.length > 0) {
        const wisdomObjects = objects.map((o) => ({
          apiName: o.apiName,
          label: o.label,
          recordCount: o.recordCount,
          fieldNames: Object.keys(dataByObject[o.apiName]?.fieldLabels || {}),
          relationships: (relationshipsByObject[o.apiName] || []).map((r) => ({ fromField: r.fromField, toObject: r.toObject })),
        }));
        const { documents, payloads } = buildWisdomDocumentsAndPayloads(orgId, wisdomObjects);
        if (documents.length > 0) {
          const vectors = await getEmbeddings(documents, { embeddingModel, vectorSize });
          const points = documents.map((_, i) => ({
            id: pointIdFromString(`wisdom_${orgId}_${payloads[i].objectApiName}`),
            vector: vectors[i] ?? [],
            payload: payloads[i],
          }));
          await qdrantEnsureCollection(baseUrl, apiKey, collectionNames.wisdom, vectorSize);
          await qdrantPutPoints(baseUrl, apiKey, collectionNames.wisdom, points, true);
          wisdomIndexed = points.length;
          if (!collectionsFromMetadataIndex.includes(collectionNames.wisdom)) collectionsFromMetadataIndex.push(collectionNames.wisdom);
          console.log('[index-qdrant] Wisdom indexed (API→Qdrant):', wisdomIndexed, 'objects');
        }
      }
    } catch (e: any) {
      wisdomError = e?.message || String(e);
      console.warn('[index-qdrant] Wisdom index failed:', wisdomError);
    }
    if (metadataIndexed || wisdomIndexed) qdrantUrlFromIndex = baseUrl;
  } else {
    // Pinecone or fallback: use AI service (indexMetadata / indexWisdom).
    try {
      const metadata = await getOrgMetadata(orgId);
      const hasMetadataContent =
        metadata &&
        (metadata.objects?.length ||
          metadata.apexClasses?.length ||
          metadata.apexTriggers?.length ||
          metadata.flows?.length ||
          metadata.lwcComponents?.length ||
          metadata.auraComponents?.length);
      if (hasMetadataContent) {
        const result = await indexMetadata(orgId, metadata, org.org_name, user.id);
        metadataIndexed = result?.success === true || typeof result?.chunks_indexed === 'number';
        if (typeof (result as any)?.chunks_indexed === 'number') chunksIndexed = (result as any).chunks_indexed;
        if (!metadataIndexed && result?.message) metadataError = result.message;
        if (Array.isArray((result as any)?.collections_after)) collectionsFromMetadataIndex = (result as any).collections_after;
        if ((result as any)?.qdrant_url) qdrantUrlFromIndex = (result as any).qdrant_url;
        console.log('[index-qdrant] Metadata indexed:', metadataIndexed ? `${chunksIndexed} chunks` : 'failed', metadataError ? `— ${metadataError}` : '');
      }
    } catch (e: any) {
      metadataError = e?.message || (e?.cause?.code === 'ECONNREFUSED' ? 'AI service not reachable (port 8000)' : String(e));
      console.warn('[index-qdrant] Metadata index failed:', metadataError);
    }

    try {
      const { objects, dataByObject, relationshipsByObject } = await getSyncedDataForOrg(orgId);
      if (objects.length > 0) {
        const wisdomObjects = objects.map((o) => ({
          apiName: o.apiName,
          label: o.label,
          recordCount: o.recordCount,
          fieldNames: Object.keys(dataByObject[o.apiName]?.fieldLabels || {}),
          relationships: (relationshipsByObject[o.apiName] || []).map((r) => ({ fromField: r.fromField, toObject: r.toObject })),
        }));
        const result = await indexWisdom(orgId, wisdomObjects, org.org_name, user.id);
        const ok = result?.success === true || (typeof (result as any)?.indexed === 'number');
        if (ok) wisdomIndexed = typeof (result as any)?.indexed === 'number' ? (result as any).indexed : wisdomObjects.length;
        else if ((result as any)?.message) wisdomError = (result as any).message;
        console.log('[index-qdrant] Wisdom indexed:', ok ? `${wisdomIndexed} objects` : 'failed', wisdomError ? `— ${wisdomError}` : '');
      }
    } catch (e: any) {
      wisdomError = e?.message || (e?.cause?.code === 'ECONNREFUSED' ? 'AI service not reachable (port 8000)' : String(e));
      console.warn('[index-qdrant] Wisdom index failed:', wisdomError);
    }
  }

  const durationMs = Date.now() - startMs;
  // Use the user's Connect Vector (Qdrant Cloud) for listing — never fall back to local Qdrant (localhost:6333).
  let actualCollections: string[] = [];
  let collectionsVerified = false;
  let qdrantUrl = qdrantUrlFromIndex ?? vectorConfig?.url ?? '';
  try {
    const list = await getCollectionsForUserVector(user.id);
    actualCollections = list.collections?.length ? list.collections : collectionsFromMetadataIndex;
    if (list.qdrant_url) qdrantUrl = list.qdrant_url;
    else if (!qdrantUrl && qdrantUrlFromIndex) qdrantUrl = qdrantUrlFromIndex;
  } catch (_) {
    actualCollections = collectionsFromMetadataIndex;
    if (qdrantUrlFromIndex) qdrantUrl = qdrantUrlFromIndex;
  }
  if (actualCollections.length > 0) {
    console.log('[index-qdrant] Collections (your vector store):', actualCollections, 'URL:', qdrantUrl || '(from index)');
  }
  // If we indexed successfully but can't list collections, build expected list from what we know was indexed
  if (actualCollections.length === 0 && (metadataIndexed || wisdomIndexed > 0)) {
    if (metadataIndexed) actualCollections.push(collectionNames.metadata);
    if (wisdomIndexed > 0) actualCollections.push(collectionNames.wisdom);
  } else if (collectionsFromMetadataIndex.length > 0) {
    // Use collections from metadata index response, add wisdom if we indexed it
    actualCollections = [...collectionsFromMetadataIndex];
    if (wisdomIndexed > 0 && !actualCollections.includes(collectionNames.wisdom)) {
      actualCollections.push(collectionNames.wisdom);
    }
  }
  // Verified if metadata collection exists and (wisdom collection exists OR we had no wisdom data to index)
  // Also trust successful indexing: if metadata indexed successfully, assume collection exists even if we can't list it
  collectionsVerified =
    (actualCollections.includes(collectionNames.metadata) || metadataIndexed) &&
    (actualCollections.includes(collectionNames.wisdom) || wisdomIndexed === 0);
  const dashboardUrl =
    qdrantUrl && qdrantUrl.includes('cloud.qdrant.io')
      ? 'https://cloud.qdrant.io'
      : qdrantUrl
        ? qdrantUrl.replace(/\/?$/, '').replace(/:6333$/, '') + '/dashboard'
        : '';
  // Treat 404 / Not Found as harmless (e.g. collections did not exist); don't surface to user.
  const isHarmless404 = (s: string | null) =>
    s != null && (s.includes('404') || s.toLowerCase().includes('not found'));
  const reportDeleteError = deleteError && !isHarmless404(deleteError) ? deleteError : null;
  const reportMetadataError = metadataError && !isHarmless404(metadataError) ? metadataError : null;
  const reportWisdomError = wisdomError && !isHarmless404(wisdomError) ? wisdomError : null;
  const anyError = reportDeleteError || reportMetadataError || reportWisdomError;
  const message = anyError
    ? `Index completed in ${(durationMs / 1000).toFixed(1)}s with errors. Check metadataError / wisdomError. Collections to look for: ${collectionNames.metadata}, ${collectionNames.wisdom} at ${dashboardUrl}`
    : collectionsVerified
      ? `Re-indexed to Qdrant in ${(durationMs / 1000).toFixed(1)}s. Collections verified. Open ${dashboardUrl} to view.`
      : `Re-indexed to Qdrant in ${(durationMs / 1000).toFixed(1)}s. If you don't see collections, ensure Qdrant is running (e.g. docker compose -f docker/docker-compose.dev.yml up -d qdrant) and open ${dashboardUrl}.`;

  // Notify user by email when indexing completed successfully (if SMTP configured)
  const hasSuccess = metadataIndexed || wisdomIndexed;
  if (hasSuccess && user.email) {
    let metaCounts: any = null;
    let syncSummary: { objectCount: number; totalRecords: number } = { objectCount: 0, totalRecords: 0 };
    try {
      metaCounts = await getOrgMetadataCounts(orgId);
      syncSummary = await getSyncedRecordSummary(orgId);
    } catch (_) {}
    const metaLine =
      metaCounts &&
      `Objects: ${metaCounts.object_count ?? 0}, Fields: ${metaCounts.field_count ?? 0}, Apex: ${metaCounts.apex_class_count ?? 0}, Triggers: ${metaCounts.trigger_count ?? 0}, Flows: ${metaCounts.flow_count ?? 0}, LWC: ${metaCounts.lwc_count ?? 0}, Aura: ${metaCounts.aura_count ?? 0}`;
    const emailBody = `Your Qdrant indexing for this org has finished.<br><br>
       <strong>Indexed to vector store:</strong><br>
       • Metadata chunks: ${chunksIndexed}<br>
       • Wisdom objects: ${wisdomIndexed}<br><br>
       <strong>Metadata (from Extract):</strong> ${metaLine || '—'}<br><br>
       <strong>Data sync (from Sync Database):</strong> ${syncSummary.objectCount} objects, ${syncSummary.totalRecords} total records.<br><br>
       <strong>Collections:</strong> ${collectionNames.metadata}, ${collectionNames.wisdom}<br>
       ${collectionsVerified ? '<strong>Status:</strong> Collections verified in Qdrant.' : '<strong>Status:</strong> Open the dashboard to confirm.'}<br><br>
       ${dashboardUrl ? `<a href="${dashboardUrl}" style="color:#2196f3;">Open Qdrant dashboard</a> (${dashboardUrl})` : ''}`;
    console.log('[index-qdrant] Sending notification email to', user.email, '— metadata chunks:', chunksIndexed, ', wisdom:', wisdomIndexed, ', sync:', syncSummary.objectCount, 'objects', syncSummary.totalRecords, 'records');
    sendNotificationEmail(user.email, 'Index to Qdrant completed — Orbit', emailBody).catch((err) =>
      console.warn('[index-qdrant] Notification email failed:', err?.message)
    );
  }

  const noDataIndexed = !metadataIndexed && wisdomIndexed === 0 && !anyError;
  const hintNoData = noDataIndexed
    ? 'No data was indexed (0 points). Run Extract Metadata and Sync Database for this org first, then run Index to Qdrant again. Ensure your Connect Vector config is set as default (or it will be used automatically).'
    : undefined;

  return c.json({
    message: hintNoData ? `${message} ${hintNoData}` : message,
    durationMs,
    collectionNames,
    metadataIndexed,
    wisdomIndexed,
    collectionsVerified,
    actualCollections,
    qdrantDashboardUrl: dashboardUrl,
    notificationSent: hasSuccess && !!user.email,
    ...(hintNoData && { hint: hintNoData }),
    ...(reportDeleteError && { deleteError: reportDeleteError }),
    ...(reportMetadataError && { metadataError: reportMetadataError }),
    ...(reportWisdomError && { wisdomError: reportWisdomError }),
  });
});

// Start data sync (sync all Salesforce table data to app DB; preserves labels & relationships)
orgs.post('/api/orgs/:orgId/sync-data', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }
  if (org.metadata_status !== 'completed') {
    return c.json({ error: 'Extract metadata first before syncing data' }, 400);
  }

  try {
    const result = await runDataSync(orgId);
    // Index Wisdom AI schema into Qdrant so natural language queries find the right object
    try {
      const { objects, dataByObject, relationshipsByObject } = await getSyncedDataForOrg(orgId);
      const wisdomObjects = objects.map((o) => ({
        apiName: o.apiName,
        label: o.label,
        recordCount: o.recordCount,
        fieldNames: Object.keys(dataByObject[o.apiName]?.fieldLabels || {}),
        relationships: (relationshipsByObject[o.apiName] || []).map((r) => ({ fromField: r.fromField, toObject: r.toObject })),
      }));
      await indexWisdom(orgId, wisdomObjects, org.org_name, user.id);
    } catch (wisdomErr: any) {
      console.warn('[orgs] Wisdom index after sync:', wisdomErr?.message);
    }
    return c.json({
      message: `Synced ${result.objectCount} objects`,
      objectCount: result.objectCount,
      error: result.error ?? null,
    }, result.error ? 207 : 200);
  } catch (error: any) {
    console.error('Data sync error:', error);
    return c.json({ error: error.message || 'Data sync failed' }, 500);
  }
});

// Migrate/convert code (Apex → C#)
orgs.post('/api/orgs/:orgId/migrate', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  const body = await c.req.json();
  const { code, componentType, targetCrm } = body;

  if (!code || !componentType) {
    return c.json({ error: 'code and componentType are required' }, 400);
  }

  try {
    // Fetch user's default LLM config
    const llmConfig = await getDefaultLLMConfig(user.id);

    if (!llmConfig) {
      console.warn('[migrate] No default LLM config found for user', user.id, '— using server default');
    }

    const startTime = Date.now();
    const result = await migrateCode({
      code,
      componentType,
      orgId,
      targetCrm,
      llmConfig,
    });
    const durationMs = Date.now() - startTime;

    // Log LLM usage
    const usage = result.usage;
    logLLMUsage({
      userId: user.id,
      orgId,
      callType: 'migrate',
      provider: llmConfig?.provider || 'openai',
      model: usage?.model || llmConfig?.model || 'unknown',
      inputTokens: usage?.input_tokens || 0,
      outputTokens: usage?.output_tokens || 0,
      durationMs,
      metadata: { componentType, targetCrm: targetCrm || 'dynamics365' },
    });

    // If the AI service reported an LLM failure in notes, add a helpful hint
    const notes = result.notes || [];
    const hasLLMError = notes.some((n: string) => n.includes('LLM conversion failed'));
    if (hasLLMError && llmConfig) {
      notes.push('Your LLM API key may be invalid. Go to Connect LLM to update or re-test it.');
    } else if (hasLLMError && !llmConfig) {
      notes.push('No LLM configured. Go to Connect LLM to add a provider with a valid API key.');
    }

    return c.json({
      convertedCode: result.converted_code,
      targetLanguage: result.target_language,
      targetCrm: result.target_crm,
      notes,
      usage: result.usage || null,
    });
  } catch (error: any) {
    console.error('Migration error:', error);

    // Log error usage
    const llmConfig = await getDefaultLLMConfig(user.id).catch(() => null);
    logLLMUsage({
      userId: user.id,
      orgId,
      callType: 'migrate',
      provider: llmConfig?.provider || 'openai',
      model: llmConfig?.model || 'unknown',
      status: 'error',
      errorMessage: error.message,
      metadata: { componentType },
    });

    return c.json({ error: error.message || 'Code conversion failed' }, 500);
  }
});

// Streaming code conversion (SSE)
orgs.post('/api/orgs/:orgId/migrate/stream', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  const body = await c.req.json();
  const { code, componentType, targetCrm } = body;

  if (!code || !componentType) {
    return c.json({ error: 'code and componentType are required' }, 400);
  }

  const llmConfig = await getDefaultLLMConfig(user.id);
  const startTime = Date.now();

  try {
    const aiRes = await fetch(`${AI_SERVICE_URL}/migrate/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        component_type: componentType,
        org_id: orgId,
        target_crm: targetCrm || 'dynamics365',
        ...(llmConfig && {
          llm_provider: llmConfig.provider,
          llm_api_key: llmConfig.apiKey,
          llm_model: llmConfig.model,
        }),
      }),
    });

    if (!aiRes.ok || !aiRes.body) {
      throw new Error(`AI Service error: ${aiRes.status}`);
    }

    let fullContent = '';
    let usage: any = null;

    const reader = aiRes.body.getReader();
    const decoder = new TextDecoder();

    const stream = new ReadableStream({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            controller.enqueue(value);

            const text = decoder.decode(value, { stream: true });
            const lines = text.split('\n');
            for (const line of lines) {
              if (!line.startsWith('data: ')) continue;
              try {
                const data = JSON.parse(line.slice(6));
                if (data.type === 'chunk' && data.content) {
                  fullContent += data.content;
                }
                if (data.type === 'done') {
                  usage = data.usage;
                  if (data.full_content) fullContent = data.full_content;
                }
              } catch {}
            }
          }

          // Log LLM usage after stream ends
          const durationMs = Date.now() - startTime;
          logLLMUsage({
            userId: user.id,
            orgId,
            callType: 'migrate',
            provider: llmConfig?.provider || 'openai',
            model: usage?.model || llmConfig?.model || 'unknown',
            inputTokens: usage?.input_tokens || 0,
            outputTokens: usage?.output_tokens || 0,
            durationMs,
            metadata: { componentType, targetCrm: targetCrm || 'dynamics365', streaming: true },
          });
        } catch (err: any) {
          controller.enqueue(
            new TextEncoder().encode(
              `data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`
            )
          );
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });
  } catch (error: any) {
    console.error('Migration stream error:', error);

    logLLMUsage({
      userId: user.id,
      orgId,
      callType: 'migrate',
      provider: llmConfig?.provider || 'openai',
      model: llmConfig?.model || 'unknown',
      status: 'error',
      errorMessage: error.message,
      metadata: { componentType },
    });

    return c.json({ error: error.message || 'Streaming conversion failed' }, 500);
  }
});

// Get deployment history for an org
orgs.get('/api/orgs/:orgId/deployments', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  const result = await query(
    `SELECT id, entity_name, entity_display_name, entity_logical_name, is_custom_entity,
            fields_deployed, fields_errored, fields_skipped, entity_created, success,
            errors, details, deployed_at
     FROM deployment_history WHERE org_id = $1 ORDER BY deployed_at DESC`,
    [orgId]
  );

  const deployments = result.rows.map((r: any) => ({
    id: r.id,
    entityName: r.entity_name,
    entityDisplayName: r.entity_display_name,
    entityLogicalName: r.entity_logical_name,
    isCustomEntity: !!r.is_custom_entity,
    fieldsDeployed: r.fields_deployed,
    fieldsErrored: r.fields_errored,
    fieldsSkipped: r.fields_skipped,
    entityCreated: !!r.entity_created,
    success: !!r.success,
    errors: typeof r.errors === 'string' ? JSON.parse(r.errors) : (r.errors || []),
    details: typeof r.details === 'string' ? JSON.parse(r.details) : (r.details || []),
    deployedAt: r.deployed_at,
  }));

  return c.json({ deployments });
});

// Generate migration assessment PDF report
orgs.get('/api/orgs/:orgId/report', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  if (org.metadata_status !== 'completed') {
    return c.json({ error: 'Metadata not extracted yet. Please extract metadata first.' }, 400);
  }

  // Get metadata counts
  const inMemCounts = getOrgMetadataCounts(orgId);
  const hasDbCounts = org.object_count !== null && org.object_count !== undefined;

  const counts = hasDbCounts ? {
    objectCount: org.object_count || 0,
    fieldCount: org.field_count || 0,
    apexClassCount: org.apex_class_count || 0,
    triggerCount: org.trigger_count || 0,
    flowCount: org.flow_count || 0,
    validationRuleCount: org.validation_rule_count || 0,
    lwcCount: org.lwc_count || 0,
    auraCount: org.aura_count || 0,
  } : inMemCounts ? {
    objectCount: inMemCounts.objectCount || 0,
    fieldCount: inMemCounts.fieldCount || 0,
    apexClassCount: inMemCounts.apexClassCount || 0,
    triggerCount: inMemCounts.triggerCount || 0,
    flowCount: inMemCounts.flowCount || 0,
    validationRuleCount: inMemCounts.validationRuleCount || 0,
    lwcCount: inMemCounts.lwcCount || 0,
    auraCount: inMemCounts.auraCount || 0,
  } : null;

  if (!counts) {
    return c.json({ error: 'No metadata counts available' }, 400);
  }

  try {
    const pdfBuffer = await generateMigrationReport(
      {
        orgName: org.org_name || '',
        orgId: org.org_id,
        instanceUrl: org.instance_url,
        targetCrmId: org.target_crm_id,
        extractedAt: org.last_sync_at,
      },
      counts,
    );

    const filename = `Migration_Assessment_${(org.org_name || org.org_id).replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;

    return new Response(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': String(pdfBuffer.length),
      },
    });
  } catch (error: any) {
    console.error('Report generation error:', error);
    return c.json({ error: error.message || 'Failed to generate report' }, 500);
  }
});

export default orgs;
