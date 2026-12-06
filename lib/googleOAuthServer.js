import { createClient } from '@supabase/supabase-js'
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('Konfigurasi Supabase server belum lengkap.')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

const ALLOWED_OAUTH_ORIGINS = new Set([
  'https://food-program-management-system.vercel.app',
  'https://food-program-management-system-git-feat-3cdea8-sekolah-relawan.vercel.app',
  'http://localhost:3000',
])

export function getOAuthOrigin(requestUrl) {
  const origin = new URL(requestUrl).origin
  if (!ALLOWED_OAUTH_ORIGINS.has(origin)) throw new Error('Domain aplikasi tidak diizinkan untuk OAuth.')
  return origin
}

export function getOAuthRedirectUri(requestUrl) {
  return `${getOAuthOrigin(requestUrl)}/api/google/callback`
}

export function getOAuthConfig() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_OAUTH_STATE_SECRET, GOOGLE_TOKEN_ENCRYPTION_KEY } = process.env
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_OAUTH_STATE_SECRET || !GOOGLE_TOKEN_ENCRYPTION_KEY) {
    throw new Error('Konfigurasi Google OAuth belum lengkap di Environment Variables.')
  }
  const key = Buffer.from(GOOGLE_TOKEN_ENCRYPTION_KEY, 'base64')
  if (key.length !== 32) throw new Error('GOOGLE_TOKEN_ENCRYPTION_KEY harus berupa base64 dari 32 byte.')
  if (GOOGLE_OAUTH_STATE_SECRET.length < 32) throw new Error('GOOGLE_OAUTH_STATE_SECRET minimal 32 karakter.')
  return { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET, stateSecret: GOOGLE_OAUTH_STATE_SECRET, encryptionKey: key }
}

export function signState(payload, secret) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  const sig = createHmac('sha256', secret).update(body).digest('base64url')
  return body + '.' + sig
}

export function verifyState(value, secret) {
  if (typeof value !== 'string' || value.length > 4096) throw new Error('State OAuth tidak valid.')
  const [body, signature, extra] = value.split('.')
  if (!body || !signature || extra) throw new Error('State OAuth tidak valid.')
  const expected = createHmac('sha256', secret).update(body).digest()
  const actual = Buffer.from(signature, 'base64url')
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error('State OAuth tidak valid.')
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'))
  if (!payload.uid || !payload.nonce || !Number.isFinite(payload.exp) || payload.exp < Date.now()) throw new Error('Sesi OAuth kedaluwarsa. Silakan coba lagi.')
  return payload
}

export function encryptRefreshToken(token, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64')).join('.')
}

export function decryptRefreshToken(value, key) {
  const [iv, tag, encrypted] = String(value || '').split('.').map((part) => Buffer.from(part, 'base64'))
  if (!iv || !tag || !encrypted) throw new Error('Token Google tersimpan tidak valid.')
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
}
