import type { MetadataRoute } from 'next';
import { getStagingBasicAuthConfig } from '@/lib/staging-auth';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const stagingAuth = getStagingBasicAuthConfig();
  if (stagingAuth.enabled) {
    return {
      rules: [
        {
          userAgent: '*',
          disallow: '/',
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/admin/',
          '/teacher/',
          '/api/',
          '/profile/',
          '/my-results/',
          '/writing/practice/',
          '/courses/open/',
          '/login',
          '/register',
          '/forgot-password',
          '/reset-password',
          '/account-inactive',
        ],
      },
    ],
  };
}
