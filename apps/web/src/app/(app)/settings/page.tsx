'use client';

import { useSession } from 'next-auth/react';
import { Settings, User } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';

export default function SettingsPage() {
  const { data: session } = useSession();

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6 flex items-center gap-2">
        <Settings className="h-6 w-6" />
        Settings
      </h1>

      {/* Profile */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Your account information</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarImage src={session?.user?.image || ''} />
              <AvatarFallback className="text-lg">
                {session?.user?.name?.charAt(0) || 'U'}
              </AvatarFallback>
            </Avatar>
            <div>
              <h3 className="text-lg font-medium">{session?.user?.name}</h3>
              <p className="text-sm text-muted-foreground">{session?.user?.email}</p>
              <div className="flex gap-2 mt-1">
                <Badge variant="secondary">{session?.user?.role || 'user'}</Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Account Info */}
      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Account details and preferences</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex justify-between items-center py-2 border-b">
            <div>
              <p className="font-medium">Authentication</p>
              <p className="text-sm text-muted-foreground">Google OAuth</p>
            </div>
            <Badge>Connected</Badge>
          </div>
          <div className="flex justify-between items-center py-2 border-b">
            <div>
              <p className="font-medium">Plan</p>
              <p className="text-sm text-muted-foreground">Current subscription plan</p>
            </div>
            <Badge variant="outline">Free</Badge>
          </div>
          <div className="flex justify-between items-center py-2">
            <div>
              <p className="font-medium">Role</p>
              <p className="text-sm text-muted-foreground">Your access level</p>
            </div>
            <Badge variant="secondary">{session?.user?.role || 'user'}</Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
