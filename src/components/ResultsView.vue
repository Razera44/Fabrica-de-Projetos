<template>
  <section class="results">
    <div class="results__inner container">
      <p v-if="!persisted" class="results__warn rise" style="--i: 0" role="alert">
        <b>Não foi possível salvar esta avaliação.</b>
        O armazenamento do navegador está cheio ou bloqueado: ela aparece aqui,
        mas some ao recarregar a página. Exporte os dados para não perdê-la.
      </p>

      <div class="results__row results__summary">
        <!-- 00 · identificação -->
        <div class="frame mod rise" style="--i: 0">
          <span class="frame__led frame__led--solo"></span>
          <div class="frame__in">
            <div class="mhead">
              <span class="index">00</span>
              <span class="mhead__t" v-scramble="120">Relatório de diagnóstico</span>
              <span class="mhead__fill"></span>
              <span class="mhead__meta">Concluído</span>
            </div>
            <div class="hatch"></div>
            <div class="mbody">
              <h1 class="display results__company" v-scramble="{ delay: 300, duration: 1900 }">{{ companyName }}</h1>
              <div class="results__meta">
                <div class="readout">
                  <span class="readout__k">Emitido</span><span class="readout__dots"></span><span class="readout__v">{{ issuedAt }}</span>
                </div>
                <div class="readout">
                  <span class="readout__k">Itens</span><span class="readout__dots"></span><span class="readout__v">{{ questions.length }}/{{ questions.length }}</span>
                </div>
                <div v-if="responsavel" class="readout results__resp">
                  <span class="readout__k">Responsável</span><span class="readout__dots"></span><span class="readout__v">{{ responsavel }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 01 · índice geral (o medidor não muda) -->
        <div class="frame mod results__gauge rise" style="--i: 1">
          <span class="frame__led frame__led--solo" data-led="1"></span>
          <div class="frame__in">
            <div class="mhead">
              <span class="index">01</span>
              <h2 class="mhead__t">Índice geral</h2>
              <span class="mhead__fill"></span>
              <span class="mhead__meta">0 – 100</span>
            </div>
            <div class="hatch"></div>
            <GaugeChart :score="overall" :delta="overallDelta" :delta-ref="previousDate" />
          </div>
        </div>
      </div>

      <div v-if="priority" class="frame mod results__priority rise" style="--i: 2">
        <span class="frame__led frame__led--solo" data-led="2"></span>
        <div class="frame__in">
          <div class="mhead">
            <span class="index">02</span>
            <h2 class="mhead__t">{{ priority.score < 100 ? 'O que fazer primeiro' : 'Como manter o resultado' }}</h2>
            <span class="mhead__fill"></span>
          </div>
          <div class="mbody results__priority-body">
            <div>
              <p class="results__priority-theme">{{ priority.theme }} · {{ priority.score }}/100</p>
              <h3>{{ priority.title }}</h3>
              <p>{{ priority.desc }}</p>
              <div v-if="priority.evidence" class="results__evidence">
                <strong>Resposta que merece atenção · {{ priority.evidence.score }}/100</strong>
                <p>{{ priority.evidence.question }}</p>
                <p>{{ priority.evidence.answer }}</p>
              </div>
            </div>
            <button type="button" class="btn results__btn results__restart" @click="askAboutAction(priority, $event)">
              <span aria-hidden="true">✦</span> Como faço isso?
            </button>
          </div>
        </div>
      </div>

      <details class="results__analysis" @toggle="refreshReveals">
        <summary class="results__analysis-toggle">
          <span>Ver análise completa</span>
          <small>Radar, respostas por tema e histórico</small>
        </summary>
        <div class="results__analysis-content">
          <!-- radar comparativo -->
          <div class="frame mod" v-reveal>
            <span class="frame__led frame__led--solo" data-led="2"></span>
            <div class="frame__in">
              <div class="mhead">
                <span class="index">03</span>
                <h2 class="mhead__t" v-scramble>Radar comparativo</h2>
                <span class="mhead__fill"></span>
                <label v-if="compareOptions.length" class="cmp">
                  <span class="cmp__k">Comparar com</span>
                  <select v-model="referenceId" class="cmp__sel" aria-label="Avaliação de referência">
                    <option v-for="o in compareOptions" :key="o.id" :value="o.id">{{ o.label }}</option>
                  </select>
                </label>
                <span v-else class="mhead__meta">Sem referência</span>
              </div>
              <div class="mfoot">
                <span>Pesos no cálculo:</span>
                <span v-for="theme in themes" :key="theme"><b>{{ theme }} {{ weightLabel(theme) }}</b></span>
              </div>
              <RadarChart
                :scores="themeScores"
                :previous="previousScores"
                :previous-date="previousDate"
                :questions="questions"
                :answers="answers"
              />
            </div>
          </div>

          <!-- análise por tema e plano de ação -->
          <div class="results__row">
            <!-- notas por tema -->
            <div class="frame mod" v-reveal>
              <span class="frame__led frame__led--solo" data-led="3"></span>
              <div class="frame__in">
                <div class="mhead">
                  <span class="index">04</span>
                  <h2 class="mhead__t" v-scramble>Notas por tema</h2>
                  <span class="mhead__fill"></span>
                  <span class="mhead__meta mhead__meta--long">Do mais frágil ao mais forte</span>
                </div>
                <div class="rows">
                  <div v-for="(item, i) in themeAnalysis" :key="item.theme" class="theme-analysis">
                    <ThemeCard
                      :theme="item.theme"
                      :score="item.score"
                      :is-weakest="item.theme === weakestTheme"
                      :index="i"
                    />
                    <details class="theme-analysis__details" @toggle="refreshReveals">
                      <summary>Ver respostas de {{ item.theme }}</summary>
                      <dl v-if="item.responses.length">
                        <div v-for="response in item.responses" :key="response.question" class="theme-analysis__response">
                          <dt>{{ response.question }}</dt>
                          <dd>{{ response.answer }} <span>{{ response.score }} pts</span></dd>
                        </div>
                      </dl>
                      <p v-else>As respostas deste tema não estão disponíveis.</p>
                      <p><strong>Ação recomendada:</strong> {{ item.title }}.</p>
                      <p>{{ item.desc }}</p>
                      <button type="button" class="btn btn--ghost results__btn" @click="askAboutAction(item, $event)">
                        Perguntar ao Osmair sobre {{ item.theme }}
                      </button>
                    </details>
                  </div>
                </div>
              </div>
            </div>

            <!-- plano de ação -->
            <div class="frame mod" v-reveal>
              <span class="frame__led frame__led--solo" data-led="4"></span>
              <div class="frame__in">
                <div class="mhead">
                  <span class="index">05</span>
                  <h2 class="mhead__t" v-scramble>Plano de ação</h2>
                  <span class="mhead__fill"></span>
                  <span class="mhead__meta">{{ actionPlan.length }} itens</span>
                </div>
                <ActionPlanList :items="actionPlan" />
              </div>
            </div>
          </div>

          <!-- mudanças nas respostas com uma avaliação de referência -->
          <div v-if="previousEntry" class="frame mod" v-reveal>
            <span class="frame__led frame__led--solo" data-led="5"></span>
            <div class="frame__in">
              <div class="mhead">
                <span class="index">06</span>
                <h2 class="mhead__t" v-scramble>Mudanças nas respostas</h2>
                <span class="mhead__fill"></span>
                <span class="mhead__meta mhead__meta--long">vs {{ previousDate }}</span>
              </div>
              <AnswerChanges
                :questions="questions"
                :answers="answers"
                :previous-answers="previousEntry.answers || null"
              />
            </div>
          </div>

          <!-- histórico -->
          <div class="frame mod" v-reveal>
            <span class="frame__led frame__led--solo" data-led="6"></span>
            <div class="frame__in">
              <div class="mhead">
                <span class="index">{{ previousEntry ? '07' : '06' }}</span>
                <h2 class="mhead__t" v-scramble>Histórico</h2>
                <span class="mhead__fill"></span>
                <span class="mhead__meta">{{ history.length === 1 ? '1 avaliação' : `${history.length} avaliações` }}</span>
              </div>
              <p v-if="history.length < 2" class="mbody results__empty">
                {{ history.length ? 'Faça outra avaliação para comparar a evolução da nota.' : 'Ainda não há avaliações salvas para comparar.' }}
              </p>
              <HistoryPanel
                v-else
                :entries="history"
                :current-id="currentId"
                :reference-id="previousEntry ? previousEntry.id : ''"
                @select-reference="referenceId = $event"
              />
            </div>
          </div>

        </div>
      </details>

      <!-- arquivos: relatório PDF + backup JSON -->
      <div class="frame mod" v-reveal>
        <span class="frame__led frame__led--solo" data-led="1"></span>
        <div class="frame__in">
          <div class="mhead">
            <span class="index">{{ previousEntry ? '08' : '07' }}</span>
            <h2 class="mhead__t" v-scramble>Arquivos</h2>
            <span class="mhead__fill"></span>
            <span class="mhead__meta mhead__meta--long">Relatório e backup</span>
          </div>
          <div class="mbody">
            <DataActions
              :company-name="companyName"
              :entries="history"
              :questions="questions"
              :make-pdf="downloadPdf"
              @imported="$emit('history-updated', $event)"
            />
          </div>
        </div>
      </div>

      <!-- navegação -->
      <footer class="results__foot">
        <button type="button" class="btn btn--ghost results__btn" @click="$emit('home')">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          Voltar ao início
        </button>

        <button type="button" class="btn results__btn results__restart" @click="$emit('restart')">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M4 4v6h6M20 20v-6h-6M4.5 15a8 8 0 0 0 14 3.5M19.5 9a8 8 0 0 0-14-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          Refazer avaliação
        </button>
      </footer>
    </div>
  </section>
</template>

<script>
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import GaugeChart from './GaugeChart.vue'
import ThemeCard from './ThemeCard.vue'
import ActionPlanList from './ActionPlanList.vue'
import RadarChart from './RadarChart.vue'
import AnswerChanges from './AnswerChanges.vue'
import HistoryPanel from './HistoryPanel.vue'
import DataActions from './DataActions.vue'
import { sortChrono } from '../utils/storage.js'
import { THEME_WEIGHTS, getWeakestTheme, buildActionPlan, answerScore } from '../utils/scoring.js'

export default {
  name: 'ResultsView',
  components: { GaugeChart, ThemeCard, ActionPlanList, RadarChart, AnswerChanges, HistoryPanel, DataActions },
  props: {
    companyName: {
      type: String,
      required: true
    },
    responsavel: {
      type: String,
      default: ''
    },
    themeScores: {
      type: Object,
      required: true
    },
    overall: {
      type: Number,
      required: true
    },
    history: {
      type: Array,
      required: true
    },
    questions: {
      type: Array,
      required: true
    },
    answers: {
      type: Array,
      required: true
    },
    currentId: {
      type: String,
      default: ''
    },
    // false = a avaliação atual não foi gravada no navegador
    persisted: {
      type: Boolean,
      default: true
    }
  },
  emits: ['restart', 'home', 'history-updated', 'ask-assistant'],
  data() {
    return {
      referenceId: '',
      themes: Object.keys(THEME_WEIGHTS)
    }
  },
  created() {
    this.referenceId = this.defaultReferenceId()
  },
  watch: {
    // importação/substituição: se a referência sumiu, volta para a anterior
    history() {
      if (!this.previousEntry) this.referenceId = this.defaultReferenceId()
    }
  },
  computed: {
    issuedAt() {
      const d = new Date()
      const p = n => String(n).padStart(2, '0')
      return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
    },
    weakestTheme() {
      return getWeakestTheme(this.themeScores)
    },
    actionPlan() {
      return buildActionPlan(this.themeScores)
    },
    themeAnalysis() {
      const responses = this.questions.flatMap((question, index) => {
        const option = this.answers[index]
        const score = answerScore(question, option)
        if (score === null) return []
        return [{ theme: question.theme, question: question.text, answer: question.options[option], score }]
      })
      return this.actionPlan.map(item => {
        const themeResponses = responses.filter(response => response.theme === item.theme)
        const evidence = themeResponses
          .filter(response => response.score < 100)
          .sort((a, b) => a.score - b.score)[0]
        return { ...item, responses: themeResponses, evidence }
      })
    },
    priority() {
      return this.themeAnalysis[0]
    },
    sortedHistory() {
      return sortChrono(this.history)
    },
    // candidatas a referência: todas as avaliações persistidas, menos a atual
    others() {
      return this.sortedHistory.filter(e => e.id !== this.currentId)
    },
    compareOptions() {
      const prevId = this.defaultReferenceId()
      return this.others
        .map(e => ({
          id: e.id,
          label: `${this.fmtDate(e.date)} · ${e.overall}/100${e.id === prevId ? ' · anterior' : ''}`
        }))
        .reverse()
    },
    previousEntry() {
      if (!this.referenceId) return null
      return this.others.find(e => e.id === this.referenceId) || null
    },
    overallDelta() {
      return this.previousEntry ? this.overall - this.previousEntry.overall : null
    },
    previousScores() {
      return this.previousEntry ? this.previousEntry.themeScores : null
    },
    previousDate() {
      return this.previousEntry ? this.fmtDate(this.previousEntry.date) : ''
    }
  },
  methods: {
    refreshReveals() {
      ScrollTrigger.refresh(true)
    },
    askAboutAction({ theme, score, title, desc, evidence }, event) {
      this.$emit('ask-assistant', {
        question: `Como posso começar a ação “${title}” nesta semana?`,
        context: {
          tema: theme,
          nota: score,
          acao: `${title}. ${desc}`,
          pergunta: evidence?.question,
          resposta: evidence?.answer
        },
        trigger: event.currentTarget
      })
    },
    // referência padrão: a avaliação imediatamente anterior à atual
    defaultReferenceId() {
      const list = sortChrono(this.history)
      const i = list.findIndex(e => e.id === this.currentId)
      if (i > 0) return list[i - 1].id
      if (i === -1 && list.length) return list[list.length - 1].id
      return ''
    },
    fmtDate(iso) {
      const d = new Date(iso)
      if (isNaN(d)) return ''
      const p = n => String(n).padStart(2, '0')
      return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`
    },
    weightLabel(theme) {
      return `${Math.round(THEME_WEIGHTS[theme] * 100)}%`
    },
    // import dinâmico: jsPDF só é baixado quando o botão é clicado, em vez
    // de engordar o bundle inicial do app. O pequeno atraso é só pra dar
    // tempo do texto do botão decodificar (v-scramble) antes de disparar
    // o download — o PDF em si não anima, é um arquivo estático.
    // import dinâmico: jsPDF só é baixado quando o relatório é pedido.
    // Lança em caso de erro, para o DataActions mostrar a mensagem.
    async downloadPdf() {
      const { exportResultsPdf } = await import('../utils/pdfExport.js')
      exportResultsPdf({
        companyName: this.companyName,
        responsavel: this.responsavel,
        issuedAt: this.issuedAt,
        overall: this.overall,
        themeScores: this.themeScores,
        actionPlan: this.actionPlan,
        previousScores: this.previousScores,
        previousDate: this.previousDate,
        previousOverall: this.previousEntry ? this.previousEntry.overall : null,
        history: this.sortedHistory,
        currentId: this.currentId,
        referenceId: this.previousEntry ? this.previousEntry.id : ''
      })
    }
  }
}
</script>

<style scoped>
.results {
  padding: clamp(28px, 5vh, 48px) 0 clamp(56px, 9vh, 88px);
}

.mod {
  --cut: 18px;
}

/* no mobile o par não existe visualmente (display: contents): os módulos
   continuam empilhados, um por vez, como sempre. */
.results__row {
  display: contents;
}

.results__priority-body {
  display: grid;
  gap: 16px 24px;
  align-items: start;
}

.results__priority-body h3,
.results__priority-body p,
.results__evidence p {
  margin: 0;
}

.results__priority-body h3 {
  margin-bottom: 6px;
  font-size: clamp(15px, 2vw, 20px);
}

.results__priority-body p,
.theme-analysis__details p,
.results__empty {
  color: var(--ink-mid);
}

.results__priority-body .results__priority-theme {
  margin-bottom: 6px;
  color: var(--ink-lo);
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.results__priority-body button {
  justify-self: start;
}

.results__evidence {
  margin-top: 15px;
  padding: 9px 0 9px 13px;
  border-left: 2px solid var(--line-strong);
}

.results__evidence strong,
.theme-analysis__response span {
  color: var(--ink-lo);
  font-size: 11px;
}

.results__analysis {
  margin-block: 14px;
}

.results__analysis-toggle,
.theme-analysis__details summary {
  cursor: pointer;
}

.results__analysis-toggle {
  min-height: 44px;
  padding: 12px 16px;
  border: 1px solid var(--line-strong);
  background: var(--panel);
}

.results__analysis-toggle:hover {
  background: var(--panel-hover);
}

.results__analysis-toggle small {
  display: inline-block;
  margin-inline-start: 9px;
  color: var(--ink-lo);
}

.results__analysis-content {
  margin-top: 12px;
}

.theme-analysis__details {
  padding: 0 16px 10px;
  border-bottom: 1px solid var(--line);
}

.theme-analysis__details summary {
  min-height: 44px;
  padding-block: 10px;
  color: var(--ink-mid);
}

.theme-analysis__details dl,
.theme-analysis__details dd {
  margin: 0;
}

.theme-analysis__response {
  padding: 9px 0;
  border-bottom: 1px solid var(--line-soft);
}

.theme-analysis__response dd {
  color: var(--ink-mid);
}

.theme-analysis__response span {
  margin-inline-start: 5px;
  white-space: nowrap;
}

@media (min-width: 880px) {
  .results__summary {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    gap: 14px;
  }

  .results__priority-body {
    grid-template-columns: minmax(0, 1fr) auto;
  }
}

.results__warn {
  margin: 0 0 16px;
  padding: 12px 14px;
  border: 1px solid var(--warn);
  background: var(--warn-bg);
  color: var(--ink);
  font-size: 12.5px;
  line-height: 1.55;
}

.results__warn b {
  color: var(--warn-ink);
}

.results__company {
  font-size: clamp(19px, 4.4vw, 27px);
  letter-spacing: -0.05em;
  margin-bottom: 16px;
  overflow-wrap: anywhere;
}

.results__meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px 26px;
  padding-top: 13px;
  border-top: 1px solid var(--line);
}

/* nome livre: ocupa a linha toda e quebra em vez de vazar */
.results__resp {
  grid-column: 1 / -1;
}

.results__resp .readout__v {
  white-space: normal;
  text-align: right;
  overflow-wrap: anywhere;
}

.results__gauge :deep(.gauge) {
  padding: clamp(14px, 2.5vh, 22px) 0 clamp(16px, 2.5vh, 24px);
}

/* seletor de referência no cabeçalho do radar */
.cmp {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.cmp__k { white-space: nowrap; }

.cmp__sel {
  font: inherit;
  font-size: 10px;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--crit-ink);
  background: var(--panel-deep);
  border: 1px solid var(--line-strong);
  border-radius: 0;
  padding: 4px 8px;
  max-width: 220px;
  cursor: pointer;
}

.cmp__sel:focus-visible {
  outline: 1px solid var(--crit);
  outline-offset: 2px;
}

@media (max-width: 560px) {
  .cmp__k { display: none; }
  .cmp__sel { max-width: 150px; }
}

.results__foot {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 34px;
  padding-top: 22px;
  border-top: 1px solid var(--line);
}

.results__btn {
  min-height: 48px;
  gap: 9px;
  padding: 0 17px;
  font-size: 12px;
  letter-spacing: 0.02em;
  text-transform: none;
}

.results__btn svg {
  flex: none;
}

.results__restart {
  color: var(--accent-ink);
  background: var(--accent);
  font-weight: 600;
  clip-path: polygon(8px 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%, 0 8px);
}

.results__restart:hover {
  background: color-mix(in srgb, var(--accent) 86%, var(--panel));
}

.results__restart:focus-visible {
  outline: 2px solid var(--accent-ink);
  outline-offset: -4px;
}

@media (max-width: 480px) {
  .results__foot {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 5px;
    padding-top: 16px;
  }
}

@media (max-width: 560px) {
  .results__meta {
    grid-template-columns: minmax(0, 1fr);
  }
}

/* desktop: mesma rolagem vertical de sempre, só com um pouco mais de
   respiro e textos maiores agora que sobra largura */
@media (min-width: 980px) {
  .results {
    padding-top: clamp(28px, 5vh, 56px);
  }

  .results__company {
    font-size: clamp(21px, 1.8vw, 28px);
  }

  .mbody {
    padding: 26px 22px;
  }
}
</style>