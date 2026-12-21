import type { MetadataRoute } from 'next';
import { env } from '~/server/config/env';

/** Public pages only (the signed-in area and the API are disallowed in robots.ts). */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: env.APP_URL, changeFrequency: 'monthly' }];
}
