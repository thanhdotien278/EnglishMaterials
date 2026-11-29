'use client';

import {
  inferAdditionalFields,
  usernameClient,
} from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import type { AppAuth } from '@/lib/auth';

export const authClient = createAuthClient({
  plugins: [usernameClient(), inferAdditionalFields<AppAuth>()],
});
