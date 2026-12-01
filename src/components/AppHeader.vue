<template>
  <header class="bar">
    <div class="bar__top">
      <component
        :is="showHome ? 'button' : 'span'"
        class="bar__frame bar__brand"
        :class="{ 'bar__brand--button': showHome }"
        :type="showHome ? 'button' : undefined"
        :title="showHome ? 'Voltar ao início' : undefined"
        @click="showHome && $emit('home')"
      >
        <img :src="brandIcon" width="29" height="29" alt="">
        <span>Sentinela Security</span>
      </component>

      <span class="bar__frame bar__tag">Diagnóstico de segurança digital</span>

      <button
        class="bar__frame theme-toggle"
        type="button"
        :aria-label="toggleLabel"
        :title="toggleLabel"
        @click="toggleTheme"
      >
        <span class="theme-toggle__track" aria-hidden="true">
          <span class="theme-toggle__opt" :class="{ 'is-on': modo === 'auto' }">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2"/>
              <path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor"/>
            </svg>
          </span>
          <span class="theme-toggle__opt" :class="{ 'is-on': modo === 'light' }">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="2"/>
              <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            </svg>
          </span>
          <span class="theme-toggle__opt" :class="{ 'is-on': modo === 'dark' }">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
            </svg>
          </span>
        </span>
      </button>

    </div>

    <dl class="bar__bottom">
      <div class="bar__seg">
        <dt>Sessão</dt>
        <dd>{{ sessionId }}</dd>
      </div>
      <div class="bar__seg bar__seg--time">
        <dt>Início</dt>
        <dd>{{ startedAt }}</dd>
      </div>
      <div class="bar__seg bar__seg--company">
        <dt>Empresa</dt>
        <dd :title="companyName || undefined">{{ companyName || '—' }}</dd>
      </div>
      <div class="bar__frame bar__seg bar__seg--status">
        <dt><span class="bar__led" aria-hidden="true"></span><span class="bar__status-label">Status</span></dt>
        <dd>Online</dd>
      </div>
    </dl>
  </header>
</template>

<script>
import { loadTheme, loadThemePreference, systemTheme, saveTheme, clearTheme } from '../utils/storage.js'

const META_COLOR = { dark: '#0a0a0a', light: '#ebe9e3' }

// O ciclo do seletor. 'auto' não grava nada e segue o navegador; os outros
// dois gravam e passam a mandar. Ter 'auto' no ciclo é o que permite voltar
// atrás: sem ele, o primeiro clique prendia o tema para sempre.
const CICLO = { auto: 'light', light: 'dark', dark: 'auto' }

const ROTULO = {
  auto: 'Tema: automático, seguindo o navegador. Mudar para o tema claro.',
  light: 'Tema: claro. Mudar para o tema escuro.',
  dark: 'Tema: escuro. Voltar para o automático.'
}

export default {
  name: 'AppHeader',
  props: {
    companyName: {
      type: String,
      default: ''
    },
    showHome: {
      type: Boolean,
      default: false
    }
  },
  emits: ['home'],
  data() {
    const d = new Date()
    const p = n => String(n).padStart(2, '0')
    return {
      // identificador da execução: decorativo, dá contexto de sessão
      brandIcon: `${import.meta.env.BASE_URL}favicon-anjo.png`,
      sessionId: '0x' + Math.floor(Math.random() * 0xfff).toString(16).toUpperCase().padStart(3, '0'),
      startedAt: `${p(d.getHours())}:${p(d.getMinutes())}`,
      // modo escolhido: 'auto' | 'light' | 'dark'. Sem chave gravada, é automático.
      modo: loadThemePreference() || 'auto',
      // tema realmente aplicado agora. O index.html já resolveu isso antes da
      // primeira pintura; aqui só se lê o estado, sem recalcular.
      theme: document.documentElement.getAttribute('data-theme') || loadTheme()
    }
  },
  computed: {
    toggleLabel() {
      return ROTULO[this.modo]
    }
  },
  mounted() {
    // No modo automático o app acompanha o navegador ao vivo: o usuário troca
    // o tema do sistema e a página acompanha, sem recarregar. Nos outros dois
    // modos este ouvinte não faz nada — a escolha manual nunca é sobrescrita.
    try {
      this.mq = window.matchMedia('(prefers-color-scheme: light)')
      this.onSystemTheme = e => {
        if (this.modo !== 'auto') return
        this.applyTheme(e.matches ? 'light' : 'dark')
      }
      this.mq.addEventListener('change', this.onSystemTheme)
    } catch {
      // matchMedia indisponível: segue com o tema aplicado no carregamento
    }
  },
  methods: {
    // Pinta o tema. Só mexe no DOM: quem decide o que persistir é o setModo,
    // senão um eco do navegador viraria "escolha manual" sem o usuário pedir.
    applyTheme(theme) {
      if (theme === this.theme) return
      const root = document.documentElement
      this.theme = theme

      // liga a transição de cor só durante a troca
      root.classList.add('theme-fade')
      root.setAttribute('data-theme', theme)
      clearTimeout(this.fadeTimer)
      this.fadeTimer = setTimeout(() => root.classList.remove('theme-fade'), 320)

      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', META_COLOR[theme])
    },
    setModo(modo) {
      this.modo = modo
      if (modo === 'auto') {
        clearTheme()
        this.applyTheme(systemTheme())
      } else {
        saveTheme(modo)
        this.applyTheme(modo)
      }
    },
    toggleTheme() {
      this.setModo(CICLO[this.modo])
    }
  },
  beforeUnmount() {
    clearTimeout(this.fadeTimer)
    if (this.mq && this.onSystemTheme) this.mq.removeEventListener('change', this.onSystemTheme)
  }
}
</script>

<style scoped>
.bar {
  position: relative;
  z-index: 2;
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 14px clamp(10px, 3vw, 28px) 10px;
  border-bottom: 1px solid var(--line);
  background: var(--bg);
}

.bar__top {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  max-width: 100%;
}

.bar__brand,
.bar__tag,
.theme-toggle {
  display: flex;
  align-items: center;
  min-height: 44px;
  border: 1px solid transparent;
}

.bar__frame {
  --bar-cut: 9px;
  --bar-fill: var(--panel);
  position: relative;
  isolation: isolate;
  background: var(--line-strong);
  clip-path: polygon(var(--bar-cut) 0, 100% 0, 100% calc(100% - var(--bar-cut)), calc(100% - var(--bar-cut)) 100%, 0 100%, 0 var(--bar-cut));
}

.bar__frame::before {
  --inner-cut: calc(var(--bar-cut) - 1px);
  position: absolute;
  z-index: -1;
  inset: 0;
  background: var(--bar-fill);
  clip-path: polygon(var(--inner-cut) 0, 100% 0, 100% calc(100% - var(--inner-cut)), calc(100% - var(--inner-cut)) 100%, 0 100%, 0 var(--inner-cut));
  pointer-events: none;
  content: '';
}

.bar__brand {
  gap: 9px;
  padding: 5px 13px 5px 6px;
  color: var(--ink);
  font: 500 17px/1.15 Manrope, system-ui, sans-serif;
  letter-spacing: -0.035em;
  white-space: nowrap;
}

.bar__brand img {
  flex: none;
  border: 1px solid var(--line-strong);
  background: #000;
}

.bar__brand--button,
.theme-toggle {
  cursor: pointer;
}

.bar__brand--button:hover,
.theme-toggle:hover {
  --bar-fill: var(--panel-hover);
  background: var(--accent-line);
}

.bar__frame:focus-visible {
  background: var(--accent);
}

.bar__frame:focus-visible::before {
  inset: 1px;
}

.bar__tag {
  padding: 0 19px;
  color: var(--ink-mid);
  font-size: 10px;
  letter-spacing: 0.11em;
  text-transform: uppercase;
  white-space: nowrap;
}

.theme-toggle {
  flex: none;
  padding: 5px 6px;
  -webkit-tap-highlight-color: transparent;
}

.theme-toggle__track {
  display: flex;
  gap: 3px;
}

.theme-toggle__opt {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  color: var(--ink-lo);
  transition: background var(--dur) var(--ease), color var(--dur) var(--ease);
}

.theme-toggle__opt.is-on {
  clip-path: polygon(5px 0, 100% 0, 100% calc(100% - 5px), calc(100% - 5px) 100%, 0 100%, 0 5px);
  background: var(--accent);
  color: var(--accent-ink);
}

.bar__bottom {
  display: flex;
  min-width: 0;
  max-width: min(100%, 720px);
  margin: 0;
  color: var(--ink-lo);
  font-size: 10px;
  letter-spacing: 0.085em;
  text-transform: uppercase;
}

.bar__seg {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 0 13px;
  border-inline-end: 1px solid var(--line);
  white-space: nowrap;
}

.bar__seg:not(.bar__seg--company),
.bar__seg dt {
  flex: none;
}

.bar__seg dd {
  min-width: 0;
  margin: 0;
  overflow: hidden;
  color: var(--ink);
  font-weight: 500;
  text-overflow: ellipsis;
}

.bar__seg--status {
  padding: 2px 8px;
  --bar-cut: 5px;
  border: 1px solid transparent;
}

.bar__seg--status dt {
  display: flex;
}

.bar__status-label {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.bar__led {
  width: 5px;
  height: 5px;
  background: var(--accent);
}

@media (prefers-reduced-motion: no-preference) {
  .bar__led { animation: led-solo 4.4s steps(1) infinite; }
}

@media (min-width: 960px) {
  .bar {
    --bar-content-width: min(100%, calc(var(--container) - 2 * var(--gutter)));
    gap: 10px;
    padding: 14px var(--gutter) 10px;
  }

  .bar__top,
  .bar__bottom {
    width: var(--bar-content-width);
    max-width: none;
  }

  .bar__top {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    gap: 20px;
  }

  .bar__brand,
  .bar__tag,
  .theme-toggle {
    min-height: 54px;
    --bar-cut: 11px;
  }

  .bar__brand {
    justify-self: start;
    gap: 11px;
    padding: 6px 17px 6px 8px;
    font-size: 21px;
  }

  .bar__brand img {
    width: 36px;
    height: 36px;
  }

  .bar__tag {
    padding-inline: 23px;
    font-size: 11px;
  }

  .theme-toggle {
    justify-self: end;
    padding: 6px 7px;
  }

  .theme-toggle__opt {
    width: 39px;
    height: 39px;
  }

  .theme-toggle__opt svg {
    width: 14px;
    height: 14px;
  }

  .bar__bottom {
    padding-top: 8px;
    border-top: 1px solid var(--line);
    font-size: 11px;
  }

  .bar__seg:first-child { padding-inline-start: 0; }

  .bar__seg--company {
    flex: 1;
    border: 0;
  }

}

@media (max-width: 660px) {
  .bar__tag { display: none; }
  .bar__seg { padding: 0 9px; }
}

@media (max-width: 470px) {
  .bar__seg--time { display: none; }
  .bar__bottom { font-size: 9px; }
  .bar__seg { gap: 5px; padding: 0 7px; }
}

@media (max-width: 350px) {
  .bar__brand { font-size: 15px; }
  .theme-toggle__opt { width: 27px; }
}
</style>
