import { NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'
import { getOAuthConfig, getOAuthRedirectUri, getSupabaseAdmin, signState } from '@/lib/googleOAuthServer'
import { createClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'

export async function POST(request) {
  try {
    const authHeader = request.headers.get('authorization') || ''
    const accessToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    if (!accessToken) return NextResponse.json({ error: 'Silakan login ke FPMS terlebih dahulu.' }, { status: 401 })

    const authClient = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    })
    const { data: { user }, error } = await authClient.auth.getUser(accessToken)
    if (error || !user) return NextResponse.json({ error: 'Sesi FPMS tidak valid. Silakan login ulang.' }, { status: 401 })

    // FPMS v45: Leaders terdaftar di public.leaders; akun authenticated non-Leaders
    // adalah PIC menurut model akses v44. Gunakan RPC is_leader() yang sudah ada.
    const { data: isLeader, error: roleError } = await authClient.rpc('is_leader')
    if (roleError || typeof isLeader !== 'boolean') {
      return NextResponse.json({ error: 'Tidak dapat memverifikasi peran akun FPMS.' }, { status: 403 })
    }

    const config = getOAuthConfig()
    const redirectUri = getOAuthRedirectUri(request.url)
    const admin = getSupabaseAdmin()
    const { error: cleanupError } = await admin
      .from('rab_google_oauth_state')
      .delete()
      .lt('expires_at', new Date().toISOString())
    if (cleanupError) throw cleanupError

    const nonce = randomBytes(24).toString('base64url')
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString()
    const { error: stateError } = await admin.from('rab_google_oauth_state').insert({ nonce, user_id: user.id, expires_at: expiresAt })
    if (stateError) throw stateError

    const state = signState({
      uid: user.id,
      nonce,
      role: isLeader ? 'leader' : 'pic',
      exp: Date.now() + 10 * 60 * 1000,
    }, config.stateSecret)
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.file',
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: 'true',
      state,
    }).toString()
    return NextResponse.json({ url: url.toString() })
  } catch (error) {
    console.error('Google OAuth connect error:', error)
    return NextResponse.json({ error: error.message || 'Gagal memulai koneksi Google.' }, { status: 500 })
  }
}
