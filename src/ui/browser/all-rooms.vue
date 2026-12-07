<template>
  <div style="flex: 1;">
    <div v-if="error" class="room-error">{{ error }}</div>

    <div v-else-if="!token" class="room-hint">
      Log in to see the room list.
    </div>

    <div v-else>
      <px-scrollview>
        <ul class="room-list">
          <li class="room-list-category">
            <div class="room-list-header">Rooms</div>
            <ul class="room-list">
              <li
                v-for="room in rooms"
                :key="room._key"
                class="room-list-item"
                @click="selectRoom(room)"
              >
                <div class="count-users text-center">{{ room.users_now }}</div>
                <p class="room-list-item-title">
                  {{ room.caption }}
                </p>
              </li>
            </ul>
          </li>
        </ul>
      </px-scrollview>
    </div>
  </div>
</template>

<script>
import { auth } from '../../engine/network/http'
import { client, roomChange } from '../../engine/network'

const EMULATOR_URL = process.env.EMULATOR_URL || 'http://localhost:3000'

export default {
  data() {
    return {
      rooms: [],
      loading: false,
      error: null,
      token: auth.getToken(),
    }
  },
  async created() {
    await this.fetchRooms()
  },
  methods: {
    async fetchRooms() {
      this.loading = true
      this.error = null
      try {
        const token = auth.getToken()
        if (!token) {
          this.error = 'Log in to see the room list.'
          return
        }
        const res = await fetch(`${EMULATOR_URL}/rooms`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            this.error =
              'GET /rooms rejected the token (401). The emulator OAuth guard '
              + 'fix (WP-A) is not landed yet; wire the real token once it is.'
          } else {
            this.error = `GET /rooms failed (${res.status})`
          }
          return
        }
        this.rooms = await res.json()
      } catch (err) {
        this.error = err && err.message ? err.message : String(err)
        console.error('[navigator] fetch rooms failed', err)
      } finally {
        this.loading = false
      }
    },
    selectRoom(room) {
      // Remember the choice and ask the game view to re-join that room.
      sessionStorage.setItem('open-hotel:room', room._key)
      roomChange.emit(room._key)
      console.log('[navigator] selected room', room.caption, '(', room._key, ')')
    },
  },
}
</script>

<style lang="stylus" scoped>
.room-list {
  margin-right: 0.25em;

  &-header {
    color: #3A7392;
    font-size: 16px;
    padding: 0.5em 0;
    position: sticky;
    top: 0;
    background: #FFF;
  }

  &-item {
    display: flex;
    align-items: center;
    padding: 2px;
    color: #000;
    cursor: pointer;

    &-title {
      flex: 1;
    }

    &:hover {
      background-color: #F0F0F0;
    }

    &:nth-child(2n+1) {
      background-color: #D5EDFF;
    }
  }
}

.room-error {
  padding: 1em;
  color: #c00;
  font-size: 13px;
  background: #fdecec;
  border: 1px solid #c00;
  border-radius: 4px;
  margin: 0.5em;
}

.room-hint {
  padding: 1.5em;
  color: #666;
  text-align: center;
  font-size: 14px;
}
</style>
