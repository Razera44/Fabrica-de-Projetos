<template>
  <div class="app">
    <!-- ambiente global: montado uma única vez, nunca reinicia entre telas -->
    <AmbientBackground />

    <div class="app-shell">
      <AppHeader :company-name="companyName" :show-home="view !== 'intro'" @home="goHome" />

      <ProgressBand
        v-if="view === 'quiz'"
        :theme="currentQuestion.theme"
        :current="current + 1"
        :total="questions.length"
      />

      <main class="app-main">
        <Transition :name="transitionName" mode="out-in">
          <IntroScreen
            v-if="view === 'intro'"
            key="intro"
            :initial-name="companyName"
            :initial-responsavel="responsavel"
            @start="handleStart"
          />

          <QuestionCard
            v-else-if="view === 'quiz'"
            :key="'q-' + current"
            :question="currentQuestion"
            :index="current"
            :total="questions.length"
            :answers="answers"
            @select="selectAnswer"
            @back="goBack"
            @next="goNext"
          />

          <DoneScreen
            v-else-if="view === 'done'"
            key="done"
            :total="questions.length"
            @calculate="calculate"
          />

          <ResultsView
            v-else-if="view === 'results'"
            key="results"
            :company-name="companyName"
            :responsavel="responsavel"
            :theme-scores="themeScores"
            :overall="overall"
            :history="history"
            :current-id="currentId"
            :persisted="persisted"
            @history-updated="history = $event"
            @ask-assistant="assistantRequest = $event"
            :questions="questions"
            :answers="answers"
            @restart="restart"
            @home="goHome"
          />
        </Transition>
      </main>
    </div>
    <AssistantChat
      v-if="view === 'results'"
      :scores="themeScores"
      :company-name="companyName"
      :context-request="assistantRequest"
    />
  </div>
</template>

<script>
import { defineAsyncComponent } from 'vue'
import AmbientBackground from './components/AmbientBackground.vue'
import AppHeader from './components/AppHeader.vue'
import ProgressBand from './components/ProgressBand.vue'
import IntroScreen from './components/IntroScreen.vue'
import QuestionCard from './components/QuestionCard.vue'
import DoneScreen from './components/DoneScreen.vue'
const ResultsView = defineAsyncComponent(() => import('./components/ResultsView.vue'))
const AssistantChat = defineAsyncComponent(() => import('./components/AssistantChat.vue'))

import { questions } from './data/questions.js'
import { computeThemeScores, computeOverallScore } from './utils/scoring.js'
import { loadCompanyName, saveCompanyName, loadHistory, saveAssessment } from './utils/storage.js'
import { sendAssessment } from './utils/backend.js'

export default {
  name: 'App',
  components: { AmbientBackground, AppHeader, ProgressBand, IntroScreen, QuestionCard, DoneScreen, ResultsView, AssistantChat },
  data() {
    return {
      view: 'intro',
      questions,
      companyName: '',
      responsavel: '',
      current: 0,
      answers: new Array(questions.length).fill(null),
      history: [],
      // id da avaliação feita nesta sessão (a "atual" no histórico)
      currentId: '',
      // false quando o navegador não deixou gravar a avaliação atual
      persisted: true,
      themeScores: {},
      overall: 0,
      assistantRequest: null,
      // sentido da última navegação: define de que lado o próximo card entra
      navDirection: 'fwd'
    }
  },
  computed: {
    currentQuestion() {
      return this.questions[this.current]
    },
    // dentro do questionário a troca é direcional; entre telas, vertical
    transitionName() {
      if (this.view !== 'quiz') return 'screen'
      return this.navDirection === 'back' ? 'q-back' : 'q-fwd'
    }
  },
  mounted() {
    this.companyName = loadCompanyName()
    this.history = loadHistory(this.companyName)
  },
  methods: {
    handleStart({ name, responsavel }) {
      this.companyName = name
      this.responsavel = responsavel
      saveCompanyName(name)
      this.history = loadHistory(name)
      this.answers = new Array(this.questions.length).fill(null)
      this.current = 0
      this.navDirection = 'fwd'
      this.view = 'quiz'
    },
    selectAnswer(optionIndex) {
      this.answers[this.current] = optionIndex
    },
    // em telas baixas o painel pode rolar: cada item começa do topo,
    // sem animação de rolagem (que seria lida como a tela "pulando")
    toTop() {
      if (window.scrollY > 0) window.scrollTo(0, 0)
    },
    goNext() {
      if (this.current === this.questions.length - 1) {
        this.view = 'done'
        this.toTop()
        return
      }
      this.navDirection = 'fwd'
      this.current += 1
      this.toTop()
    },
    goBack() {
      if (this.current === 0) return
      this.navDirection = 'back'
      this.current -= 1
      this.toTop()
    },
    async calculate() {
      this.themeScores = computeThemeScores(this.questions, this.answers)
      this.overall = computeOverallScore(this.themeScores)
      const saved = saveAssessment({
        date: new Date().toISOString(),
        overall: this.overall,
        themeScores: this.themeScores,
        // respostas guardadas para comparar pergunta a pergunta depois
        answers: this.answers.slice(),
        companyName: this.companyName,
        responsavel: this.responsavel
      })
      this.currentId = saved.id
      this.persisted = saved.persisted
      this.history = saved.history
      this.view = 'results'
      try {
        await sendAssessment(this.companyName, this.responsavel, this.answers)
      } catch (error) {
        console.warn('Não foi possível sincronizar a avaliação com a API:', error)
      }
    },
    restart() {
      this.assistantRequest = null
      this.answers = new Array(this.questions.length).fill(null)
      this.current = 0
      this.navDirection = 'fwd'
      this.view = 'quiz'
    },
    goHome() {
      this.assistantRequest = null
      this.view = 'intro'
    }
  }
}
</script>

<style scoped>
.app {
  position: relative;
  min-height: 100vh;
}

.app-shell {
  position: relative;
  z-index: 1;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.app-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  /* piso de altura: mesmo no instante em que uma tela sai e a outra ainda não
     entrou, o container não encolhe — é o que evitaria qualquer salto da
     página (e o consequente reposicionamento da barra de rolagem) */
  min-height: 60vh;
  /* impede o navegador de reajustar o scroll sozinho quando o conteúdo troca */
  overflow-anchor: none;
}
</style>