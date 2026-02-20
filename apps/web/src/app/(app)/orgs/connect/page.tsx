'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Cloud, ArrowLeft, ArrowRight, Building2, Lock, Info, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { useApi } from '@/hooks/useApi';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { OrbitLoader } from '@/components/orbit-loader';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const TARGET_CRMS = [
  { id: 'dynamics365', name: 'Microsoft Dynamics 365', icon: '🔷', hasConfig: true },
  { id: 'hubspot', name: 'HubSpot CRM', icon: '🟠', hasConfig: false },
  { id: 'zoho', name: 'Zoho CRM', icon: '🔴', hasConfig: false },
];

export default function ConnectOrgPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reconnectOrgId = searchParams.get('reconnect');
  const { apiFetch, isReady } = useApi();
  const [sfLoading, setSfLoading] = useState(false);
  const [d365Loading, setD365Loading] = useState(false);
  const [error, setError] = useState('');
  const [targetCrm, setTargetCrm] = useState('dynamics365');

  // Org ID created after first authorize
  const [createdOrgId, setCreatedOrgId] = useState<string | null>(null);

  // Connection statuses
  const [sfStatus, setSfStatus] = useState<'idle' | 'connected' | 'error'>('idle');
  const [d365Status, setD365Status] = useState<'idle' | 'connected' | 'error'>('idle');
  const [d365Info, setD365Info] = useState<string>('');

  const [form, setForm] = useState({
    orgName: '',
    clientId: '',
    clientSecret: '',
    instanceUrl: '',
  });

  const [d365Config, setD365Config] = useState({
    tenantId: '',
    clientId: '',
    clientSecret: '',
    environmentUrl: '',
  });

  // Listen for OAuth popup result
  const handleOAuthMessage = useCallback(
    (event: MessageEvent) => {
      if (event.data?.type !== 'sf-oauth-result') return;

      if (event.data.success) {
        setSfStatus('connected');
        setSfLoading(false);
      } else {
        setError(event.data.error || 'Salesforce connection failed');
        setSfStatus('error');
        setSfLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [handleOAuthMessage]);

  // Prefill form when reconnecting an existing org
  useEffect(() => {
    if (!reconnectOrgId || !isReady) return;
    apiFetch(`/api/orgs/${reconnectOrgId}`)
      .then((data: any) => {
        setForm((prev) => ({
          ...prev,
          orgName: data.orgName || '',
          instanceUrl: data.instanceUrl || '',
        }));
      })
      .catch(() => setError('Failed to load org details for reconnect'));
  }, [reconnectOrgId, isReady, apiFetch]);

  const selectedCrm = TARGET_CRMS.find((c) => c.id === targetCrm);

  /**
   * Create the org record (if not already created).
   * Returns the org ID.
   */
  const ensureOrg = async (): Promise<string> => {
    if (createdOrgId) return createdOrgId;

    const connectData = await apiFetch('/api/orgs/connect', {
      method: 'POST',
      body: JSON.stringify({
        clientId: form.clientId,
        clientSecret: form.clientSecret,
        instanceUrl: form.instanceUrl,
        targetCrm,
        orgName: form.orgName || undefined,
      }),
    });

    if (!connectData.org?.id) {
      throw new Error('Failed to create org');
    }

    setCreatedOrgId(connectData.org.id);
    return connectData.org.id;
  };

  /**
   * Authorize Salesforce — creates org (or reconnects existing) + opens OAuth popup
   */
  const handleAuthorizeSalesforce = async () => {
    if (!reconnectOrgId && !form.orgName.trim()) {
      setError('Please enter a Connection Name');
      return;
    }
    if (!form.clientId || !form.instanceUrl) {
      setError('Please fill in Client ID and Instance URL');
      return;
    }
    if (!reconnectOrgId && !form.clientSecret) {
      setError('Please fill in all Salesforce fields');
      return;
    }

    setSfLoading(true);
    setError('');

    try {
      let orgId: string;

      if (reconnectOrgId) {
        // Update credentials on existing org before re-authorizing
        await apiFetch(`/api/orgs/${reconnectOrgId}/credentials`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...(form.clientId && { clientId: form.clientId }),
            ...(form.clientSecret && { clientSecret: form.clientSecret }),
            instanceUrl: form.instanceUrl,
            ...(form.orgName && { orgName: form.orgName }),
          }),
        });
        orgId = reconnectOrgId;
      } else {
        orgId = await ensureOrg();
      }

      // Get PKCE auth URL
      const authorizeData = await apiFetch('/api/salesforce/authorize', {
        method: 'POST',
        body: JSON.stringify({
          orgId,
          clientId: form.clientId,
          instanceUrl: form.instanceUrl,
        }),
      });

      if (!authorizeData.authUrl) {
        throw new Error('Failed to generate authorization URL');
      }

      // Open OAuth popup
      const width = 600;
      const height = 700;
      const left = window.screenX + (window.outerWidth - width) / 2;
      const top = window.screenY + (window.outerHeight - height) / 2;

      const popup = window.open(
        authorizeData.authUrl,
        'salesforce-oauth',
        `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,resizable=yes`
      );

      if (popup) {
        const pollTimer = setInterval(() => {
          if (popup.closed) {
            clearInterval(pollTimer);
            // If status didn't get set via message, reset loading
            setTimeout(() => setSfLoading(false), 500);
          }
        }, 1000);
      } else {
        window.location.href = authorizeData.authUrl;
      }
    } catch (err: any) {
      setError(err.message);
      setSfStatus('error');
      setSfLoading(false);
    }
  };

  /**
   * Re-authorize Salesforce — reset status and allow re-connect
   */
  const handleReconnectSalesforce = () => {
    setSfStatus('idle');
    setError('');
  };

  /**
   * Authorize Dynamics 365 — creates org + server-side OAuth test
   */
  const handleAuthorizeD365 = async () => {
    if (!d365Config.tenantId || !d365Config.clientId || !d365Config.clientSecret || !d365Config.environmentUrl) {
      setError('Please fill in all Dynamics 365 fields');
      return;
    }

    if (!form.clientId || !form.clientSecret || !form.instanceUrl) {
      setError('Please fill in Salesforce fields first (required to create the org)');
      return;
    }

    if (!form.orgName.trim()) {
      setError('Please enter a Connection Name');
      return;
    }

    setD365Loading(true);
    setError('');
    setD365Info('');

    try {
      const orgId = await ensureOrg();

      const result = await apiFetch('/api/dynamics/authorize', {
        method: 'POST',
        body: JSON.stringify({
          orgId,
          tenantId: d365Config.tenantId,
          clientId: d365Config.clientId,
          clientSecret: d365Config.clientSecret,
          environmentUrl: d365Config.environmentUrl,
        }),
      });

      if (result.success) {
        setD365Status('connected');
        setD365Info(`Connected to ${result.environmentUrl}`);
      } else {
        throw new Error(result.error || 'D365 authorization failed');
      }
    } catch (err: any) {
      setError(err.message);
      setD365Status('error');
    } finally {
      setD365Loading(false);
    }
  };

  /**
   * Re-authorize D365 — reset status and allow re-connect
   */
  const handleReconnectD365 = () => {
    setD365Status('idle');
    setD365Info('');
    setError('');
  };

  // Both connected → show "Go to Dashboard"
  const bothConnected = sfStatus === 'connected' && (d365Status === 'connected' || targetCrm !== 'dynamics365');

  return (
    <div data-tour="tour-connect-org-content" className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
      <Button variant="ghost" className="mb-6" asChild>
        <Link href="/dashboard">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Dashboard
        </Link>
      </Button>

      <div className="mb-8">
        <h1 className="text-2xl font-bold">
          {reconnectOrgId ? 'Reconnect Salesforce Org' : 'Connect Organization'}
        </h1>
        <p className="text-muted-foreground mt-1">
          {reconnectOrgId
            ? 'Re-enter your Salesforce credentials and authorize the connection'
            : 'Configure your source Salesforce org and migration target'}
        </p>
      </div>

      {/* Error — at the top so user sees it immediately */}
      {error && (
        <Alert variant="destructive" className="mb-6">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Connection Name — full width, required */}
      <div className="mb-6">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Building2 className="h-5 w-5 text-primary" />
              </div>
              <div>
                <Label htmlFor="orgName" className="text-base font-semibold">
                  Connection Name{!reconnectOrgId && <span className="text-destructive"> *</span>}
                </Label>
                <p className="text-xs text-muted-foreground">
                  A friendly name to identify this migration project
                </p>
              </div>
            </div>
            <Input
              id="orgName"
              placeholder="e.g., Production Org Migration, Sandbox Testing"
              value={form.orgName}
              onChange={(e) => setForm({ ...form, orgName: e.target.value })}
              className="max-w-lg"
            />
          </CardContent>
        </Card>
      </div>

      {/* Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Left Panel — Source (Salesforce) */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-blue-50 rounded-lg">
                  <Cloud className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <CardTitle className="text-lg">Source System</CardTitle>
                  <p className="text-sm text-muted-foreground">Salesforce</p>
                </div>
              </div>
              {sfStatus === 'connected' && (
                <Badge className="bg-green-100 text-green-700 border-green-200">
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  Connected
                </Badge>
              )}
              {sfStatus === 'error' && (
                <Badge variant="destructive">
                  <XCircle className="h-3.5 w-3.5 mr-1" />
                  Failed
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="clientId">Connected App Client ID</Label>
              <Input
                id="clientId"
                placeholder="3MVG9..."
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="clientSecret">Client Secret</Label>
              <Input
                id="clientSecret"
                type="password"
                placeholder={reconnectOrgId ? 'Leave blank to keep existing secret' : 'Enter client secret'}
                value={form.clientSecret}
                onChange={(e) => setForm({ ...form, clientSecret: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="instanceUrl">Instance URL</Label>
              <Input
                id="instanceUrl"
                placeholder="https://yourorg.my.salesforce.com"
                value={form.instanceUrl}
                onChange={(e) => setForm({ ...form, instanceUrl: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Your Salesforce org&apos;s login URL (e.g., https://login.salesforce.com or
                https://yourorg.sandbox.my.salesforce.com for sandbox)
              </p>
            </div>

            {sfStatus === 'connected' ? (
              <div className="flex gap-2">
                <Button
                  type="button"
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                  disabled
                >
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Salesforce Connected
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleReconnectSalesforce}
                  title="Reconnect with updated credentials"
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                className="w-full bg-blue-600 hover:bg-blue-700"
                disabled={sfLoading || !isReady}
                onClick={handleAuthorizeSalesforce}
              >
                {sfLoading ? (
                  <OrbitLoader size="sm" />
                ) : (
                  <>
                    <Cloud className="mr-2 h-4 w-4" />
                    Authorize Salesforce
                  </>
                )}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Right Panel — Target CRM */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-50 rounded-lg">
                  <ArrowRight className="h-5 w-5 text-emerald-600" />
                </div>
                <div>
                  <CardTitle className="text-lg">Target System</CardTitle>
                  <p className="text-sm text-muted-foreground">Migration destination</p>
                </div>
              </div>
              {d365Status === 'connected' && (
                <Badge className="bg-green-100 text-green-700 border-green-200">
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                  Connected
                </Badge>
              )}
              {d365Status === 'error' && (
                <Badge variant="destructive">
                  <XCircle className="h-3.5 w-3.5 mr-1" />
                  Failed
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Target CRM</Label>
              <Select value={targetCrm} onValueChange={setTargetCrm}>
                <SelectTrigger>
                  <SelectValue placeholder="Select target CRM" />
                </SelectTrigger>
                <SelectContent>
                  {TARGET_CRMS.map((crm) => (
                    <SelectItem key={crm.id} value={crm.id}>
                      <span className="flex items-center gap-2">
                        <span>{crm.icon}</span>
                        <span>{crm.name}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* D365 Configuration */}
            {targetCrm === 'dynamics365' && (
              <>
                <div className="space-y-4 pt-2 border-t">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Azure AD App Registration Credentials</span>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="d365TenantId">Azure Tenant ID</Label>
                    <Input
                      id="d365TenantId"
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      value={d365Config.tenantId}
                      onChange={(e) =>
                        setD365Config({ ...d365Config, tenantId: e.target.value })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="d365ClientId">App Client ID</Label>
                    <Input
                      id="d365ClientId"
                      placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                      value={d365Config.clientId}
                      onChange={(e) =>
                        setD365Config({ ...d365Config, clientId: e.target.value })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="d365ClientSecret">App Client Secret</Label>
                    <Input
                      id="d365ClientSecret"
                      type="password"
                      placeholder="Enter client secret"
                      value={d365Config.clientSecret}
                      onChange={(e) =>
                        setD365Config({ ...d365Config, clientSecret: e.target.value })
                      }
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="d365EnvUrl">Environment URL</Label>
                    <Input
                      id="d365EnvUrl"
                      placeholder="https://your-org.crm8.dynamics.com"
                      value={d365Config.environmentUrl}
                      onChange={(e) =>
                        setD365Config({ ...d365Config, environmentUrl: e.target.value })
                      }
                    />
                  </div>
                </div>

                {d365Info && (
                  <div className="flex items-center gap-2 p-3 rounded-lg bg-green-50 text-sm text-green-700">
                    <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
                    <span>{d365Info}</span>
                  </div>
                )}

                {d365Status === 'connected' ? (
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                      disabled
                    >
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Dynamics 365 Connected
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleReconnectD365}
                      title="Reconnect with updated credentials"
                    >
                      <RefreshCw className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    className="w-full bg-emerald-600 hover:bg-emerald-700"
                    disabled={d365Loading || !isReady}
                    onClick={handleAuthorizeD365}
                  >
                    {d365Loading ? (
                      <OrbitLoader size="sm" />
                    ) : (
                      <>
                        <Lock className="mr-2 h-4 w-4" />
                        Authorize Dynamics 365
                      </>
                    )}
                  </Button>
                )}
              </>
            )}

            {/* Placeholder for other CRMs */}
            {targetCrm !== 'dynamics365' && (
              <div className="pt-2 border-t">
                <div className="flex items-center gap-2 p-4 rounded-lg bg-muted/50 text-sm text-muted-foreground">
                  <Info className="h-4 w-4 flex-shrink-0" />
                  <span>
                    {selectedCrm?.name} configuration will be available in a future update.
                    You can proceed with Salesforce authorization now.
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Go to Dashboard — appears when at least SF is connected */}
      {sfStatus === 'connected' && (
        <Button
          size="lg"
          className="w-full"
          onClick={() => router.push('/dashboard')}
        >
          {reconnectOrgId
            ? 'Salesforce Reconnected — '
            : bothConnected
            ? 'Both Systems Connected — '
            : ''}
          Go to Dashboard
          <ArrowRight className="ml-2 h-5 w-5" />
        </Button>
      )}
    </div>
  );
}
