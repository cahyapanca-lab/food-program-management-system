import { NextResponse } from 'next/server'
import { encryptRefreshToken, getOAuthConfig, getOAuthOrigin, getOAuthRedirectUri, getSupabaseAdmin, verifyState } from '@/lib/googleOAuthServer'

export const runtime = 'nodejs'

function backToRab(status, destination = '/pic/rab', requestUrl) {
  const safeDestination = destination === '/leaders' ? '/leaders' : '/pic/rab'
  const url = new URL(safeDestination, getOAuthOrigin(requestUrl))
  url.searchParams.set('google', status)
  return NextResponse.redirect(url)
}

export async function GET(request) {
  const params = new URL(request.url).searchParams
  let destination = '/pic/rab'
  try {
    const config = getOAuthConfig()
    const redirectUri = getOAuthRedirectUri(request.url)
    const payload = verifyState(params.get('state'), config.stateSecret)
    destination = payload.role === 'leader' ? '/leaders' : '/pic/rab'
    if (params.get('error')) return backToRab('cancelled', destination, request.url)

    const code = params.get('code')
    if (!code) throw new Error('Google tidak mengembalikan kode otorisasi.')

    const admin = getSupabaseAdmin()
    const { data: stateRow, error: stateError } = await admin
      .from('rab_google_oauth_state')
      .delete()
      .eq('nonce', payload.nonce)
      .eq('user_id', payload.uid)
      .gt('expires_at', new Date().toISOString())
      .select('nonce')
      .maybeSingle()
    if (stateError) throw stateError
    if (!stateRow) throw new Error('Sesi koneksi Google sudah digunakan atau kedaluwarsa. Silakan coba lagi.')

    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
      cache: 'no-store',
    })
    const tokens = await tokenResponse.json()
    if (!tokenResponse.ok) throw new Error(tokens.error_description || tokens.error || 'Google gagal menukar kode otorisasi.')

    const profileResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      cache: 'no-store',
    })
    const profile = await profileResponse.json()
    if (!profileResponse.ok || !profile.email) throw new Error('Tidak dapat membaca email akun Google.')

    const { data: previous, error: readError } = await admin
      .from('rab_google_sheets')
      .select('refresh_token_encrypted')
      .eq('user_id', payload.uid)
      .maybeSingle()
    if (readError) throw readError
    const refreshToken = tokens.refresh_token
      ? encryptRefreshToken(tokens.refresh_token, config.encryptionKey)
      : previous?.refresh_token_encrypted
    if (!refreshToken) throw new Error('Google tidak memberikan refresh token. Putuskan akses FPMS pada akun Google, lalu hubungkan ulang.')

    const { error: saveError } = await admin.from('rab_google_sheets').upsert({
      user_id: payload.uid,
      google_email: profile.email,
      google_subject: profile.id || null,
      refresh_token_encrypted: refreshToken,
      scopes: tokens.scope || '',
      connected_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' })
    if (saveError) throw saveError

    return backToRab('connected', destination, request.url)
  } catch (error) {
    console.error('Google OAuth callback error:', error)
    return backToRab('error', destination, request.url)
  }
}
