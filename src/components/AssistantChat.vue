<template>
  <Teleport to="body">
    <div class="chat-widget" @keydown.esc.stop="close">
      <section v-if="open" id="chat-panel" class="chat-panel" aria-labelledby="chat-title">
        <header class="chat-header">
          <img :src="avatar" alt="" width="42" height="42" class="chat-avatar">
          <div class="chat-heading">
            <h2 id="chat-title">Osmair Assistente</h2>
            <p>{{ context ? `Orientação sobre ${context.tema}` : 'Ajuda sobre sua avaliação' }}</p>
          </div>
          <button type="button" class="chat-close" aria-label="Fechar chat" @click="close">×</button>
        </header>

        <div ref="log" class="chat-messages" role="log" aria-label="Conversa com Osmair Assistente">
          <div v-if="!messages.length && !context" class="chat-welcome">
            <p>O que você quer melhorar?</p>
            <div class="chat-suggestions">
              <button v-for="suggestion in suggestions" :key="suggestion" type="button" @click="send(suggestion)">
                {{ suggestion }} <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>
          <article v-for="(message, index) in messages" :key="index" :class="['chat-message', `chat-message--${message.role}`]">
            <strong>{{ message.role === 'user' ? 'Você' : 'Osmair Assistente' }}</strong>
            <p>{{ message.text }}</p>
          </article>
          <p v-if="loading" class="chat-loading">Osmair está respondendo…</p>
        </div>

        <footer class="chat-footer">
          <p v-if="error" class="chat-error" role="alert">{{ error }}</p>
          <form class="chat-form" @submit.prevent="send(question)">
            <label class="sr-only" for="chat-question">Sua mensagem</label>
            <textarea id="chat-question" ref="input" v-model="question" maxlength="1000" rows="2"
              placeholder="Escreva sua pergunta…" enterkeyhint="send" :readonly="loading" aria-describedby="chat-hint"
              @keydown.enter.exact="handleEnter" />
            <button type="submit" :disabled="loading || !question.trim()" aria-label="Enviar mensagem">
              <span aria-hidden="true">↑</span>
            </button>
          </form>
          <small id="chat-hint" class="chat-hint">Enter envia · Shift + Enter quebra a linha</small>
        </footer>
      </section>

      <button v-else ref="launcher" class="chat-toggle" type="button" aria-expanded="false" @click="show">
        <span aria-hidden="true">✦</span>
        Fale com a IA
      </button>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, ref, watch } from 'vue'
import { askAssistant } from '../utils/backend.js'

const props = defineProps({
  scores: { type: Object, required: true },
  companyName: { type: String, required: true },
  contextRequest: { type: Object, default: null }
})
const avatar = `${import.meta.env.BASE_URL}favicon-anjo.png`
const suggestions = [
  'O que devo melhorar primeiro?',
  'O que posso fazer esta semana?'
]

const open = ref(false)
const question = ref('')
const loading = ref(false)
const error = ref('')
const messages = ref([])
const input = ref(null)
const log = ref(null)
const launcher = ref(null)
const context = ref(null)

watch(() => props.contextRequest, request => {
  if (!request) return
  context.value = request.context
  question.value = request.question
  error.value = ''
  show()
}, { immediate: true })

async function show() {
  open.value = true
  await scrollToEnd()
  // Focar o campo em dispositivos de toque abriria o teclado antes da hora.
  if (!window.matchMedia('(pointer: coarse)').matches) input.value?.focus({ preventScroll: true })
}

async function close() {
  if (!open.value) return
  open.value = false
  await nextTick()
  const trigger = props.contextRequest?.trigger
  const target = trigger?.isConnected ? trigger : launcher.value
  target?.focus({ preventScroll: true })
}

async function scrollToEnd() {
  await nextTick()
  if (log.value) log.value.scrollTop = log.value.scrollHeight
}

function handleEnter(event) {
  if (event.isComposing) return
  event.preventDefault()
  send(question.value)
}

async function send(value) {
  const text = value.trim()
  if (!text || loading.value) return

  const selectedContext = context.value
  messages.value.push({ role: 'user', text })
  question.value = ''
  error.value = ''
  loading.value = true
  await scrollToEnd()
  if (document.activeElement === document.body && !window.matchMedia('(pointer: coarse)').matches) {
    input.value?.focus({ preventScroll: true })
  }

  try {
    const result = await askAssistant(text, props.scores, props.companyName, selectedContext)
    messages.value.push({ role: 'assistant', text: result.resposta || 'Não foi possível gerar uma resposta.' })
  } catch (cause) {
    error.value = cause.message || 'Não foi possível consultar o assistente.'
  } finally {
    loading.value = false
    await scrollToEnd()
  }
}
</script>

<style scoped>
.chat-widget {
  --chat-edge: 20px;
  position: fixed;
  right: calc(var(--chat-edge) + env(safe-area-inset-right));
  left: calc(var(--chat-edge) + env(safe-area-inset-left));
  bottom: calc(var(--chat-edge) + env(safe-area-inset-bottom));
  z-index: 100;
  display: grid;
  justify-items: end;
  pointer-events: none;
}

.chat-toggle,
.chat-panel {
  pointer-events: auto;
}

.chat-toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 0 17px;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
  box-shadow: 0 8px 26px #0004;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.chat-toggle span {
  font-size: 17px;
}

.chat-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(100%, 510px);
  height: min(650px, calc(100dvh - 2 * var(--chat-edge) - env(safe-area-inset-top) - env(safe-area-inset-bottom)));
  border: 1px solid var(--line-strong);
  background: var(--panel-deep);
  color: var(--ink);
  box-shadow: 0 18px 56px #0005;
}

.chat-header {
  position: relative;
  display: flex;
  align-items: center;
  gap: 13px;
  flex-shrink: 0;
  padding: 15px 17px;
  border-bottom: 1px solid var(--line);
  background: var(--panel);
}

.chat-header::before {
  position: absolute;
  inset: -1px auto auto -1px;
  width: 56px;
  height: 2px;
  background: var(--accent);
  content: '';
}

.chat-avatar {
  display: block;
  flex-shrink: 0;
  border: 1px solid var(--line-strong);
  background: #000;
}

.chat-heading {
  flex: 1;
  min-width: 0;
}

.chat-heading h2,
.chat-heading p {
  margin: 0;
}

.chat-heading h2 {
  font: inherit;
  font-weight: 700;
}

.chat-heading p {
  color: var(--ink-lo);
  font-size: 11px;
}

.chat-close {
  width: 42px;
  height: 42px;
  flex-shrink: 0;
  border: 1px solid var(--line);
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: 22px;
  cursor: pointer;
}

.chat-messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 20px 18px;
  scrollbar-color: var(--line-strong) transparent;
}

.chat-welcome {
  margin: auto 0;
  padding: 8px 0;
}

.chat-welcome p {
  margin: 0 0 14px;
  font-size: clamp(15px, 4vw, 18px);
  font-weight: 700;
}

.chat-suggestions {
  display: grid;
  gap: 8px;
}

.chat-suggestions button {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 44px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  background: var(--panel);
  color: var(--ink);
  text-align: left;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.chat-close:hover,
.chat-suggestions button:hover {
  border-color: var(--accent-line);
  background: var(--panel-hover);
}

.chat-message {
  align-self: start;
  max-width: 100%;
  padding: 10px 13px 12px;
  border: 1px solid var(--line);
  border-left-color: var(--accent-line);
  background: var(--panel);
  overflow-wrap: anywhere;
}

.chat-message--user {
  align-self: end;
  max-width: 88%;
  border-left-color: var(--line);
  background: var(--panel-strong);
}

.chat-message strong {
  display: block;
  margin-bottom: 4px;
  color: var(--ink-lo);
  font-size: 11px;
}

.chat-message p {
  margin: 0;
  color: var(--ink);
  font-size: 13px;
  line-height: 1.72;
  white-space: pre-wrap;
}

.chat-loading {
  margin: 0;
  color: var(--ink-lo);
  font-size: 12px;
}

.chat-footer {
  flex-shrink: 0;
  padding: 12px 14px 10px;
  border-top: 1px solid var(--line);
  background: var(--panel);
}

.chat-form {
  display: flex;
  align-items: end;
  gap: 8px;
  padding: 6px;
  border: 1px solid var(--line-strong);
  background: var(--panel-deep);
}

.chat-form:focus-within {
  border-color: var(--accent-line);
}

.chat-form textarea {
  flex: 1;
  min-width: 0;
  height: 48px;
  padding: 4px 6px;
  resize: none;
  border: 0;
  background: transparent;
  color: var(--ink);
  font: inherit;
}

.chat-form textarea::placeholder {
  color: var(--ink-lo);
}

.chat-form button {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border: 1px solid var(--accent);
  background: var(--accent);
  color: var(--accent-ink);
  font: inherit;
  font-size: 22px;
  cursor: pointer;
}

.chat-form button:disabled {
  border-color: var(--line);
  background: var(--panel-strong);
  color: var(--ink-lo);
  cursor: default;
}

.chat-error {
  margin: 0 0 8px;
  color: var(--g-crit);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.chat-hint {
  display: block;
  margin-top: 5px;
  color: var(--ink-lo);
  font-size: 10px;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

@media (max-width: 560px) {
  .chat-widget { --chat-edge: 10px; }
  .chat-header { padding: 11px 12px; }
  .chat-messages { padding: 14px 12px; }
  .chat-footer { padding: 9px; }
  .chat-form textarea { font-size: 16px; }
}

@media (pointer: coarse) {
  .chat-hint { display: none; }
}
</style>
