export interface SupabaseConfig {
  url: string
  publishableKey: string
  siteUrl: string
  configured: boolean
}

/**
 * Reads the public Supabase settings. The app is fully usable as a guest when
 * these are missing, so callers should check `configured` instead of assuming.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
  const publishableKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim()
  const rawSite = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').trim()
  const siteUrl = rawSite.replace(/\/+$/, '')
  const configured = /^https?:\/\/[^\s]+$/i.test(url) && publishableKey.length > 0
  return { url, publishableKey, siteUrl, configured }
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig().configured
}
