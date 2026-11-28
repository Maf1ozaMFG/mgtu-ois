// Машина вывода экспертной системы.
// 1) Правила вывода ответов: выбранный вариант делает ответ на другой
//    вопрос очевидным.
// 2) Профиль: баллы атрибутов по ответам, нормированные в [-1; 1]:
//    0 - нейтрально, ±1 - максимально возможная сумма баллов.
// 3) Рейтинг программ: взвешенная косинусная близость профиля и
//    характеристик программы (атрибуты-сферы весят вдвое больше).
// 4) Продукционные правила из отчёта: прямой вывод по фактам A-F
//    со степенями истинности (И = минимум, НЕ = 1 - x, порог 0,5).

export const attrIds = (kb) => kb.attributes.map((a) => a.id)
export const allQuestions = (kb) => kb.blocks.flatMap((b) => b.questions)
const zeros = (kb) => Object.fromEntries(attrIds(kb).map((a) => [a, 0]))
const w = (option, attr) => option.weights?.[attr] ?? 0

export function applyRules(kb, raw) {
  const answers = { ...raw }
  const inferred = new Map()
  let changed = true
  while (changed) {
    changed = false
    for (const r of kb.rules) {
      if (inferred.has(r.then.question)) continue
      if ((answers[r.if.question] ?? []).includes(r.if.option)) {
        answers[r.then.question] = [r.then.option]
        inferred.set(r.then.question, r)
        changed = true
      }
    }
  }
  return { answers, inferred }
}

export function visibleQuestions(kb, raw) {
  const { inferred } = applyRules(kb, raw)
  return allQuestions(kb).filter((q) => !inferred.has(q.id))
}

const selected = (q, answers) =>
  q.options.filter((o) => (answers[q.id] ?? []).includes(o.id))

function range(q, attr) {
  const vals = q.options.map((o) => w(o, attr))
  if (q.type === 'single') return [Math.min(...vals), Math.max(...vals)]
  return [vals.filter((v) => v < 0).reduce((s, v) => s + v, 0),
          vals.filter((v) => v > 0).reduce((s, v) => s + v, 0)]
}

export function profile(kb, answers, questions = allQuestions(kb)) {
  const points = zeros(kb), low = zeros(kb), high = zeros(kb), pref = zeros(kb)
  for (const q of questions) {
    const sel = selected(q, answers)
    if (!sel.length) continue
    for (const a of attrIds(kb)) {
      const [lo, hi] = range(q, a)
      low[a] += lo
      high[a] += hi
      for (const o of sel) points[a] += w(o, a)
    }
  }
  // 0 - нейтрально; положительные баллы делятся на максимально возможную
  // сумму, отрицательные - на минимально возможную
  for (const a of attrIds(kb)) {
    if (points[a] > 0) pref[a] = high[a] > 0 ? points[a] / high[a] : 0
    else if (points[a] < 0) pref[a] = low[a] < 0 ? -points[a] / low[a] : 0
    else pref[a] = 0
  }
  return { points, low, high, preference: pref }
}

const attrWeight = (kb, id) =>
  kb.attributes.find((a) => a.id === id)?.group === 'sphere' ? 2 : 1

export function rankObjects(kb, pref) {
  const ids = attrIds(kb)
  const wt = Object.fromEntries(ids.map((a) => [a, attrWeight(kb, a)]))
  const pNorm = Math.sqrt(ids.reduce((s, a) => s + wt[a] * pref[a] ** 2, 0))
  const list = kb.objects.map((obj) => {
    const oNorm = Math.sqrt(ids.reduce((s, a) => s + wt[a] * obj.attributes[a] ** 2, 0))
    const den = pNorm * oNorm
    const contributions = ids
      .filter((a) => obj.attributes[a] > 0)
      .map((a) => ({ attribute: a, level: obj.attributes[a], preference: pref[a],
                     value: den > 0 ? (wt[a] * pref[a] * obj.attributes[a]) / den : 0 }))
      .sort((x, y) => y.value - x.value)
    const cosine = contributions.reduce((s, c) => s + c.value, 0)
    return { object: obj, cosine, score: Math.max(0, cosine), contributions }
  })
  list.sort((x, y) => y.score - x.score)
  list.forEach((x, i) => { x.rank = i + 1 })
  return list
}

function maxPoints(kb) {
  const m = zeros(kb)
  for (const q of allQuestions(kb))
    for (const a of attrIds(kb)) m[a] += Math.max(0, range(q, a)[1])
  return m
}

export function liveRanking(kb, raw) {
  const { answers } = applyRules(kb, raw)
  return rankObjects(kb, profile(kb, answers).preference)
}

function reasons(kb, answers, dir, limit = 5) {
  const out = []
  for (const q of allQuestions(kb))
    for (const o of selected(q, answers)) {
      const text = o.reasons?.[dir]
      if (text && w(o, dir) > 0) out.push({ questionId: q.id, points: w(o, dir), text })
    }
  return out.sort((a, b) => b.points - a.points).slice(0, limit)
}

// --- продукционные правила (как в отчёте) ---
export function factDegrees(kb, pref) {
  const deg = {}
  for (const f of kb.facts) {
    const p = Math.max(...f.from.map((a) => pref[a]))
    deg[f.id] = Math.round(((p + 1) / 2) * 100) / 100
  }
  return deg
}

export function productionChain(kb, facts, threshold = 0.5) {
  const wm = { ...facts }
  const fired = new Set()
  const log = [{ cycle: 0, conflict: [], rule: null, wm: { ...wm } }]
  for (let cycle = 1; cycle < 20; cycle++) {
    const conflict = []
    for (const r of kb.productions) {
      if (fired.has(r.id)) continue
      let degree = 1, known = true
      for (const [v, pos] of r.if) {
        if (!(v in wm)) { known = false; break }
        degree = Math.min(degree, pos ? wm[v] : 1 - wm[v])
      }
      if (known && degree >= threshold) conflict.push({ rule: r, degree })
    }
    if (!conflict.length) { log.push({ cycle, conflict: [], rule: null, wm: { ...wm } }); break }
    const { rule, degree } = conflict[0]
    wm[rule.then] = Math.max(wm[rule.then] ?? 0, Math.round(degree * 100) / 100)
    fired.add(rule.id)
    log.push({ cycle, conflict: conflict.map((c) => c.rule.title), rule, degree, wm: { ...wm } })
  }
  return { wm, log }
}

export function result(kb, raw) {
  const { answers, inferred } = applyRules(kb, raw)
  const prof = profile(kb, answers)
  const max = maxPoints(kb)
  const ranking = kb.directions
    .map((d) => ({ direction: d, points: prof.points[d.id], max: max[d.id],
                   percent: max[d.id] > 0 ? Math.max(0, prof.points[d.id]) / max[d.id] * 100 : 0 }))
    .sort((a, b) => b.percent - a.percent)
  const [winner, runnerUp] = ranking
  const facts = factDegrees(kb, prof.preference)
  const chain = productionChain(kb, facts)
  return {
    answers, inferred, profile: prof, ranking, winner, runnerUp,
    isClose: winner.percent - runnerUp.percent < 8,
    isWeak: winner.percent < 35,
    reasons: reasons(kb, answers, winner.direction.id),
    objects: rankObjects(kb, prof.preference),
    facts, chain,
  }
}

export function blockProgress(kb, raw) {
  const { answers } = applyRules(kb, raw)
  return kb.blocks.map((b) => {
    const done = b.questions.filter((q) => (answers[q.id] ?? []).length).length
    return done / b.questions.length
  })
}

export function plural(n, forms) {
  const a = Math.abs(n) % 100, b = a % 10
  const f = a > 10 && a < 20 ? forms[2] : b > 1 && b < 5 ? forms[1] : b === 1 ? forms[0] : forms[2]
  return `${n} ${f}`
}
