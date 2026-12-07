<template>
  <div class="oh-chat">
    <div class="oh-chat-bar">Chat</div>

    <div class="oh-chat-messages" ref="messages">
      <div
        v-for="(m, i) in messages"
        :key="i"
        class="oh-chat-message"
        :class="{ 'oh-chat-own': m.own }"
      >
        <span class="oh-chat-from">{{ fromName(m) }}</span>
        <span class="oh-chat-text">{{ m.text }}</span>
        <span class="oh-chat-time">{{ time(m.timestamp) }}</span>
      </div>
      <div v-if="messages.length === 0" class="oh-chat-empty">No messages yet.</div>
    </div>

    <div class="oh-chat-composer">
      <input
        v-model="text"
        :disabled="!connected"
        @keydown.enter="send"
        placeholder="Say something…"
      />
      <button :disabled="!connected || !text" @click="send">Say</button>
      <div v-if="!connected" class="oh-chat-offline">Not connected to the emulator.</div>
    </div>
  </div>
</template>

<script lang="ts">
import { Component, Vue } from 'vue-property-decorator'
import { client, knownUsers, localUserId } from '../../../engine/network'

@Component({ name: 'OhChat' })
export default class Chat extends Vue {
  messages: Array<{ from: string; text: string; timestamp: number; own: boolean }> = []
  text = ''

  get connected(): boolean {
    return client.connected
  }

  get me(): string | null {
    return localUserId
  }

  created(): void {
    client.on('user:speak', this.onSpeak)
    // Learn remote users' names as they join (broadcast reaches us too).
    client.on('room:join', this.onRoomJoin)
  }

  beforeDestroy(): void {
    client.off('user:speak', this.onSpeak)
    client.off('room:join', this.onRoomJoin)
  }

  private onSpeak(payload: { from: string; text: string; timestamp: number }): void {
    const own = payload.from === this.me
    this.messages.push({
      from: payload.from,
      text: payload.text,
      timestamp: payload.timestamp,
      own,
    })
    this.scrollToBottom()
  }

  /** Remote join broadcasts carry the sender's username; keep names fresh. */
  private onRoomJoin(us: { socketId: string; user: { account: { username: string } } }): void {
    knownUsers[us.socketId] = us.user.account.username
  }

  private fromName(m: { from: string; own: boolean }): string {
    if (m.own) return 'You'
    return knownUsers[m.from] || m.from
  }

  private time(timestamp: number): string {
    return new Date(timestamp).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  private send(): void {
    if (!this.text || !this.connected) return
    client.emit('user:speak', { text: this.text })
    this.text = ''
  }

  private scrollToBottom(): void {
    const el = this.$refs.messages as HTMLElement | undefined
    if (el) el.scrollTop = el.scrollHeight
  }
}
</script>

<style lang="stylus" scoped>
.oh-chat {
  position: fixed;
  bottom: 96px;
  left: 10px;
  width: 300px;
  background: #fff;
  border: 1px solid #999;
  border-radius: 6px;
  display: flex;
  flex-flow: column;
  height: 240px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
  z-index: 1100;
  font-family: Tahoma, Geneva, sans-serif;
}

.oh-chat-bar {
  background: #e8e8e8;
  padding: 6px 10px;
  font-weight: bold;
  font-size: 14px;
  border-bottom: 1px solid #999;
  border-top-left-radius: 6px;
  border-top-right-radius: 6px;
}

.oh-chat-messages {
  flex: 1;
  overflow-y: auto;
  padding: 6px 10px;
  font-size: 13px;
}

.oh-chat-message {
  display: flex;
  margin: 0 0 6px 0;
  word-wrap: break-word;

  .oh-chat-from {
    font-weight: bold;
    margin-right: 4px;
    min-width: 24px;
  }

  .oh-chat-text {
    flex: 1;
  }

  .oh-chat-time {
    margin-left: 6px;
    font-size: 11px;
    color: #888;
    white-space: nowrap;
  }

  &.oh-chat-own .oh-chat-from {
    color: #0b6e4f;
  }
}

.oh-chat-empty {
  padding: 6px 10px;
  font-size: 12px;
  color: #888;
}

.oh-chat-composer {
  display: flex;
  border-top: 1px solid #999;
  padding: 6px 10px;
  gap: 6px;

  input {
    flex: 1;
    padding: 6px 8px;
    border: 1px solid #ccc;
    border-radius: 4px;
    font-size: 13px;
  }

  button {
    padding: 6px 12px;
    border: 1px solid #999;
    border-radius: 4px;
    background: #fff;
    font-size: 13px;
    cursor: pointer;

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  }
}

.oh-chat-offline {
  padding: 4px 10px;
  font-size: 11px;
  color: #c00;
  border-top: 1px solid #999;
}
</style>
