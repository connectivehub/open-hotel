import { Container } from 'pixi.js'
import { Provider } from 'injets'
import { Matrix } from '../../engine/lib/util/Matrix'
import { RoomImager } from '../imager/room.imager'
import { IsoPoint, IsoPointObject } from '../../engine/lib/IsoPoint'
import { RoomModel } from './types/room.model'
import { AvatarImager } from '../imager/avatar/human-imager'
import { RoomUser } from './users/RoomUser'
import { PRIORITY } from './room.constants'
import { FloorRenderer } from './floor/FloorRenderer'
import { WallRenderer } from './wall/WallRenderer'
import { IUserModel } from '../users/types'
import { ApplicationProvider } from '../pixi/application.provider'

@Provider()
export class RoomEngine {
  public container: Container
  public heightmap: Matrix<number>
  public floorRenderer: FloorRenderer
  public wallRenderer: WallRenderer
  private users = new Map<string, RoomUser>()

  getUser(userId: string): RoomUser | undefined {
    return this.users.get(userId)
  }

  /** Add a remote avatar that joined after the room was initialised. */
  addUser(userId: string, model: IUserModel): Promise<RoomUser> {
    if (this.users.has(userId)) return Promise.resolve(this.users.get(userId)!)
    const roomUser = new RoomUser(model, this)
    this.users.set(userId, roomUser)
    return this.addUserSprite(roomUser).then(() => roomUser)
  }

  /** Remove an avatar that left the room / disconnected. */
  removeUser(userId: string) {
    const roomUser = this.users.get(userId)
    if (!roomUser) return
    roomUser.destroy()
    if (roomUser.container && this.container) {
      this.container.removeChild(roomUser.container)
    }
    this.users.delete(userId)
  }

  /** Reposition an avatar (used when the server reports a walk step). */
  setUserPosition(userId: string, x: number, y: number, z = 8) {
    const roomUser = this.users.get(userId)
    if (!roomUser) return
    const p = new IsoPoint()
    p.set(x, y, z)
    roomUser.setPosition(p)
  }

  constructor(
    public readonly appProvider: ApplicationProvider,
    public readonly roomImager: RoomImager,
    public readonly avatarImager: AvatarImager
  ) {
    this.appProvider.app.ticker.add((delta) => this.tick(delta))
  }

  // TODO: GET CURRENT USER
  get currentUser () {
    return this.users.get('abc')
  }

  calcZIndex({ x, y, z }: IsoPointObject, priority = 1) {
    return (x + y + z) * priority
  }

  destroy () {
    this.container.removeChild()
    this.users.forEach((u) => u.destroy())
    this.users.clear()
  }

  /**
   * TODO: Render Furni
   */
  putFurni() { }

  putUsers(userOptionsDictionary: Record<string, IUserModel>) {
    this.users.clear()

    return Object.entries(userOptionsDictionary)
      .map(([userId, userModel]) => {
        const roomUser = new RoomUser(userModel, this)
        this.users.set(userId, roomUser)
        return this.addUserSprite(roomUser)
      })
  }

  updateUsersZIndex() {
    this.users.forEach(roomUser => {
      if (!roomUser.container) return;
      roomUser.container.zIndex = this.calcZIndex(roomUser.iso, PRIORITY.USER)
    })
  }

  tick(delta: number) {
    this.updateUsersZIndex()
  }

  private async addUserSprite(roomUser: RoomUser) {
    await roomUser.initSprite()

    this.container.addChild(roomUser.container)
  }

  private renderWalls(roomModel: RoomModel) {
    this.wallRenderer = new WallRenderer(this)
    this.wallRenderer.spawn = roomModel.door
    this.wallRenderer.renderWalls()
  }

  private renderFloor() {
    this.floorRenderer = new FloorRenderer(this)
    this.floorRenderer.renderFloor()
  }

  async init(roomModel: RoomModel) {
    this.container = new Container()
    this.heightmap = roomModel.heightmap
    this.container.sortableChildren = true
    this.renderWalls(roomModel)
    this.renderFloor()

    await Promise.all(this.putUsers(roomModel.roomUserDictionary))

    this.putFurni()
    this.container.sortChildren()
  }
}
