'use client';

import { useEffect, useState } from 'react';
import { Settings, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useApi } from '@/hooks/useApi';
import { toast } from 'sonner';

interface SystemSetting {
  key: string;
  value: string;
  description: string;
}

export default function AdminSettingsPage() {
  const { apiFetch, isReady } = useApi();
  const [settings, setSettings] = useState<SystemSetting[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isReady) return;
    async function fetchSettings() {
      try {
        const data = await apiFetch('/api/admin/settings');
        setSettings(data.settings || []);
      } catch (error) {
        console.error('Failed to fetch settings:', error);
      }
    }
    fetchSettings();
  }, [apiFetch, isReady]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      });
      toast.success('Settings saved');
    } catch (error) {
      console.error('Save failed:', error);
      toast.error('Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
        <Settings className="h-6 w-6" />
        System Settings
      </h1>

      <Card>
        <CardHeader>
          <CardTitle>Configuration</CardTitle>
          <CardDescription>Manage application-wide settings</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {settings.length === 0 ? (
            <p className="text-muted-foreground text-sm py-4">No settings configured.</p>
          ) : (
            settings.map((setting, index) => (
              <div key={setting.key} className="space-y-2">
                <Label>{setting.key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}</Label>
                <Input
                  value={setting.value}
                  onChange={(e) => {
                    const updated = [...settings];
                    updated[index] = { ...setting, value: e.target.value };
                    setSettings(updated);
                  }}
                />
                <p className="text-xs text-muted-foreground">{setting.description}</p>
              </div>
            ))
          )}

          <Button onClick={handleSave} disabled={saving}>
            <Save className="mr-2 h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
