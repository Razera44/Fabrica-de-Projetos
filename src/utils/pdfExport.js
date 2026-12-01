// Geração do PDF do relatório de diagnóstico.
//
// Usa a linguagem visual do app (src/style.css): fundo claro, fonte
// monoespaçada, texto escuro, painéis com borda fina e faixas de risco
// coloridas. Tudo desenhado direto com jsPDF (texto e formas — sem
// html2canvas), então o PDF não é uma "foto" da tela, mas segue a mesma
// linguagem visual.

import { jsPDF, GState } from 'jspdf'
import { THEME_WEIGHTS, getTier } from './scoring.js'
import { exportFileName } from './storage.js'
import { prepareHistory, historyStats, formatDate, labelStep } from './history.js'
import { AZERET_MONO_REGULAR_BASE64 } from './fonts/azeretMonoRegular.js'
import { AZERET_MONO_SEMIBOLD_BASE64 } from './fonts/azeretMonoSemiBold.js'

// Paleta extraída de src/style.css. Os tons de --line/--ink que na tela são
// brancos com opacidade (sobre fundo escuro) viram aqui cinzas sólidos
// equivalentes, já que o PDF não compõe transparência do mesmo jeito.
const BG = [255, 255, 255]
const PANEL = [248, 249, 250]
const LINE = [110, 116, 122]
const LINE_SOFT = [215, 219, 223]
const INK = [24, 29, 33]
const INK_MID = [65, 72, 78]
const INK_LO = [91, 99, 106]

const CRIT = [170, 44, 57]
const WARN = [151, 99, 13]
const SAFE = [18, 121, 58]
const REF = [59, 130, 246] // azul de referência (#3B82F6)
const TONE_COLOR = { crit: CRIT, warn: WARN, safe: SAFE }
const TONE_LABEL = { crit: 'Crítico', warn: 'Importante', safe: 'Recomendado' }

// Mesma fonte usada na tela (src/style.css: 'Azeret Mono'), embutida no PDF
// como TTF em base64 — não é mais uma aproximação com uma monoespaçada
// genérica. 'normal' usa o peso 400 e 'bold' usa o peso 600 (o mesmo peso
// que a tela usa para títulos e destaques).
const FONT = 'AzeretMono'

function registerFont(doc) {
  doc.addFileToVFS('AzeretMono-Regular.ttf', AZERET_MONO_REGULAR_BASE64)
  doc.addFont('AzeretMono-Regular.ttf', FONT, 'normal')
  doc.addFileToVFS('AzeretMono-SemiBold.ttf', AZERET_MONO_SEMIBOLD_BASE64)
  doc.addFont('AzeretMono-SemiBold.ttf', FONT, 'bold')
}

function paintBackground(doc) {
  const w = doc.internal.pageSize.getWidth()
  const h = doc.internal.pageSize.getHeight()
  doc.setFillColor(...BG)
  doc.rect(0, 0, w, h, 'F')
}

function newPage(doc) {
  doc.addPage()
  paintBackground(doc)
  return 60
}

function fitBlock(doc, y, height) {
  return y + height > doc.internal.pageSize.getHeight() - 50 ? newPage(doc) : y
}

// Cabeçalho de seção no estilo do .section-head da tela: "[01] TÍTULO ----"
function sectionHead(doc, index, title, x, y, width) {
  doc.setFont(FONT, 'bold')
  doc.setFontSize(9)
  doc.setTextColor(...INK)
  doc.setDrawColor(...LINE)

  const boxW = doc.getTextWidth(index) + 10
  doc.rect(x, y - 9, boxW, 13)
  doc.text(index, x + 5, y)

  doc.setFontSize(10.5)
  const label = title.toUpperCase()
  doc.text(label, x + boxW + 10, y, { charSpace: 0.6 })

  const labelW = doc.getTextWidth(label) + label.length * 0.6
  const lineStart = x + boxW + 10 + labelW + 10
  doc.setLineDashPattern([1, 1.6], 0)
  doc.line(lineStart, y - 3, x + width, y - 3)
  doc.setLineDashPattern([], 0)
}

function signed(n) {
  return n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : '0'
}

// Polígono fechado a partir de pontos absolutos (jsPDF.lines usa deltas)
function polygon(doc, pts, style) {
  const segs = []
  for (let i = 1; i < pts.length; i += 1) {
    segs.push([pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y])
  }
  doc.lines(segs, pts[0].x, pts[0].y, [1, 1], style, true)
}

function withOpacity(doc, opacity, fn) {
  doc.saveGraphicsState()
  doc.setGState(new GState({ opacity, 'stroke-opacity': opacity }))
  fn()
  doc.restoreGraphicsState()
}

// Radar no mesmo desenho da tela: faixas de risco, grade, referência em
// vermelho tracejado e a avaliação atual em traço claro com vértices
// coloridos pela faixa.
function drawRadar(doc, cx, cy, R, themeScores, previousScores) {
  const themes = Object.keys(THEME_WEIGHTS)
  const pt = (i, v, extra = 0) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / themes.length
    const r = (R * Math.max(0, Math.min(100, v || 0))) / 100 + extra
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
  }
  const ring = lvl => themes.map((_, i) => pt(i, lvl))

  // faixas (de fora pra dentro, cada uma pinta por cima da anterior)
  ;[[100, 0.03], [70, 0.06], [40, 0.1]].forEach(([lvl, op]) => {
    withOpacity(doc, op, () => {
      doc.setFillColor(...INK)
      polygon(doc, ring(lvl), 'F')
    })
  })

  doc.setLineWidth(0.5)
  ;[20, 40, 60, 80, 100].forEach(lvl => {
    doc.setDrawColor(...(lvl === 40 || lvl === 100 ? LINE : LINE_SOFT))
    if (lvl !== 40 && lvl !== 100) doc.setLineDashPattern([1, 2], 0)
    polygon(doc, ring(lvl), 'S')
    doc.setLineDashPattern([], 0)
  })
  doc.setDrawColor(...LINE)
  polygon(doc, ring(70), 'S')

  themes.forEach((_, i) => {
    const p = pt(i, 100)
    doc.setDrawColor(...LINE_SOFT)
    doc.line(cx, cy, p.x, p.y)
  })

  doc.setFont(FONT, 'normal')
  doc.setFontSize(6.5)
  doc.setTextColor(...INK_MID)
  ;[20, 40, 60, 80].forEach(lvl => doc.text(String(lvl), cx + 3, pt(0, lvl).y + 2))

  if (previousScores) {
    const prev = themes.map((t, i) => pt(i, previousScores[t]))
    withOpacity(doc, 0.12, () => {
      doc.setFillColor(...REF)
      polygon(doc, prev, 'F')
    })
    doc.setDrawColor(...REF)
    doc.setLineWidth(1)
    doc.setLineDashPattern([4, 3], 0)
    polygon(doc, prev, 'S')
    doc.setLineDashPattern([], 0)
    prev.forEach(p => {
      doc.setFillColor(...BG)
      doc.circle(p.x, p.y, 2, 'FD')
    })
  }

  const cur = themes.map((t, i) => pt(i, themeScores[t]))
  withOpacity(doc, 0.14, () => {
    doc.setFillColor(...INK)
    polygon(doc, cur, 'F')
  })
  doc.setDrawColor(...INK)
  doc.setLineWidth(1.4)
  polygon(doc, cur, 'S')
  doc.setLineWidth(0.5)

  themes.forEach((t, i) => {
    const p = cur[i]
    doc.setFillColor(...TONE_COLOR[getTier(themeScores[t]).tone])
    doc.rect(p.x - 3, p.y - 3, 6, 6, 'F')
  })

  // rótulos
  themes.forEach((t, i) => {
    const p = pt(i, 100, 14)
    const c = Math.cos(-Math.PI / 2 + (i * 2 * Math.PI) / themes.length)
    const align = Math.abs(c) < 0.3 ? 'center' : c > 0 ? 'left' : 'right'
    const dy = i === 0 ? -4 : i === 2 ? 8 : 3
    doc.setFont(FONT, 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...INK)
    doc.text(`${t.toUpperCase()} ${themeScores[t]}`, p.x, p.y + dy, { align })
  })
}

export function exportResultsPdf({
  companyName,
  responsavel,
  issuedAt,
  overall,
  themeScores,
  actionPlan,
  previousScores = null,
  previousDate = '',
  previousOverall = null,
  history = [],
  currentId = '',
  referenceId = ''
}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  registerFont(doc)
  paintBackground(doc)

  const pageWidth = doc.internal.pageSize.getWidth()
  const marginX = 48
  const contentWidth = pageWidth - marginX * 2
  let y = 48

  // Cabeçalho
  doc.setFont(FONT, 'bold')
  doc.setFontSize(18)
  doc.setTextColor(...INK)
  doc.text('Sentinela Security', marginX, y)

  doc.setFont(FONT, 'normal')
  doc.setFontSize(9)
  doc.setTextColor(...INK_LO)
  doc.text('RELATÓRIO DE DIAGNÓSTICO DE SEGURANÇA DIGITAL', marginX, y + 14, { charSpace: 0.5 })
  y += 33

  doc.setFont(FONT, 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...INK)
  // nome longo quebra em mais de uma linha em vez de estourar a página
  const nameLines = doc.splitTextToSize(companyName || 'Empresa', contentWidth)
  doc.text(nameLines, marginX, y)
  y += (nameLines.length - 1) * 16

  doc.setFont(FONT, 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...INK_LO)
  doc.text(`EMITIDO EM ${issuedAt.toUpperCase()}`, marginX, y + 13, { charSpace: 0.4 })
  y += 26

  if (responsavel) {
    const lines = doc.splitTextToSize(`RESPONSÁVEL: ${responsavel}`, contentWidth - 20)
    doc.text(lines, marginX, y - 4, { charSpace: 0.2 })
    y += lines.length * 11
  }

  doc.setDrawColor(...LINE)
  doc.line(marginX, y, pageWidth - marginX, y)
  y += 18

  // Índice geral — painel com moldura, igual ao card da ResultsView
  const tier = getTier(overall)
  const panelH = 70
  doc.setDrawColor(...LINE)
  doc.setFillColor(...PANEL)
  doc.rect(marginX, y, contentWidth, panelH, 'FD')

  const padIn = 20
  doc.setFont(FONT, 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(...INK_LO)
  doc.text('ÍNDICE GERAL', marginX + padIn, y + 19, { charSpace: 0.6 })

  doc.setTextColor(...(TONE_COLOR[tier.tone]))
  doc.text(tier.label.toUpperCase(), pageWidth - marginX - padIn, y + 19, {
    align: 'right',
    charSpace: 0.6
  })

  doc.setFont(FONT, 'bold')
  doc.setFontSize(34)
  doc.setTextColor(...INK)
  doc.text(String(overall), marginX + padIn, y + 54)
  const overallWidth = doc.getTextWidth(String(overall))
  doc.setFont(FONT, 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...INK_LO)
  doc.text('/100', marginX + padIn + overallWidth + 6, y + 54)

  if (previousOverall !== null && previousOverall !== undefined) {
    const d = overall - previousOverall
    doc.setFont(FONT, 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...(d > 0 ? SAFE : d < 0 ? CRIT : INK_LO))
    doc.text(signed(d), pageWidth - marginX - padIn, y + 43, { align: 'right' })
    doc.setFont(FONT, 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...INK_LO)
    doc.text(`VS ${previousDate || 'ANTERIOR'} (${previousOverall}/100)`, pageWidth - marginX - padIn, y + 56, {
      align: 'right',
      charSpace: 0.4
    })
  }

  y += panelH + 25

  // Radar comparativo
  sectionHead(doc, '01', 'Radar e notas por tema', marginX, y, contentWidth)
  y += 18
  const radarR = 56
  const radarCx = marginX + 130
  const radarCy = y + radarR + 18
  drawRadar(doc, radarCx, radarCy, radarR, themeScores, previousScores)

  // tabela ao lado: tema | atual | referência | Δ
  const tx = marginX + 260
  const tw = pageWidth - marginX - tx
  let ty = y + 20
  doc.setFont(FONT, 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(...INK_LO)
  doc.text('TEMA', tx, ty, { charSpace: 0.5 })
  const currentX = tx + tw * (previousScores ? 0.55 : 1)
  doc.text('ATUAL', currentX, ty, { align: 'right', charSpace: 0.5 })
  if (previousScores) {
    doc.text('REF.', tx + tw * 0.78, ty, { align: 'right', charSpace: 0.5 })
    doc.text('DIF.', tx + tw, ty, { align: 'right', charSpace: 0.5 })
  }
  ty += 8
  doc.setDrawColor(...LINE)
  doc.line(tx, ty, tx + tw, ty)
  ty += 13
  Object.keys(THEME_WEIGHTS).forEach(theme => {
    const cur = themeScores[theme]
    doc.setFont(FONT, 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...INK_MID)
    doc.text(theme.toUpperCase(), tx, ty, { charSpace: 0.4 })
    doc.setFont(FONT, 'bold')
    doc.setTextColor(...TONE_COLOR[getTier(cur).tone])
    doc.text(`${cur}/100`, currentX, ty, { align: 'right' })
    if (previousScores) {
      const prev = previousScores[theme] ?? 0
      const d = cur - prev
      doc.setFont(FONT, 'normal')
      doc.setTextColor(...REF)
      doc.text(String(prev), tx + tw * 0.78, ty, { align: 'right' })
      doc.setFont(FONT, 'bold')
      doc.setTextColor(...(d > 0 ? SAFE : d < 0 ? CRIT : INK_LO))
      doc.text(signed(d), tx + tw, ty, { align: 'right' })
    }
    ty += 5
    doc.setDrawColor(...LINE_SOFT)
    doc.line(tx, ty, tx + tw, ty)
    ty += 13
  })

  // legenda
  ty += 4
  doc.setLineWidth(1.4)
  doc.setDrawColor(...INK)
  doc.line(tx, ty - 3, tx + 14, ty - 3)
  doc.setLineWidth(0.5)
  doc.setFont(FONT, 'normal')
  doc.setFontSize(7.5)
  doc.setTextColor(...INK_LO)
  doc.text('ATUAL', tx + 20, ty, { charSpace: 0.4 })
  if (previousScores) {
    doc.setLineWidth(1)
    doc.setDrawColor(...REF)
    doc.setLineDashPattern([3, 2], 0)
    doc.line(tx + 70, ty - 3, tx + 84, ty - 3)
    doc.setLineDashPattern([], 0)
    doc.setLineWidth(0.5)
    doc.text(`REFERÊNCIA ${previousDate}`, tx + 90, ty, { charSpace: 0.4 })
  } else {
    doc.text('SEM AVALIAÇÃO ANTERIOR', tx + 70, ty, { charSpace: 0.4 })
  }

  y = Math.max(radarCy + radarR + 22, ty) + 18

  // Plano de ação: mede o item inteiro antes de fazer a quebra.
  const textX = marginX + 30
  const textWidth = contentWidth - 30
  const actionRows = actionPlan.map(item => {
    doc.setFont(FONT, 'bold')
    doc.setFontSize(11)
    const titleLines = doc.splitTextToSize(item.title, textWidth)
    doc.setFont(FONT, 'normal')
    doc.setFontSize(9)
    const descLines = doc.splitTextToSize(item.desc, textWidth)
    return { item, titleLines, descLines, height: 26 + titleLines.length * 13 + descLines.length * 11 }
  })

  y = fitBlock(doc, y, 25 + (actionRows[0]?.height ?? 0))
  sectionHead(doc, '02', 'Plano de ação priorizado', marginX, y, contentWidth)
  y += 25

  actionRows.forEach(({ item, titleLines, descLines, height }, i) => {
    y = fitBlock(doc, y, height)
    const num = String(i + 1).padStart(2, '0')
    doc.setDrawColor(...LINE)
    doc.rect(marginX, y - 9, 19, 12)
    doc.setFont(FONT, 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...INK)
    doc.text(num, marginX + 4, y)

    const themeLabel = item.theme.toUpperCase()
    doc.text(themeLabel, textX, y, { charSpace: 0.5 })
    const themeWidth = doc.getTextWidth(themeLabel) + themeLabel.length * 0.5

    doc.setFont(FONT, 'normal')
    doc.setTextColor(...TONE_COLOR[item.tone])
    doc.text(`  •  ${TONE_LABEL[item.tone].toUpperCase()}`, textX + themeWidth, y)

    doc.setFont(FONT, 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...INK)
    doc.text(titleLines, textX, y + 14, { lineHeightFactor: 13 / 11 })

    doc.setFont(FONT, 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...INK_LO)
    doc.text(descLines, textX, y + 16 + titleLines.length * 13, { lineHeightFactor: 11 / 9 })

    doc.setDrawColor(...LINE_SOFT)
    doc.line(marginX, y + height - 13, pageWidth - marginX, y + height - 13)
    y += height
  })

  drawHistorySection(doc, y, { history, currentId, referenceId, marginX, contentWidth })

  // rodapé com numeração em todas as páginas
  const total = doc.internal.getNumberOfPages()
  for (let i = 1; i <= total; i += 1) {
    doc.setPage(i)
    doc.setFont(FONT, 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...INK_LO)
    // uma linha só, sem invadir a numeração de página à direita
    const footerText = `Sentinela Security · ${companyName || 'Empresa'} · ${issuedAt}`
    doc.text(doc.splitTextToSize(footerText, contentWidth - 80)[0], marginX, 820, { charSpace: 0.3 })
    doc.text(`${i}/${total}`, pageWidth - marginX, 820, { align: 'right' })
  }

  doc.save(exportFileName(companyName) + '.pdf')
}

function drawHistorySection(doc, y, { history, currentId, referenceId, marginX, contentWidth }) {
  const { points, invalidDates } = prepareHistory(history)
  const stats = historyStats(points, currentId)
  const hasComparison = points.length >= 2
  const relativeHeight = stats.deltaPct === null ? 0 : 18
  const tableStartHeight = points.length ? 40 : 0
  const warningHeight = invalidDates ? 16 : 0
  const chartHeight = 136
  const sectionHeight = hasComparison ? 186 + chartHeight + relativeHeight : 38
  y = fitBlock(doc, y, sectionHeight + tableStartHeight + warningHeight)
  sectionHead(doc, '03', 'Histórico de avaliações', marginX, y, contentWidth)
  y += 22

  if (hasComparison) {
    // identificação da avaliação atual e da referência
    doc.setFont(FONT, 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...INK_MID)
    const cur = stats.current
    const ref = points.find(p => p.id === referenceId)
    doc.text(`AVALIAÇÃO ATUAL: ${cur ? `#${cur.n} · ${formatDate(cur.date, true)} · ${cur.overall}/100` : '—'}`, marginX, y, { charSpace: 0.3 })
    y += 14
    doc.setTextColor(...REF)
    doc.text(`REFERÊNCIA: ${ref ? `#${ref.n} · ${formatDate(ref.date, true)} · ${ref.overall}/100` : 'sem referência'}`, marginX, y, { charSpace: 0.3 })
    y += 22

    // indicadores
    const cells = [
      ['ATUAL', cur ? `${cur.overall}/100` : '—'],
      ['ANTERIOR', stats.previous ? `${stats.previous.overall}/100` : '—'],
      ['VARIAÇÃO', stats.deltaPts === null ? '—' : `${signed(stats.deltaPts)} pts`],
      ['AVALIAÇÕES', String(stats.count)]
    ]
    const cw = contentWidth / 4
    doc.setDrawColor(...LINE)
    doc.rect(marginX, y, contentWidth, 46)
    cells.forEach(([k, v], i) => {
      const cx = marginX + cw * i
      if (i) doc.line(cx, y, cx, y + 46)
      doc.setFont(FONT, 'normal')
      doc.setFontSize(7)
      doc.setTextColor(...INK_LO)
      doc.text(k, cx + 10, y + 15, { charSpace: 0.5 })
      doc.setFont(FONT, 'bold')
      doc.setFontSize(14)
      const col = i === 2 && stats.deltaPts !== null ? (stats.deltaPts > 0 ? SAFE : stats.deltaPts < 0 ? CRIT : INK_LO) : INK
      doc.setTextColor(...col)
      doc.text(v, cx + 10, y + 36)
    })
    y += 64

    if (stats.deltaPct !== null) {
      doc.setFont(FONT, 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(...INK_LO)
      doc.text(`Variação relativa: ${signed(stats.deltaPct)}% (pontos e porcentagem são métricas diferentes).`, marginX, y)
      y += 18
    }

    // gráfico de linha: Y 0–100, X = avaliações em ordem cronológica
    const cx0 = marginX + 28
    const cw2 = contentWidth - 40
    const top = y + 8
    const X = i => cx0 + 12 + (i / (points.length - 1)) * (cw2 - 24)
    const Y = v => top + (1 - v / 100) * chartHeight

    doc.setFont(FONT, 'normal')
    doc.setFontSize(7)
    ;[0, 25, 50, 75, 100].forEach(v => {
      doc.setDrawColor(...(v === 0 ? LINE : LINE_SOFT))
      if (v) doc.setLineDashPattern([1, 2], 0)
      doc.line(cx0, Y(v), cx0 + cw2, Y(v))
      doc.setLineDashPattern([], 0)
      doc.setTextColor(...INK_LO)
      doc.text(String(v), cx0 - 6, Y(v) + 2.5, { align: 'right' })
    })

    doc.setDrawColor(...INK_MID)
    doc.setLineWidth(1.4)
    for (let i = 1; i < points.length; i += 1) {
      doc.line(X(i - 1), Y(points[i - 1].overall), X(i), Y(points[i].overall))
    }
    doc.setLineWidth(0.5)

    const step = labelStep(points.length, 7)
    points.forEach((p, i) => {
      const isCur = p.id === stats.current?.id
      const isRef = p.id === referenceId
      if (isRef) {
        doc.setDrawColor(...REF)
        doc.setLineWidth(1.2)
        doc.circle(X(i), Y(p.overall), 6, 'S')
        doc.setLineWidth(0.5)
      }
      doc.setDrawColor(...INK)
      doc.setFillColor(...(isCur ? INK : BG))
      doc.circle(X(i), Y(p.overall), isCur ? 3.6 : 2.8, 'FD')
      if (points.length <= 12) {
        doc.setFont(FONT, 'bold')
        doc.setFontSize(7.5)
        doc.setTextColor(...INK)
        doc.text(String(p.overall), X(i), Y(p.overall) - 8, { align: 'center' })
      }
      if (i % step === 0 || i === points.length - 1) {
        doc.setFont(FONT, 'normal')
        doc.setFontSize(6.5)
        doc.setTextColor(...INK_LO)
        doc.text(formatDate(p.date), X(i), top + chartHeight + 14, { align: 'center' })
      }
    })
    y = top + chartHeight + 34

    // legenda do gráfico
    doc.setFont(FONT, 'normal')
    doc.setFontSize(7)
    doc.setFillColor(...INK)
    doc.circle(marginX + 4, y - 2.5, 3, 'F')
    doc.setTextColor(...INK_LO)
    doc.text('ATUAL', marginX + 12, y, { charSpace: 0.4 })
    doc.setDrawColor(...REF)
    doc.circle(marginX + 64, y - 2.5, 4, 'S')
    doc.text('REFERÊNCIA', marginX + 72, y, { charSpace: 0.4 })
    y += 22
  }
 else {
    doc.setFont(FONT, 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...INK_LO)
    doc.text(points.length ? 'Uma avaliação registrada. Ainda não há evolução para comparar.' : 'Nenhuma avaliação registrada.', marginX, y)
    y += 16
  }

  if (invalidDates) {
    doc.setFontSize(7.5)
    doc.setTextColor(...WARN)
    doc.text(`${invalidDates} registro(s) com data inválida não aparecem no gráfico.`, marginX, y)
    y += 16
  }

  // tabela: mais recente primeiro
  if (points.length) {
    const cols = [
      ['#', marginX, 'left'],
      ['DATA', marginX + 28, 'left'],
      ['RESPONSÁVEL', marginX + 140, 'left'],
      ['NOTA', marginX + contentWidth - 130, 'right'],
      ['VARIAÇÃO', marginX + contentWidth - 50, 'right'],
      ['', marginX + contentWidth, 'right']
    ]
    const head = () => {
      doc.setFont(FONT, 'bold')
      doc.setFontSize(7)
      doc.setTextColor(...INK_LO)
      cols.forEach(([k, x, a]) => doc.text(k, x, y, { align: a, charSpace: 0.4 }))
      y += 7
      doc.setDrawColor(...LINE)
      doc.line(marginX, y, marginX + contentWidth, y)
      y += 14
    }
    y = fitBlock(doc, y, 40)
    head()
    points.slice().reverse().forEach(p => {
      const nextY = fitBlock(doc, y, 7)
      if (nextY !== y) {
        y = nextY
        head()
      }
      doc.setFont(FONT, 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...INK_MID)
      doc.text(`#${p.n}`, cols[0][1], y)
      doc.text(formatDate(p.date, true), cols[1][1], y)
      doc.text(doc.splitTextToSize(p.responsavel || '—', 170)[0], cols[2][1], y)
      doc.setFont(FONT, 'bold')
      doc.setTextColor(...INK)
      doc.text(`${p.overall}/100`, cols[3][1], y, { align: 'right' })
      doc.setFont(FONT, 'normal')
      const d = p.deltaPts
      doc.setTextColor(...(d === null ? INK_LO : d > 0 ? SAFE : d < 0 ? CRIT : INK_LO))
      doc.text(d === null ? '—' : `${signed(d)} pts`, cols[4][1], y, { align: 'right' })
      const tag = p.id === stats.current?.id ? 'ATUAL' : p.id === referenceId ? 'REF.' : ''
      if (tag) {
        doc.setTextColor(...(tag === 'REF.' ? REF : INK))
        doc.text(tag, cols[5][1], y, { align: 'right' })
      }
      y += 6
      doc.setDrawColor(...LINE_SOFT)
      doc.line(marginX, y, marginX + contentWidth, y)
      y += 13
    })
  }
}
