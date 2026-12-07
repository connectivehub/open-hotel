<template>
  <div id="login">
    <div class="login-card">
      <h1>Open Hotel</h1>
      <p class="login-subtitle">Sign in to your hotel account</p>

      <form @submit.prevent="signIn">
        <div class="field">
          <label for="username">Username</label>
          <input id="username" v-model="username" type="text" autocapitalize="none" />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <input id="password" v-model="password" type="password" />
        </div>
        <button class="btn-login" :disabled="loading" @click="signIn">
          {{ loading ? 'Signing in...' : 'Sign in' }}
        </button>
        <div v-if="error" class="error">{{ error }}</div>
      </form>

      <p class="hint">
        Seeded users: <b>demo</b> / demo123 &bull; <b>luna</b> / luna123 &bull; <b>max</b> / max123
      </p>

      <!-- TEMPORARY dev bypass until emulator WP-A (OAuth getAccessToken fix) lands.
           Posts to /oauth/token and /oauth/exchange work, but the guard rejects
           issued tokens until then. This bypass connects the socket directly
           with a seeded auth_ticket so chat + rooms can be tested. Remove it
           once WP-A is deployed. -->
      <details class="dev-bypass">
        <summary>Dev bypass — connect with a manual auth_ticket (temporary)</summary>
        <div class="field">
          <label for="manual-ticket">auth_ticket</label>
          <input
            id="manual-ticket"
            v-model="manualTicket"
            type="text"
            placeholder="seed-ticket-demo"
          />
        </div>
        <button class="btn-ticket" :disabled="loading" @click="connectWithTicket">
          Connect with ticket
        </button>
        <p class="dev-note">Skips /oauth/token and /oauth/exchange. Testing only; remove when WP-A lands.</p>
      </details>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import { auth, client } from '../../engine/network'

const EMULATOR_URL = process.env.EMULATOR_URL || 'http://localhost:3000'

@Component({ name: 'LoginView' })
export default class LoginView extends Vue {
  username = ''
  password = ''
  manualTicket = 'seed-ticket-demo'
  loading = false
  error: string | null = null

  async signIn() {
    this.error = null
    this.loading = true
    try {
      // 1) username/password -> POST /oauth/token -> store access token (A1)
      await auth.login(this.username, this.password)
      // 2) POST /oauth/exchange?type=auth_ticket (Bearer) -> store auth_ticket
      await auth.exchange()
      // 3) socket.io /game with the ticket, then enter the hotel
      await client.connect(EMULATOR_URL, auth.getTicket()!)
      console.log('[login] connected, socketId =', client.socketId)
      this.$router.replace('/splash')
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err)
      console.error('[login] sign in failed', err)
    } finally {
      this.loading = false
    }
  }

  /** Temporary workaround: connect the socket with a raw auth_ticket, no OAuth. */
  async connectWithTicket() {
    this.error = null
    this.loading = true
    try {
      auth.setTicket(this.manualTicket || 'seed-ticket-demo')
      await client.connect(EMULATOR_URL, auth.getTicket()!)
      console.log('[login] connected with manual ticket, socketId =', client.socketId)
      this.$router.replace('/splash')
    } catch (err) {
      this.error = err instanceof Error ? err.message : String(err)
      console.error('[login] manual connect failed', err)
    } finally {
      this.loading = false
    }
  }
}
</script>

<style lang="stylus" scoped>
#login {
  width: 100%;
  height: 100%;
  background: #070a0e;
  display: flex;
  align-items: center;
  justify-content: center;
}

.login-card {
  background: #fff;
  padding: 2em;
  border-radius: 8px;
  width: 320px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.4);
}

h1 {
  margin: 0 0 4px 0;
  font-size: 26px;
  color: #111;
}

.login-subtitle {
  margin: 0 0 1.5em 0;
  color: #666;
  font-size: 14px;
}

.field {
  margin: 0 0 1em 0;
  label {
    display: block;
    font-size: 13px;
    color: #333;
    margin-bottom: 4px;
  }
  input {
    width: 100%;
    padding: 8px 10px;
    border: 1px solid #ccc;
    border-radius: 4px;
    box-sizing: border-box;
    font-size: 14px;
  }
}

button.btn-login {
  width: 100%;
  padding: 10px;
  margin-top: 0.5em;
  background: #000;
  color: #fff;
  border: none;
  border-radius: 4px;
  font-size: 15px;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.error {
  color: #c00;
  font-size: 13px;
  margin-top: 0.75em;
}

.hint {
  margin: 1em 0 0 0;
  font-size: 12px;
  color: #666;
  b {
    color: #111;
  }
}

details.dev-bypass {
  margin-top: 1.5em;
  padding-top: 1em;
  border-top: 1px dashed #bbb;
}

summary {
  font-size: 12px;
  color: #9a3a3a;
  cursor: pointer;
  outline: none;
}

.dev-bypass .field {
  margin: 0.5em 0;
}

button.btn-ticket {
  width: 100%;
  padding: 8px;
  background: #f5f5f5;
  border: 1px solid #ccc;
  border-radius: 4px;
  font-size: 13px;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.dev-note {
  margin: 0.5em 0 0 0;
  font-size: 11px;
  color: #9a3a3a;
}
</style>
