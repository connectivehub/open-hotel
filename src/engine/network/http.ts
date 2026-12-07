/**
 * HTTP auth client for the orion-emulator OAuth2 endpoints, plus token/ticket
 * storage. Lives in `src/engine/network` next to `SocketClient` so the login
 * view, the navigator and the game view share one auth state.
 *
 * Real flow (A1 client half):
 *   1. POST /oauth/token  (grant_type=password)  -> access_token  -> sessionStorage
 *   2. POST /oauth/exchange?type=auth_ticket  (Authorization: Bearer <token>)
 *      -> auth_ticket -> sessionStorage -> SocketClient.connect(..., ticket)
 *
 * GET /rooms (navigator, U1) sends the stored access_token as a Bearer token.
 *
 * Until emulator WP-A (Megan's `getAccessToken` fix) lands, password-grant
 * tokens cannot pass `OAuthGuard`, so step 2 and GET /rooms fail with 401.
 * The client wires the real path regardless; see login.vue for the temporary
 * dev ticket bypass used to test socket/chat in the meantime.
 */

const BASE_URL = process.env.EMULATOR_URL || 'http://localhost:3000'
const CLIENT_ID = process.env.OAUTH_CLIENT_ID || 'DefaultOrionClientId'
const CLIENT_SECRET = process.env.OAUTH_CLIENT_SECRET || 'B0bB4'

const TOKEN_KEY = 'open-hotel.access_token'
const TICKET_KEY = 'open-hotel.auth_ticket'

export interface TokenResponse {
  access_token: string
  refresh_token?: string
  expires?: number
}

export interface ExchangeResponse {
  auth_ticket: string
}

export class AuthService {
  private token: string | null = null
  private ticket: string | null = null

  constructor() {
    // Restore across page refreshes within the same tab.
    this.token = sessionStorage.getItem(TOKEN_KEY) || null
    this.ticket = sessionStorage.getItem(TICKET_KEY) || null
  }

  getToken(): string | null {
    return this.token
  }

  getTicket(): string | null {
    return this.ticket
  }

  isLoggedIn(): boolean {
    return !!this.token
  }

  /** Headers to attach to authenticated GET/POST calls (e.g. GET /rooms). */
  authHeaders(): Record<string, string> {
    return this.token ? { Authorization: `Bearer ${this.token}` } : {}
  }

  async login(username: string, password: string): Promise<TokenResponse> {
    const body = new URLSearchParams()
    body.set('grant_type', 'password')
    body.set('username', username)
    body.set('password', password)
    body.set('client_id', CLIENT_ID)
    body.set('client_secret', CLIENT_SECRET)

    const res = await fetch(`${BASE_URL}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(`Login failed (${res.status}): ${text || res.statusText}`)
    }

    const data = (await res.json()) as TokenResponse
    if (!data.access_token) throw new Error('Login succeeded but no access_token was returned')

    this.setToken(data.access_token)
    return data
  }

  /** Mint an auth_ticket for the current access_token and store it. */
  async exchange(): Promise<ExchangeResponse> {
    if (!this.token) throw new Error('No access token; log in first')

    const res = await fetch(`${BASE_URL}/oauth/exchange?type=auth_ticket`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.token}` },
    })

    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(`auth_ticket exchange failed (${res.status}): ${text || res.statusText}`)
    }

    const data = (await res.json()) as ExchangeResponse
    if (!data.auth_ticket) throw new Error('Exchange succeeded but no auth_ticket was returned')

    this.setTicket(data.auth_ticket)
    return data
  }

  setToken(value: string) {
    this.token = value
    sessionStorage.setItem(TOKEN_KEY, value)
  }

  setTicket(value: string) {
    this.ticket = value
    sessionStorage.setItem(TICKET_KEY, value)
  }

  logout() {
    this.token = null
    this.ticket = null
    sessionStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem(TICKET_KEY)
  }
}

export const auth = new AuthService()
