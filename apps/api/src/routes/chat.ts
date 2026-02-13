import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import { query } from '../services/database';
import { getOrgById } from '../services/org';
import { chatWithAI } from '../services/ai';
import { getDefaultLLMConfig } from '../services/llm';

const chat = new Hono();

// Send chat message
chat.post('/api/chat', authMiddleware, async (c) => {
  const user = c.get('user');
  const body = await c.req.json();
  const { message, orgId, sessionId, targetCrm } = body;

  if (!message || !orgId) {
    return c.json({ error: 'Message and orgId are required' }, 400);
  }

  const org = await getOrgById(orgId, user.id);
  if (!org) {
    return c.json({ error: 'Org not found' }, 404);
  }

  let currentSessionId = sessionId;

  // Create new session if needed
  if (!currentSessionId) {
    const sessionResult = await query(
      `INSERT INTO chat_sessions (user_id, org_id, title) VALUES ($1, $2, $3) RETURNING id`,
      [user.id, orgId, message.substring(0, 100)]
    );
    currentSessionId = sessionResult.rows[0].id;
  }

  // Save user message
  await query(
    'INSERT INTO chat_messages (session_id, role, content) VALUES ($1, $2, $3)',
    [currentSessionId, 'user', message]
  );

  // Load conversation history
  const historyResult = await query(
    'SELECT role, content FROM chat_messages WHERE session_id = $1 ORDER BY created_at ASC LIMIT 20',
    [currentSessionId]
  );
  const history = historyResult.rows;

  try {
    // Fetch user's default LLM config
    const llmConfig = await getDefaultLLMConfig(user.id);

    const aiResponse = await chatWithAI({
      orgId,
      message,
      history,
      targetCrm,
      llmConfig,
    });

    // Save assistant response
    await query(
      'INSERT INTO chat_messages (session_id, role, content, sources) VALUES ($1, $2, $3, $4)',
      [currentSessionId, 'assistant', aiResponse.response, JSON.stringify(aiResponse.sources || [])]
    );

    return c.json({
      response: aiResponse.response,
      sessionId: currentSessionId,
      sources: aiResponse.sources || [],
    });
  } catch (error: any) {
    console.error('AI chat error:', error);
    return c.json({
      response: 'Sorry, the AI service is currently unavailable. Please try again later.',
      sessionId: currentSessionId,
      sources: [],
    });
  }
});

// Get chat sessions
chat.get('/api/chat/sessions', authMiddleware, async (c) => {
  const user = c.get('user');
  const orgId = c.req.query('orgId');

  const result = await query(
    `SELECT id, title, created_at, updated_at FROM chat_sessions
     WHERE user_id = $1 ${orgId ? 'AND org_id = $2' : ''}
     ORDER BY updated_at DESC LIMIT 50`,
    orgId ? [user.id, orgId] : [user.id]
  );

  return c.json({ sessions: result.rows });
});

// Get messages for a session
chat.get('/api/chat/sessions/:sessionId/messages', authMiddleware, async (c) => {
  const user = c.get('user');
  const sessionId = c.req.param('sessionId');

  const sessionCheck = await query(
    'SELECT id FROM chat_sessions WHERE id = $1 AND user_id = $2',
    [sessionId, user.id]
  );
  if (sessionCheck.rows.length === 0) {
    return c.json({ error: 'Session not found' }, 404);
  }

  const result = await query(
    'SELECT id, role, content, sources, created_at FROM chat_messages WHERE session_id = $1 ORDER BY created_at ASC',
    [sessionId]
  );

  return c.json({ messages: result.rows });
});

export default chat;
