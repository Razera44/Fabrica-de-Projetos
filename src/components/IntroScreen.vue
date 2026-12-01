<template>
  <section class="intro">
    <div class="intro__inner container">
      <div class="frame intro__frame">
        <span class="frame__led frame__led--tl"></span>
        <span class="frame__led frame__led--tr"></span>
        <span class="frame__led frame__led--br"></span>
        <span class="frame__led frame__led--bl"></span>

        <div class="frame__in intro__panel">
          <div class="frame__sweep"></div>
          <!-- faixa de identificação do módulo -->
          <header class="ihead rise" style="--i: 0">
            <span class="ihead__badge">00</span>
            <span class="ihead__name">Módulo de entrada</span>
            <span class="ihead__dots"></span>
            <span class="ihead__state">Aguardando</span>
          </header>

          <div class="hatch"></div>

          <div class="ibody">
            <!-- coluna principal -->
            <div class="ibody__main">
              <div class="eyebrow rise" style="--i: 1">Autoavaliação · 20 itens</div>

              <h1 class="display intro__title rise" style="--i: 2" tabindex="-1">
                <span class="intro__title-lead">Descubra o que</span> <span>proteger primeiro.</span>
              </h1>

              <p class="intro__desc rise" style="--i: 3">
                Avalie backup, senhas, antivírus e práticas de LGPD. Veja a nota da sua empresa,
                de 0 a 100, e receba um <strong>plano de ação por prioridade</strong>.
              </p>
            </div>

            <!-- ficha técnica da execução -->
            <aside class="specs rise" style="--i: 4">
              <div class="specs__title">Parâmetros</div>
              <div class="readout">
                <span class="readout__k">Módulos</span><span class="readout__dots"></span><span class="readout__v">04</span>
              </div>
              <div class="readout">
                <span class="readout__k">Itens</span><span class="readout__dots"></span><span class="readout__v">20</span>
              </div>
              <div class="readout">
                <span class="readout__k">Duração</span><span class="readout__dots"></span><span class="readout__v">~5 min</span>
              </div>
              <div class="readout">
                <span class="readout__k">Escala</span><span class="readout__dots"></span><span class="readout__v">0—100</span>
              </div>
              <div class="specs__hatch hatch"></div>
              <div class="readout readout--accent">
                <span class="readout__k">Saída</span><span class="readout__dots"></span><span class="readout__v">nota + plano</span>
              </div>
            </aside>
          </div>

          <div class="hatch intro__divider"></div>

          <!-- entrada de dados -->
          <div class="ifield rise" style="--i: 5">
            <label class="ifield__label" for="company">
              <span class="ifield__num">01</span> Identificação da empresa
            </label>
            <div class="ifield__wrap">
              <span class="ifield__prefix" aria-hidden="true">&gt;</span>
              <input
                id="company"
                ref="input"
                v-model="name"
                class="ifield__input"
                type="text"
                autocomplete="organization"
                maxlength="80"
                placeholder="ex: padaria bom trigo ltda"
                @keyup.enter="handleStart"
              >
              <span class="ifield__caret" :class="{ 'is-idle': !name }" aria-hidden="true"></span>
            </div>
          </div>

          <div class="ifield rise" style="--i: 6">
            <label class="ifield__label" for="responsavel">
              <span class="ifield__num">02</span> Responsável
            </label>
            <div
              class="ifield__wrap"
              :class="{ 'is-error': showError, 'is-filled': responsavel.trim() }"
            >
              <span class="ifield__prefix" aria-hidden="true">&gt;</span>
              <input
                id="responsavel"
                ref="responsavelInput"
                v-model="responsavel"
                class="ifield__input"
                type="text"
                autocomplete="name"
                maxlength="80"
                required
                aria-required="true"
                :aria-invalid="showError ? 'true' : 'false'"
                :aria-describedby="showError ? 'responsavel-help responsavel-error' : 'responsavel-help'"
                placeholder="Nome do responsável"
                @input="showError = false"
                @keyup.enter="handleStart"
              >
              <span class="ifield__caret" :class="{ 'is-idle': !responsavel && name.trim() }" aria-hidden="true"></span>
            </div>
            <p id="responsavel-help" class="ifield__help">
              Quem responde por esta avaliação. O nome aparece no resultado e no histórico.
            </p>
            <p v-if="showError" id="responsavel-error" class="ifield__error" role="alert">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M12 3 2.5 20h19L12 3Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>
                <path d="M12 10v4.5M12 17.5v.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
              </svg>
              Informe o nome do responsável para iniciar o diagnóstico.
            </p>
          </div>

          <footer class="ifoot rise" style="--i: 7">
            <span class="hint">
              <span class="key key--wide">ENTER</span>
              <em>iniciar diagnóstico</em>
            </span>

            <button class="btn btn--primary intro__cta" :disabled="!name.trim()" @click="handleStart">
              Iniciar
              <span class="btn__arrow">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                </svg>
              </span>
            </button>
          </footer>
        </div>
      </div>
    </div>
  </section>
</template>

<script>
export default {
  name: 'IntroScreen',
  props: {
    initialName: {
      type: String,
      default: ''
    },
    initialResponsavel: {
      type: String,
      default: ''
    }
  },
  emits: ['start'],
  data() {
    return {
      name: this.initialName,
      responsavel: this.initialResponsavel,
      showError: false
    }
  },
  mounted() {
    window.addEventListener('keydown', this.onKey)
  },
  beforeUnmount() {
    window.removeEventListener('keydown', this.onKey)
  },
  methods: {
    handleStart() {
      if (!this.name.trim()) {
        this.$refs.input.focus()
        return
      }
      // sem responsável não inicia: mostra o aviso e leva o foco ao campo
      if (!this.responsavel.trim()) {
        this.showError = true
        this.$refs.responsavelInput.focus()
        return
      }
      // o maxlength não cobre um nome antigo vindo do armazenamento
      this.$emit('start', { name: this.name.trim().slice(0, 80), responsavel: this.responsavel.trim() })
    },
    // Enter inicia mesmo com o foco fora do campo; sem nome, foca o campo
    onKey(event) {
      if (event.defaultPrevented || event.key !== 'Enter' || event.metaKey || event.ctrlKey) return
      if (this.$el.closest('[inert]')) return
      const tag = (event.target.tagName || '').toLowerCase()
      // botões (inclusive o de tema) tratam o próprio Enter
      if (tag === 'input' || tag === 'button') return
      event.preventDefault()
      this.handleStart()
    }
  }
}
</script>

<style scoped>
.intro {
  flex: 1;
  display: flex;
  align-items: center;
  padding: clamp(18px, 3.5vh, 44px) 0;
}

.intro__inner {
  width: 100%;
}

.intro__frame {
  --cut: 20px;
}

/* ---------- cabeçalho ---------- */
.ihead {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 22px 12px;
  font-size: 10.5px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
}

.ihead__badge {
  padding: 3px 9px;
  border: 1px solid var(--accent-line);
  color: var(--ink);
  letter-spacing: 0.12em;
}

.ihead__name {
  color: var(--ink);
}

.ihead__dots {
  flex: 1;
  height: 1px;
  background: repeating-linear-gradient(90deg, var(--line-strong) 0 1px, transparent 1px 6px);
}

.ihead__state {
  color: var(--ink-lo);
}

/* ---------- corpo em duas colunas ---------- */
.ibody {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 26px;
  padding: 28px 22px 24px;
}

.intro__title {
  font-family: 'Manrope', system-ui, sans-serif;
  font-size: clamp(30px, 4.5vw, 60px);
  font-weight: 500;
  line-height: 1.07;
  letter-spacing: -0.047em;
  text-wrap: balance;
  margin: 15px 0 19px;
}

.intro__title span { display: inline-block; max-width: 100%; }

.intro__title-lead {
  color: var(--ink-mid);
}

.intro__desc {
  max-width: 58ch;
  margin: 0;
  color: var(--ink-mid);
  font: 500 clamp(15px, 1.3vw, 17px)/1.6 Manrope, system-ui, sans-serif;
  text-wrap: pretty;
}

.intro__desc strong {
  color: var(--ink);
  font-weight: inherit;
}

@media (min-width: 640px) {
  .ibody__main {
    container-type: inline-size;
  }

  .intro__title {
    font-size: clamp(30px, min(5.7vw, 10.5cqi), 78px);
  }
}

/* ficha lateral */
.specs {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 17px 16px;
  border: 1px solid var(--line);
  background: var(--panel);
  clip-path: polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px);
  align-self: start;
}

.specs__title {
  font-size: 9.5px;
  letter-spacing: 0.24em;
  text-transform: uppercase;
  color: var(--ink-faint);
  margin-bottom: 6px;
}

.specs__hatch {
  margin: 4px 0;
  opacity: 0.6;
}

.readout--accent .readout__v {
  color: var(--accent);
  font-weight: 600;
}

/* separador secundário entre a explicação do módulo e o campo de entrada:
   mesma textura do cabeçalho, com menos presença pra não competir com ela */
.intro__divider {
  opacity: 0.55;
}

/* ---------- campo ---------- */
.ifield {
  padding: 20px 22px 20px;
}

/* o segundo campo encosta no primeiro: os dois formam um bloco só */
.ifield + .ifield {
  padding-top: 0;
}

.ifield__label {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--ink-lo);
  margin-bottom: 10px;
}

.ifield__num {
  padding: 2px 6px;
  border: 1px solid var(--line-strong);
  color: var(--ink-mid);
  letter-spacing: 0.1em;
}

.ifield__wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px solid var(--field-line);
  background: var(--panel);
  padding: 0 16px;
  clip-path: polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px);
  transition: border-color var(--dur) var(--ease), background var(--dur) var(--ease),
    box-shadow var(--dur) var(--ease);
}

.ifield__wrap:hover {
  border-color: var(--field-line-hover);
}

.ifield__wrap:focus-within {
  border-color: var(--accent-line);
  background: var(--panel-hover);
  /* o clip-path corta o outline: a espessura extra vem de uma sombra interna */
  box-shadow: inset 0 0 0 1px var(--accent-line);
}

.ifield__wrap.is-filled:not(:focus-within) {
  border-color: var(--field-line-hover);
}

/* erro: cor + ícone + texto; a borda mais grossa também sinaliza sem cor */
.ifield__wrap.is-error,
.ifield__wrap.is-error:hover,
.ifield__wrap.is-error:focus-within {
  border-color: var(--crit);
  box-shadow: inset 0 0 0 1px var(--crit);
}

.ifield__help,
.ifield__error {
  margin-top: 9px;
  font-size: 11.5px;
  line-height: 1.55;
}

.ifield__help {
  color: var(--ink-lo);
}

.ifield__error {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  color: var(--crit-ink);
  animation: rise var(--dur) var(--ease) both;
}

.ifield__error svg {
  flex-shrink: 0;
  margin-top: 3px;
}

.ifield__prefix {
  color: var(--ink-faint);
  flex-shrink: 0;
}

.ifield__input {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  padding: 16px 0;
  border: none;
  background: none;
  color: var(--ink);
  letter-spacing: -0.01em;
}

.ifield__input::placeholder {
  color: var(--ink-ph);
}

.ifield__input:focus {
  outline: none;
}

/* cursor piscando enquanto o campo está vazio */
.ifield__caret {
  width: 7px;
  height: 15px;
  background: var(--accent);
  flex-shrink: 0;
  opacity: 0;
}

.ifield__caret.is-idle {
  animation: caret 1.1s steps(1) infinite;
}

@keyframes caret {
  0%, 50% { opacity: 0.85; }
  51%, 100% { opacity: 0; }
}

/* ---------- rodapé ---------- */
.ifoot {
  margin-top: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
  padding: 12px 16px 12px 22px;
  border-top: 1px solid var(--line);
}

.hint {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 10px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: var(--ink-faint);
}

.hint em {
  font-style: normal;
  margin-left: 4px;
}

.key--wide {
  min-width: 46px;
}

.intro__cta {
  min-width: 200px;
  min-height: 48px;
  justify-content: space-between;
}

@media (min-width: 880px) {
  .ibody {
    grid-template-columns: minmax(0, 1fr) 260px;
    gap: 34px;
    padding: 30px 26px 26px;
  }

  .ifield,
  .ifoot {
    padding-left: 26px;
  }
}

@media (min-width: 1200px) {
  .ibody {
    grid-template-columns: minmax(0, 1fr) 300px;
    gap: 48px;
    padding: 38px 32px 30px;
  }

  .specs {
    padding: 20px 18px;
    gap: 8px;
  }

  .ifield,
  .ifoot {
    padding-left: 32px;
  }

  .ihead,
  .ifield,
  .ifoot {
    padding-right: 32px;
  }
}

@media (max-width: 520px) {
  .ihead,
  .ibody,
  .ifield,
  .ifoot {
    padding-left: 16px;
    padding-right: 16px;
  }

  .hint {
    display: none;
  }

  .intro__cta {
    width: 100%;
  }
}
</style>
