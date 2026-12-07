import io from 'socket.io-client'

/** Shape of a user as broadcast/returned by the orion-emulator `/game` namespace. */
export interface ServerUser {
  position: [number, number]
  user: {
    account: { username: string }
    profile: { figure: string; gender: string; motto: string | null }
    auth_ticket: string
  }
  socketId: string
  pathBeingFollowed: [number, number][]
}

/** Room state payload returned by the `room:join` acknowledgement. */
export interface RoomStatePayload {
  room: any
  mobis: any[]
  users: ServerUser[]
}

/** Ack envelope the emulator sends for `room:join` / `user:walk`. */
export interface JoinResponse {
  status: number
  data?: any
  error?: string
}

/**
 * Minimal socket.io client for the orion-emulator `/game` namespace.
 *
 * The emulator's WSAdapter (`orion-emulator/src/lib/WsAdapter.ts`) authenticates
 * the socket via the `auth_ticket` query string and resolves it to a UserDTO
 * through `userService.findByAuthTicket`. Every subsequent socket event is
 * scoped to that user.
 */
export class SocketClient {
  private socket: any = null

  /** The id assigned by the socket.io server (used to identify the local avatar). */
  get socketId(): string | null {
    return this.socket ? this.socket.id : null
  }

  get connected(): boolean {
    return this.socket ? this.socket.connected : false
  }

  /**
   * Connect to the emulator `/game` namespace.
   * @param baseUrl e.g. 'http://localhost:3000'
   * @param authTicket a valid auth_ticket for an existing emulator user
   */
  connect(baseUrl: string, authTicket: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const socket = io(`${baseUrl}/game`, {
        query: { auth_ticket: authTicket },
        transports: ['polling', 'websocket'],
      })

      const onConnect = () => {
        this.socket = socket
        resolve(socket)
      }
      const onError = (err: any) => {
        this.socket = null
        reject(new Error(`socket connect error: ${err.message || err}`))
      }

      socket.on('connect', onConnect)
      socket.on('connect_error', onError)
    })
  }

  /**
   * Join a room. Resolves with the room state payload (room + mobis + users).
   * @param roomId the emulator room `_key`
   */
  joinRoom(roomId: string): Promise<RoomStatePayload> {
    return new Promise((resolve, reject) => {
      const socket = this.requiredSocket()
      socket.emit(
        'room:join',
        { roomId },
        (resp: JoinResponse) => {
          if (resp.status === 1 && resp.data) {
            resolve(resp.data)
          } else {
            reject(new Error(resp.error || 'room_join_failed'))
          }
        },
      )
    })
  }

  /** Request a walk path to `position`; resolves with the server-computed path. */
  walk(position: [number, number]): Promise<[number, number][]> {
    return new Promise((resolve, reject) => {
      const socket = this.requiredSocket()
      socket.emit(
        'user:walk',
        position,
        (resp: JoinResponse) => {
          if (resp.status === 1) resolve(resp.data)
          else reject(new Error(resp.error || 'walk_failed'))
        },
      )
    })
  }

  /** Advance one step along the current path (server rate-limits to 1 per 800 ms). */
  step() {
    this.requiredSocket().emit('user:step')
  }

  /** Leave a socket.io room (`rooms/<id>`). Used when switching rooms. */
  leaveRoom(roomId: string) {
    if (this.socket) {
      this.socket.leave(`rooms/${roomId}`)
    }
  }

  on(event: string, listener: (...args: any[]) => void) {
    this.requiredSocket().on(event, listener)
  }

  off(event: string, listener?: (...args: any[]) => void) {
    if (!this.socket) return
    if (listener) this.socket.off(event, listener)
    else this.socket.removeAllListeners(event)
  }

  /** Fire-and-forget event to the server (e.g. `user:speak`). */
  emit(event: string, ...args: any[]) {
    this.requiredSocket().emit(event, ...args)
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }
  }

  private requiredSocket(): any {
    if (!this.socket || !this.socket.connected) {
      throw new Error('socket.io is not connected')
    }
    return this.socket
  }
}
