import { createApp } from 'vue'
import { awaken } from './startup.js'
import App from './App.vue'
import { reveal } from './utils/reveal.js'
import { scramble, finishInitialScrambleRegistration } from './utils/scramble.js'
import './style.css'

const app = createApp(App)
app.directive('reveal', reveal)
app.directive('scramble', scramble)
app.mount('#app')
finishInitialScrambleRegistration()
document.dispatchEvent(new Event('sentinela:ready'))

awaken()
