import { Hono } from 'hono';
import { randomBytes, createHash, randomUUID } from 'crypto';
import { updateOrgConnection, getOrgCredentials } from '../services/org';
import { startMetadataExtraction } from '../services/metadata-extractor';

const salesforce = new Hono();

// ─── PKCE Store (in-memory; use Redis in production) ───
const pkceStore = new Map<string, { verifier: string; orgId: string; createdAt: number }>();

function generatePKCE() {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

function cleanupPKCEStore() {
  const now = Date.now();
  const maxAge = 10 * 60 * 1000; // 10 minutes
  for (const [state, data] of pkceStore.entries()) {
    if (now - data.createdAt > maxAge) {
      pkceStore.delete(state);
    }
  }
}

// Generate Salesforce OAuth URL with PKCE
salesforce.post('/api/salesforce/authorize', async (c) => {
  try {
    const { orgId, clientId, instanceUrl, isSandbox } = await c.req.json();

    if (!orgId || !clientId || !instanceUrl) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    cleanupPKCEStore();

    // Generate PKCE
    const { verifier, challenge } = generatePKCE();
    const state = randomUUID();

    // Store verifier keyed by state
    pkceStore.set(state, { verifier, orgId, createdAt: Date.now() });

    // For sandbox orgs, use test.salesforce.com; for production use login.salesforce.com
    const isSandboxOrg = isSandbox || instanceUrl.includes('.sandbox.');
    const sfLoginUrl = isSandboxOrg
      ? 'https://test.salesforce.com'
      : 'https://login.salesforce.com';

    const redirectUri = `${process.env.API_URL || 'http://localhost:4000'}/api/auth/salesforce/callback`;

    const authUrl = new URL(`${sfLoginUrl}/services/oauth2/authorize`);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('scope', 'api refresh_token offline_access full');
    authUrl.searchParams.set('state', state);
    authUrl.searchParams.set('code_challenge', challenge);
    authUrl.searchParams.set('code_challenge_method', 'S256');

    return c.json({ authUrl: authUrl.toString(), state });
  } catch (error: any) {
    console.error('Authorize error:', error);
    return c.json({ error: error.message || 'Failed to generate auth URL' }, 500);
  }
});

// Salesforce OAuth callback
salesforce.get('/api/auth/salesforce/callback', async (c) => {
  const code = c.req.query('code');
  const state = c.req.query('state');
  const error = c.req.query('error');
  const errorDescription = c.req.query('error_description');
  const frontendUrl = process.env.APP_URL || 'http://localhost:3000';

  if (error) {
    console.error('Salesforce OAuth error:', error, errorDescription);
    return c.html(oauthResultPage(false, errorDescription || error, frontendUrl));
  }

  if (!code || !state) {
    return c.html(oauthResultPage(false, 'Missing authorization code or state', frontendUrl));
  }

  // Retrieve PKCE verifier
  const pkceData = pkceStore.get(state);
  if (!pkceData) {
    console.error('PKCE verifier not found for state:', state);
    return c.html(oauthResultPage(false, 'Invalid or expired OAuth state. Please try again.', frontendUrl));
  }

  pkceStore.delete(state);
  const { verifier: codeVerifier, orgId } = pkceData;

  try {
    const creds = await getOrgCredentials(orgId);
    if (!creds) {
      return c.html(oauthResultPage(false, 'Org not found', frontendUrl));
    }

    // Determine token endpoint — use test.salesforce.com for sandbox
    const isSandbox = creds.instanceUrl.includes('.sandbox.');
    const sfLoginUrl = isSandbox
      ? 'https://test.salesforce.com'
      : 'https://login.salesforce.com';

    const redirectUri = `${process.env.API_URL || 'http://localhost:4000'}/api/auth/salesforce/callback`;

    // Exchange code for tokens (with PKCE code_verifier)
    const tokenRes = await fetch(`${sfLoginUrl}/services/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }),
    });

    if (!tokenRes.ok) {
      const errBody = await tokenRes.text();
      console.error('Token exchange failed:', errBody);
      await updateOrgConnection(orgId, {
        connectionStatus: 'error',
        errorMessage: 'Token exchange failed',
      });
      return c.html(oauthResultPage(false, 'Token exchange failed', frontendUrl));
    }

    const tokenData = await tokenRes.json();

    // Get user info
    const userInfoRes = await fetch(`${tokenData.instance_url}/services/oauth2/userinfo`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userInfo = userInfoRes.ok ? await userInfoRes.json() : {};

    // Update org with tokens and info (do NOT overwrite user's Connection Name)
    await updateOrgConnection(orgId, {
      orgSfId: userInfo.organization_id || tokenData.id?.split('/')[4],
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token,
      sfUserId: userInfo.user_id,
      sfUsername: userInfo.preferred_username,
      connectionStatus: 'connected',
      errorMessage: '',
    });

    console.log(`Salesforce org connected: ${orgId}`);

    // Auto-trigger metadata extraction (fire-and-forget)
    startMetadataExtraction(orgId).catch((e) => {
      console.warn(`Auto-extraction failed for org ${orgId}:`, e.message);
    });

    return c.html(oauthResultPage(true, undefined, frontendUrl));
  } catch (err: any) {
    console.error('Salesforce callback error:', err);
    await updateOrgConnection(orgId, {
      connectionStatus: 'error',
      errorMessage: err.message,
    });
    return c.html(oauthResultPage(false, err.message, frontendUrl));
  }
});

// Returns an HTML page that sends a postMessage to the opener and closes the popup
function oauthResultPage(success: boolean, errorMessage?: string, frontendUrl?: string): string {
  const data = JSON.stringify({
    type: 'sf-oauth-result',
    success,
    error: errorMessage || null,
  });

  return `<!DOCTYPE html>
<html>
<head><title>Salesforce OAuth</title></head>
<body>
  <p>${success ? 'Connected successfully! This window will close...' : 'Connection failed: ' + (errorMessage || 'Unknown error')}</p>
  <script>
    if (window.opener) {
      window.opener.postMessage(${data}, '${frontendUrl || '*'}');
      setTimeout(function() { window.close(); }, 1500);
    } else {
      window.location.href = '${frontendUrl || 'http://localhost:3000'}/dashboard?${success ? 'connected=true' : 'error=sf_auth_failed'}';
    }
  </script>
</body>
</html>`;
}

export default salesforce;
