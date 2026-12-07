import { SocketClient } from './SocketClient'
export { SocketClient }
export type { ServerUser, RoomStatePayload, JoinResponse } from './SocketClient'
export { auth, AuthService } from './http'
export type { TokenResponse, ExchangeResponse } from './http'

/**
 * A very small pub/sub. The navigator (`all-rooms.vue`) uses it to ask the game
 * view to re-join another room without either component importing the other.
 */
export class Bus<T = any> {
  private listeners: Array<(value: T) => void> = []

  on(listener: (value: T) => void): () => void {
    this.listeners.push(listener)
    return () => {
      const i = this.listeners.indexOf(listener)
      if (i >= 0) this.listeners.splice(i, 1)
    }
  }

  emit(value: T): void {
    this.listeners.slice().forEach((listener) => listener(value))
  }
}

/** Emitted with a room `_key` when the navigator selects a different room. */
export const roomChange = new Bus<string>()

/** The single socket.io client shared by login, game view and chat. */
export const client = new SocketClient()

/** socket.id -> username, learned from `room:join` payloads. */
export const knownUsers: Record<string, string> = {}

/** socket.id of the local avatar, set after a successful `room:join`. */
export let localUserId: string | null = null

export function setLocalUser(id: string, name: string): void {
  localUserId = id
  knownUsers[id] = name
}
