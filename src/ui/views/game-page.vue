<template>
  <canvas id="game"></canvas>
</template>
<script lang="ts">
import { Component, Provide, Vue } from 'vue-property-decorator'
import { Application } from '../../engine/Application'
import { ApplicationProvider } from '../../game/pixi/application.provider'
import { RoomProvider } from '../../game/room/room.provider'
import { Matrix } from '../../engine/lib/util/Matrix'
import { Sprite, Graphics } from 'pixi.js-legacy'
import { Loader } from '../../engine/loader'
import { gameRef } from '../../game'
import { ModuleRef } from 'injets'
import { GameModule } from '../../game/game.module'
import { RoomModule } from '../../game/room/room.module'
import {
  client,
  ServerUser,
  roomChange,
  setLocalUser,
  knownUsers,
} from '../../engine/network'
import { auth } from '../../engine/network/http'
import { IsoPoint } from '../../engine/lib/IsoPoint'
import { IUserModel } from '../../game/users/types'

const EMULATOR_URL = process.env.EMULATOR_URL || 'http://localhost:3000'
const DEFAULT_ROOM_ID = 'demo'

@Component({
  name: 'GameView',
})
export default class GameView extends Vue {
  @Provide() app: ApplicationProvider = gameRef.get(ApplicationProvider)
  @Provide() game = gameRef
  @Provide() room: RoomProvider = gameRef.get(RoomProvider)
  @Provide() loader: Loader = gameRef.get(Loader)

  isLoaded = false
  isMounted = false

  /** The shared socket.io client (login view connects it; game view reuses it). */
  network = client
  localUserId: string | null = null

  /** Room `_key` to join; persisted so the navigator can switch rooms. */
  roomId = sessionStorage.getItem('open-hotel:room') || DEFAULT_ROOM_ID

  private roomChangeUnsub: (() => void) | null = null
  private listeners: Array<{ event: string; fn: (...args: any[]) => void }> = []
  private keyHandler: ((e: KeyboardEvent) => void) | null = null

  $el: HTMLCanvasElement

  async activated() {
    if (!this.isMounted) {
      this.app.createApp({ view: this.$el })
      this.isMounted = true
      if (!this.isLoaded) return this.$router.replace('/splash')
      return
    }

    this.startGame()
  }

  async startGame() {
    const ticket = auth.getTicket()
    if (!ticket) {
      console.error('[game] no auth ticket; the login view must connect first')
      return
    }

    if (!this.network.connected) {
      try {
        await this.network.connect(EMULATOR_URL, ticket)
        console.log('[network] connected to emulator, socketId =', this.network.socketId)
      } catch (err) {
        console.error('[network] connect failed', err)
        return
      }
    }

    this.localUserId = this.network.socketId || null
    await this.openRoom(this.roomId)

    // The navigator asks the game view to re-join another room.
    if (this.roomChangeUnsub) this.roomChangeUnsub()
    this.roomChangeUnsub = roomChange.on((nextRoomId) => {
      if (nextRoomId === this.roomId) return
      this.roomId = nextRoomId
      sessionStorage.setItem('open-hotel:room', nextRoomId)
      this.openRoom(nextRoomId)
    })

    // Expose for console testing.
    ;(window as any).__net = this.network
    ;(window as any).__room = this.room.currentEngine
  }

  /** (Re)join `roomId` and (re)build the room engine from the server state. */
  private async openRoom(roomId: string) {
    // Leave the previous socket room so we are not in two rooms at once
    // (the emulator has no room:leave yet; see Megan's WP-A / gap R7).
    this.network.leaveRoom(this.roomId)
    this.unlistenAll()
    if (this.keyHandler) {
      window.removeEventListener('keydown', this.keyHandler)
      this.keyHandler = null
    }

    let roomState
    try {
      roomState = await this.network.joinRoom(roomId)
      console.log('[network] joined room', roomId, 'users:', roomState.users.length)
    } catch (err) {
      console.error('[network] join failed', err)
      return
    }

    this.roomId = roomId
    sessionStorage.setItem('open-hotel:room', roomId)

    const meId = this.network.socketId!
    const me = roomState.users.find((u) => u.socketId === meId)
    setLocalUser(meId, me?.user.account.username ?? 'unknown')
    roomState.users.forEach((u) => {
      knownUsers[u.socketId] = u.user.account.username
    })

    const roomUserDictionary: Record<string, IUserModel> = {}
    for (const us of roomState.users) {
      roomUserDictionary[us.socketId] = this.userStateToModel(us)
    }

    // R1 client half: consume the server heightmap when it is present, fall
    // back to the hardcoded floor otherwise (lands independently of WP-A).
    const heightmap = roomState.map
      ? Matrix.fromLegacyString(roomState.map)
      : Matrix.fromLegacyString(`
        xxxxxxxxx
        x0000000x
        x0000000x
        x0000000x
        x0000000x
        x0000000x
        x0000000x
        xxxxxxxxx
      `)

    await this.room.create({
      roomUserDictionary,
      heightmap,
    })

    const engine = this.room.currentEngine
    if (!engine) return

    const onJoin = (us: ServerUser) => {
      knownUsers[us.socketId] = us.user.account.username
      engine.addUser(us.socketId, this.userStateToModel(us))
    }
    const onWalk = (us: ServerUser) => {
      engine.setUserPosition(us.socketId, us.position[0], us.position[1])
    }
    const onLeave = (payload: { socketId: string }) => {
      engine.removeUser(payload.socketId)
    }

    this.network.on('room:join', onJoin)
    this.network.on('user:walk', onWalk)
    this.network.on('user:leave', onLeave)
    this.listeners = [
      { event: 'room:join', fn: onJoin },
      { event: 'user:walk', fn: onWalk },
      { event: 'user:leave', fn: onLeave },
    ]

    this.keyHandler = (e) => this.onKeyDown(e)
    window.addEventListener('keydown', this.keyHandler)
  }

  private userStateToModel(us: ServerUser): IUserModel {
    return {
      id: us.socketId,
      name: us.user.account.username,
      look: us.user.profile.figure,
      action: 'std',
      direction: 2,
      head_direction: 2,
      x: us.position[0],
      y: us.position[1],
      z: 8,
    }
  }

  private unlistenAll() {
    this.listeners.forEach((l) => this.network.off(l.event, l.fn))
    this.listeners = []
  }

  private async onKeyDown(e: KeyboardEvent) {
    const engine = this.room.currentEngine
    if (!engine || !this.localUserId || !this.network) return

    const me = engine.getUser(this.localUserId)
    if (!me) return

    const { x, y } = me.iso
    let nx = x
    let ny = y
    if (e.key === 'ArrowLeft') nx -= 1
    else if (e.key === 'ArrowRight') nx += 1
    else if (e.key === 'ArrowUp') ny -= 1
    else if (e.key === 'ArrowDown') ny += 1
    else return

    e.preventDefault()

    // Optimistically move locally, then confirm with the server so other
    // clients receive the `user:walk` broadcast.
    me.setPosition(new IsoPoint(nx, ny, 8))
    try {
      await this.network.walk([nx, ny])
      this.network.step()
    } catch (err) {
      console.warn('[network] walk rejected by server', err)
      me.setPosition(new IsoPoint(x, y, 8))
    }
  }
}
</script>

<style lang="stylus">
#game {
  position: absolute;
  background: #000;
  display: block;
  width: 100%;
  height: 100%;
}
</style>
