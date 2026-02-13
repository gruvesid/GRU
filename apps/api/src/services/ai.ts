const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

export interface LLMOverride {
  provider: string;
  apiKey: string;
  model: string;
}

export async function chatWithAI(data: {
  orgId: string;
  message: string;
  history?: { role: string; content: string }[];
  targetCrm?: string;
  llmConfig?: LLMOverride | null;
}) {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        org_id: data.orgId,
        message: data.message,
        history: data.history || [],
        target_crm: data.targetCrm || 'dynamics365',
        ...(data.llmConfig && {
          llm_provider: data.llmConfig.provider,
          llm_api_key: data.llmConfig.apiKey,
          llm_model: data.llmConfig.model,
        }),
      }),
    });

    if (!res.ok) {
      throw new Error(`AI Service error: ${res.status}`);
    }

    return res.json();
  } catch (error: any) {
    if (error?.cause?.code === 'ECONNREFUSED') {
      console.warn('[ai-service] AI service unavailable at', AI_SERVICE_URL);
      return {
        response: 'The AI service is not currently running. Please start the AI service (port 8000) and try again.',
        sources: [],
        target_crm: data.targetCrm || 'dynamics365',
      };
    }
    throw error;
  }
}

export async function indexMetadata(orgId: string, metadata: Record<string, unknown>) {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/index`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ org_id: orgId, metadata }),
    });

    if (!res.ok) {
      console.warn(`[ai-service] Index failed with status ${res.status}`);
      return { success: false, message: `Index error: ${res.status}` };
    }

    return res.json();
  } catch (error: any) {
    if (error?.cause?.code === 'ECONNREFUSED') {
      console.warn('[ai-service] AI service unavailable — skipping metadata indexing for org', orgId);
      return { success: false, message: 'AI service unavailable' };
    }
    throw error;
  }
}

export async function migrateCode(data: {
  code: string;
  componentType: string;
  orgId: string;
  targetCrm?: string;
  llmConfig?: LLMOverride | null;
}) {
  const res = await fetch(`${AI_SERVICE_URL}/migrate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: data.code,
      component_type: data.componentType,
      org_id: data.orgId,
      target_crm: data.targetCrm || 'dynamics365',
      ...(data.llmConfig && {
        llm_provider: data.llmConfig.provider,
        llm_api_key: data.llmConfig.apiKey,
        llm_model: data.llmConfig.model,
      }),
    }),
  });

  if (!res.ok) {
    throw new Error(`AI Service migrate error: ${res.status}`);
  }

  return res.json();
}

export async function deleteOrgVectors(orgId: string) {
  try {
    const res = await fetch(`${AI_SERVICE_URL}/delete/${orgId}`, {
      method: 'DELETE',
    });

    if (!res.ok) {
      console.warn(`[ai-service] Delete vectors failed with status ${res.status}`);
      return { message: `Delete error: ${res.status}` };
    }

    return res.json();
  } catch (error: any) {
    if (error?.cause?.code === 'ECONNREFUSED') {
      console.warn('[ai-service] AI service unavailable — skipping vector deletion for org', orgId);
      return { message: 'AI service unavailable' };
    }
    throw error;
  }
}
