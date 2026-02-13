import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { createOrg, getOrgsByUser, getOrgById, deleteOrg, clearOrgMetadata } from '../services/org';
import { deleteOrgVectors, migrateCode } from '../services/ai';
import { startMetadataExtraction, getOrgMetadata, getOrgMetadataCounts } from '../services/metadata-extractor';
import { getDefaultLLMConfig } from '../services/llm';
import { generateMigrationReport } from '../services/report-generator';
import { query } from '../services/database';

const orgs = new Hono();

// List user's orgs
orgs.get('/api/orgs', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgList = await getOrgsByUser(user.id);
  return c.json({
    orgs: orgList.map((o: any) => ({
      id: o.id,
      orgId: o.org_id,
      orgName: o.org_name,
      instanceUrl: o.instance_url,
      connectionStatus: o.connection_status,
      metadataStatus: o.metadata_status,
      lastSyncAt: o.last_sync_at,
      targetCrmId: o.target_crm_id,
      targetConnectionStatus: o.target_connection_status,
      createdAt: o.created_at,
    })),
  });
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

// Delete org
orgs.delete('/api/orgs/:orgId', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.param('orgId');

  try {
    await deleteOrgVectors(orgId);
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
    await deleteOrgVectors(orgId);
  } catch {
    // AI service might not be running
  }

  await clearOrgMetadata(orgId, user.id);
  return c.json({ message: 'Metadata cleared' });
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

  await startMetadataExtraction(orgId);

  return c.json({
    message: 'Extraction started',
    status: 'extracting',
  });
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

  return c.json({
    status: org.metadata_status,
    error: org.error_message || null,
    lastSync: org.last_sync_at || null,
  });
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

    const result = await migrateCode({
      code,
      componentType,
      orgId,
      targetCrm,
      llmConfig,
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
    return c.json({ error: error.message || 'Code conversion failed' }, 500);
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
