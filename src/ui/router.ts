import Vue from 'vue'
import VueRouter from 'vue-router'

Vue.use(VueRouter)

export const router = new VueRouter({
  mode: 'abstract',
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('./views/login.vue'),
    },
    {
      path: '/splash',
      name: 'splash',
      component: () => import('./views/splash/splash.vue'),
    },
    {
      path: '/hotel-view',
      name: 'hotel-view',
      component: () => import('./views/hotel-page.vue'),
    },
    {
      path: '/game',
      name: 'game',
      component: () => import('./views/game-page.vue'),
      meta: {
        keepAlive: true
      }
    },
  ],
})

// The hotel now starts at the login view. After a successful sign in the login
// view routes to /splash (asset preload) and then to /game.
router.replace('/login')
