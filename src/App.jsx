import { useEffect, useMemo, useState } from 'react'
import { KB } from './data/kb.js'
import {
  allQuestions, applyRules, blockProgress, liveRanking, plural, result,
  visibleQuestions,
} from './engine.js'
import { DirIcon } from './icons.jsx'

const STORE = 'magistr-answers-v1'
const load = () => {
  try { return JSON.parse(localStorage.getItem(STORE)) ?? {} } catch { return {} }
}
const save = (a) => { try { localStorage.setItem(STORE, JSON.stringify(a)) } catch { /* ignore */ } }

const dirById = Object.fromEntries(KB.directions.map((d) => [d.id, d]))
const attrById = Object.fromEntries(KB.attributes.map((a) => [a.id, a]))
const pct = (x) => `${Math.round(x)} %`
const fmt = (x) => x.toFixed(2).replace('.', ',')

function useRoute() {
  const get = () => window.location.hash.replace(/^#\/?/, '') || 'home'
  const [route, setRoute] = useState(get)
  useEffect(() => {
    const on = () => { setRoute(get()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
const go = (r) => { window.location.hash = `/${r}` }

export default function App() {
  const route = useRoute()
  const [answers, setAnswers] = useState(load)
  useEffect(() => save(answers), [answers])
  const [block, test] = route.startsWith('test') ? [Number(route.split('/')[1] ?? 0), true] : [0, false]

  return (
    <>
      <TopNav route={route} />
      <main>
        {route === 'home' && <Home answers={answers} />}
        {test && <Test block={block} answers={answers} setAnswers={setAnswers} />}
        {route === 'result' && <Result answers={answers} setAnswers={setAnswers} />}
        {route === 'kb' && <Knowledge />}
        {route === 'db' && <WorkingDB answers={answers} />}
      </main>
      <Footer />
    </>
  )
}

function TopNav({ route }) {
  const [open, setOpen] = useState(false)
  const links = [['kb', 'База знаний'], ['db', 'Рабочая БД']]
  return (
    <header className="topnav">
      <div className="wrap topnav__in">
        <a className="brand" href="#/home"><span className="brand__mark" aria-hidden="true">М</span>{KB.title}</a>
        <button className="topnav__menu" aria-expanded={open} aria-controls="nav-links" onClick={() => setOpen(!open)}>
          <span /><span /><span /><span className="visually-hidden">Меню</span>
        </button>
        <nav id="nav-links" className={open ? 'topnav__links open' : 'topnav__links'} aria-label="Разделы">
          {links.map(([r, t]) => (
            <a key={r} href={`#/${r}`} className={route === r ? 'active' : ''} onClick={() => setOpen(false)}>{t}</a>
          ))}
        </nav>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer__in">
        <span>Домашнее задание по дисциплине «Основы интеллектуальных систем» · МГТУ им. Н. Э. Баумана</span>
        <span>Выполнил: Бочаров Валерий, СГН3-72Б · 2026</span>
      </div>
    </footer>
  )
}

/* ---------------- Главная ---------------- */
function Home({ answers }) {
  const started = Object.keys(answers).length > 0
  return (
    <div className="wrap">
      <section className="hero">
        <div className="hero__text">
          <p className="eyebrow">{KB.subtitle}</p>
          <h1>{KB.title}</h1>
          <p className="lead">{KB.description}</p>
          <ul className="chips" aria-label="Коротко о тесте">
            <li>{plural(allQuestions(KB).length, ['вопрос', 'вопроса', 'вопросов'])}</li>
            <li>≈ {plural(KB.estimatedMinutes, ['минута', 'минуты', 'минут'])}</li>
            <li>{plural(KB.objects.length, ['программа', 'программы', 'программ'])}</li>
            <li>{plural(KB.directions.length, ['направление', 'направления', 'направлений'])}</li>
          </ul>
          <div className="actions">
            <a className="btn btn--primary" href="#/test/0">{started ? 'Продолжить тест' : 'Начать тест'}</a>
            {started && <a className="btn" href="#/result">Мой результат</a>}
          </div>
        </div>
        <div className="hero__art" aria-hidden="true">
          {KB.directions.map((d, i) => (
            <div key={d.id} className={`tile tile--${i}`} style={{ '--c': d.color }}>
              <DirIcon id={d.id} />
              <span>{d.short}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Направления</h2>
        <div className="dir-grid">
          {KB.directions.map((d) => (
            <article key={d.id} className="dir-card" style={{ '--c': d.color }}>
              <div className="dir-card__cover"><DirIcon id={d.id} /></div>
              <h3>{d.title}</h3>
              <p>{d.tagline}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section how">
        <h2>Как это работает</h2>
        <ol className="steps">
          <li><b>Ответы - это факты.</b> Каждый ответ попадает в рабочую базу данных и добавляет баллы атрибутам: математике, программированию, интересу к политике и другим.</li>
          <li><b>Правила экономят вопросы.</b> Если ответ на вопрос следует из предыдущих, система выводит его сама и не спрашивает.</li>
          <li><b>Рейтинг пересчитывается сразу.</b> Профиль ответов сравнивается с характеристиками {KB.objects.length} программ по косинусной близости.</li>
          <li><b>Продукционные правила проверяют вывод.</b> Семь правил «ЕСЛИ - ТО» из отчёта дают независимую рекомендацию с учётом весов ответов.</li>
        </ol>
      </section>
    </div>
  )
}

/* ---------------- Тест ---------------- */
function Test({ block, answers, setAnswers }) {
  const b = KB.blocks[block] ?? KB.blocks[0]
  const { inferred } = applyRules(KB, answers)
  const visible = new Set(visibleQuestions(KB, answers).map((q) => q.id))
  const progress = blockProgress(KB, answers)
  const answeredAll = visibleQuestions(KB, answers).every((q) => (answers[q.id] ?? []).length)

  const pick = (q, opt) => {
    setAnswers((prev) => {
      const cur = prev[q.id] ?? []
      let next
      if (q.type === 'single') next = [opt]
      else next = cur.includes(opt) ? cur.filter((x) => x !== opt) : [...cur, opt]
      const out = { ...prev, [q.id]: next }
      if (!next.length) delete out[q.id]
      return out
    })
  }
  const last = block >= KB.blocks.length - 1

  return (
    <div className="wrap test">
      <div className="test__main">
        <div className="progress" aria-label="Пройдено вопросов">
          {KB.blocks.map((bl, i) => (
            <a key={bl.id} href={`#/test/${i}`} className={i === block ? 'progress__step current' : 'progress__step'}>
              <span className="progress__label">{i + 1}. {bl.title}</span>
              <span className="progress__track"><span className="progress__fill" style={{ width: `${progress[i] * 100}%` }} /></span>
            </a>
          ))}
        </div>
        <h1 className="block-title">{b.title}</h1>
        <p className="muted">{b.description}</p>

        {b.questions.map((q, qi) => {
          const rule = inferred.get(q.id)
          const sel = (applyRules(KB, answers).answers[q.id]) ?? []
          return (
            <fieldset key={q.id} className={rule ? 'question question--inferred' : 'question'} disabled={!!rule}>
              <legend>
                <span className="question__num">{qi + 1}</span>
                {q.text}
                {q.type === 'multiple' && <span className="question__hint">можно выбрать несколько</span>}
              </legend>
              {rule && (
                <p className="inferred-note">Ответ выведен по правилу {rule.title}: {rule.note}</p>
              )}
              <div className="options" role={q.type === 'single' ? 'radiogroup' : 'group'}>
                {q.options.map((o) => {
                  const on = sel.includes(o.id)
                  return (
                    <label key={o.id} className={on ? 'option on' : 'option'}>
                      <input type={q.type === 'single' ? 'radio' : 'checkbox'} name={q.id}
                        checked={on} onChange={() => pick(q, o.id)} />
                      <span className="option__box" aria-hidden="true" />
                      <span className="option__text">{o.text}</span>
                    </label>
                  )
                })}
              </div>
              {!visible.has(q.id) && !rule && null}
            </fieldset>
          )
        })}

        <div className="test__nav">
          {block > 0 ? <a className="btn" href={`#/test/${block - 1}`}>Назад</a> : <span />}
          {!last && <a className="btn btn--primary" href={`#/test/${block + 1}`}>Дальше: {KB.blocks[block + 1].title}</a>}
          {last && (
            <a className={answeredAll ? 'btn btn--primary' : 'btn btn--primary btn--soft'} href="#/result">
              {answeredAll ? 'Показать результат' : 'Показать результат по текущим ответам'}
            </a>
          )}
        </div>
      </div>
      <aside className="test__side"><LivePanel answers={answers} /></aside>
    </div>
  )
}

function LivePanel({ answers }) {
  const [all, setAll] = useState(false)
  const ranking = useMemo(() => liveRanking(KB, answers), [answers])
  const has = Object.keys(answers).length > 0
  return (
    <section className="live" aria-labelledby="live-title">
      <h2 id="live-title">Сейчас тебе подходят</h2>
      {!has && <p className="muted">Выбери ответ, и здесь появится рейтинг программ.</p>}
      {has && (
        <>
          <p className="visually-hidden" aria-live="polite">Первое место: {ranking[0].object.title}</p>
          <RankList items={all ? ranking : ranking.slice(0, 5)} compact />
          <button className="text-btn" onClick={() => setAll(!all)}>
            {all ? 'Показать только 5 лучших' : `Показать все ${ranking.length}`}
          </button>
        </>
      )}
    </section>
  )
}

function RankList({ items, compact }) {
  return (
    <ol className={compact ? 'rank rank--compact' : 'rank'}>
      {items.map((it) => {
        const d = dirById[it.object.direction]
        return (
          <li key={it.object.id} className="rank__item" style={{ '--c': d.color }}>
            <span className="rank__pos">{it.rank}</span>
            <span className="rank__body">
              <span className="rank__title">{it.object.title}</span>
              <span className="rank__dir">{d.short}</span>
              <span className="meter" aria-hidden="true"><span className="meter__fill" style={{ width: `${it.score * 100}%` }} /></span>
            </span>
            <span className="rank__score">{Math.round(it.score * 100)}</span>
          </li>
        )
      })}
    </ol>
  )
}

/* ---------------- Результат ---------------- */
function Result({ answers, setAnswers }) {
  const r = useMemo(() => result(KB, answers), [answers])
  if (!Object.keys(answers).length) {
    return (
      <div className="wrap narrow empty">
        <h1>Результата пока нет</h1>
        <p className="muted">Ответь хотя бы на несколько вопросов теста.</p>
        <a className="btn btn--primary" href="#/test/0">Начать тест</a>
      </div>
    )
  }
  const d = r.winner.direction
  const recs = Object.entries(r.chain.wm).filter(([k]) => KB.directions.some((x) => x.code === k))
    .map(([k, v]) => ({ dir: KB.directions.find((x) => x.code === k), degree: v }))
    .sort((a, b) => b.degree - a.degree ||
      r.ranking.findIndex((x) => x.direction.id === a.dir.id) - r.ranking.findIndex((x) => x.direction.id === b.dir.id))
  const topDegree = recs[0]?.degree ?? 0
  const agree = recs.some((x) => x.dir.id === d.id && x.degree === topDegree)
  const answered = allQuestions(KB).filter((q) => (r.answers[q.id] ?? []).length).length

  return (
    <div className="wrap result">
      <section className="result-hero" style={{ '--c': d.color }}>
        <div className="result-hero__icon"><DirIcon id={d.id} /></div>
        <div>
          <p className="eyebrow">Твоё направление</p>
          <h1>{d.title}</h1>
          <p className="lead">{d.tagline}</p>
          <p className="muted">Ответов учтено: {answered} из {allQuestions(KB).length}{r.inferred.size ? `, из них выведено по правилам: ${r.inferred.size}` : ''}.</p>
        </div>
      </section>

      {r.isClose && (
        <p className="notice">Второе место близко: «{r.runnerUp.direction.title}» отстаёт меньше чем на 8 процентных пунктов. Стоит присмотреться к обоим направлениям.</p>
      )}
      {r.isWeak && (
        <p className="notice">Ни одно направление не набрало много баллов. Возможно, ответов пока мало или интересы очень разносторонние.</p>
      )}

      <div className="result-grid">
        <section className="card">
          <h2>Соответствие направлениям</h2>
          <ul className="bars">
            {r.ranking.map((x) => (
              <li key={x.direction.id} style={{ '--c': x.direction.color }}>
                <span className="bars__label">{x.direction.title}</span>
                <span className="bars__track"><span className="bars__fill" style={{ width: `${x.percent}%` }} /></span>
                <span className="bars__value">{pct(x.percent)}</span>
              </li>
            ))}
          </ul>
          <p className="muted small">Процент - доля баллов направления от максимально возможной суммы по всем вопросам.</p>
        </section>

        <section className="card">
          <h2>Почему именно это направление</h2>
          {r.reasons.length ? (
            <ul className="reasons">{r.reasons.map((x) => <li key={x.questionId + x.text}>{x.text}</li>)}</ul>
          ) : <p className="muted">Ответы почти не связаны с этим направлением напрямую: оно лидирует по сумме небольших баллов.</p>}
        </section>
      </div>

      <section className="card">
        <h2>Подходящие программы</h2>
        <ol className="programs">
          {r.objects.slice(0, 5).map((o) => {
            const od = dirById[o.object.direction]
            return (
              <li key={o.object.id} style={{ '--c': od.color }}>
                <div className="programs__head">
                  <span className="programs__rank">{o.rank}</span>
                  <div>
                    <h3>{o.object.title}</h3>
                    <p className="muted small">{od.title} · {o.object.description}</p>
                  </div>
                  <span className="programs__score">{Math.round(o.score * 100)}<small>/100</small></span>
                </div>
                <div className="contrib">
                  {o.contributions.filter((c) => c.value > 0.005).slice(0, 4).map((c) => (
                    <span key={c.attribute} className="contrib__chip">+ {attrById[c.attribute].short}</span>
                  ))}
                  {o.contributions.filter((c) => c.value < -0.005).slice(-2).map((c) => (
                    <span key={c.attribute} className="contrib__chip contrib__chip--minus">− {attrById[c.attribute].short}</span>
                  ))}
                </div>
              </li>
            )
          })}
        </ol>
        <p className="muted small">Оценка - косинусная близость твоего профиля и характеристик программы в шкале от 0 до 100. Зелёные метки усиливают совпадение, красные ослабляют.</p>
      </section>

      <section className="card">
        <h2>Полный рейтинг всех {r.objects.length} программ</h2>
        <RankList items={r.objects} />
      </section>

      <section className="card">
        <h2>Проверка продукционными правилами</h2>
        {recs.length ? (
          <>
            <p>Семь правил из отчёта по фактам A-F, вычисленным из твоих ответов, рекомендуют:</p>
            <ul className="recs">{recs.map((x) => (
              <li key={x.dir.id} style={{ '--c': x.dir.color }}><b>{x.dir.title}</b><span>степень {fmt(x.degree)}</span></li>
            ))}</ul>
            <p className="muted small">{agree ? 'Главное направление получает по правилам наибольшую степень, вывод совпадает с рейтингом баллов.' : 'Правила дают другой порядок, чем рейтинг баллов: смотри ход вывода в рабочей БД.'}</p>
          </>
        ) : <p className="muted">Ни одно правило «ЕСЛИ - ТО» не набрало степень 0,5. Рекомендация основана только на рейтинге баллов.</p>}
        <a className="text-btn" href="#/db">Открыть рабочую БД и ход вывода</a>
      </section>

      <div className="result-grid">
        <section className="card">
          <h2>Чем заниматься после</h2>
          <ul className="ticks">{d.careers.map((x) => <li key={x}>{x}</li>)}</ul>
          <h3 className="sub">Что важно уметь</h3>
          <ul className="tags">{d.qualities.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
        <section className="card">
          <h2>С чего начать</h2>
          <ol className="numbered">{d.firstSteps.map((x) => <li key={x}>{x}</li>)}</ol>
          <p className="muted small">{d.description}</p>
        </section>
      </div>

      <div className="actions center">
        <button className="btn" onClick={() => { setAnswers({}); go('test/0') }}>Пройти заново</button>
        <a className="btn btn--primary" href="#/kb">Как устроена база знаний</a>
      </div>
    </div>
  )
}

/* ---------------- База знаний ---------------- */
const TABS = [['objects', 'Объекты'], ['attributes', 'Атрибуты'], ['parameters', 'Параметры'], ['rules', 'Правила']]

function Knowledge() {
  const [tab, setTab] = useState('objects')
  return (
    <div className="wrap">
      <h1 className="page-title">База знаний</h1>
      <p className="lead">Знания системы разделены на объекты (магистерские программы), атрибуты (их характеристики), параметры (вопросы теста с весами ответов) и правила.</p>
      <div className="tabs" role="tablist" aria-label="Разделы базы знаний">
        {TABS.map(([id, t]) => (
          <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`}
            className={tab === id ? 'tab active' : 'tab'} onClick={() => setTab(id)}>{t}</button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="tabpanel">
        {tab === 'objects' && <ObjectsTab />}
        {tab === 'attributes' && <AttributesTab />}
        {tab === 'parameters' && <ParametersTab />}
        {tab === 'rules' && <RulesTab />}
      </div>
    </div>
  )
}

function Dots({ n }) {
  return <span className="dots" aria-label={`${n} из 3`}>{[1, 2, 3].map((i) => <i key={i} className={i <= n ? 'on' : ''} />)}</span>
}

function ObjectsTab() {
  return (
    <>
      <p className="muted">{KB.objects.length} программ. Уровень атрибута от 0 до 3 показан точками.</p>
      <div className="table-scroll">
        <table className="kb-table">
          <thead>
            <tr><th>Программа</th>{KB.attributes.map((a) => <th key={a.id} title={a.title}>{a.short}</th>)}</tr>
          </thead>
          <tbody>
            {KB.objects.map((o) => (
              <tr key={o.id}>
                <th scope="row"><span className="swatch" style={{ background: dirById[o.direction].color }} />{o.title}</th>
                {KB.attributes.map((a) => <td key={a.id}><Dots n={o.attributes[a.id]} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

function AttributesTab() {
  return (
    <div className="attr-grid">
      {['sphere', 'style'].map((g) => (
        <section key={g} className="card">
          <h2>{g === 'sphere' ? 'Сферы (направления), вес 2' : 'Стиль работы, вес 1'}</h2>
          <dl className="attr-list">
            {KB.attributes.filter((a) => a.group === g).map((a) => (
              <div key={a.id}><dt>{a.title} <code>{a.id}</code></dt><dd>{a.description}</dd></div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

function ParametersTab() {
  return (
    <>
      {KB.blocks.map((b) => (
        <section key={b.id} className="section">
          <h2>{b.title}</h2>
          {b.questions.map((q) => (
            <article key={q.id} className="card param">
              <h3>{q.parameter} <span className="badge">{q.type === 'single' ? 'один ответ' : 'несколько ответов'}</span></h3>
              <p>{q.text}</p>
              <p className="muted small">{q.note}</p>
              <table className="kb-table kb-table--plain">
                <thead><tr><th>Вариант</th><th>Веса атрибутов</th></tr></thead>
                <tbody>
                  {q.options.map((o) => (
                    <tr key={o.id}>
                      <td>{o.id}) {o.text}</td>
                      <td>{Object.entries(o.weights).filter(([, v]) => v).map(([k, v]) => (
                        <span key={k} className={v > 0 ? 'w w--plus' : 'w w--minus'}>{attrById[k].short} {v > 0 ? `+${v}` : `−${-v}`}</span>
                      ))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
          ))}
        </section>
      ))}
    </>
  )
}

function RulesTab() {
  const q = Object.fromEntries(allQuestions(KB).map((x) => [x.id, x]))
  const opt = (qid, oid) => q[qid].options.find((o) => o.id === oid).text
  const factTitle = (id) => [...KB.facts, ...KB.derived].find((f) => f.id === id)?.title
    ?? KB.directions.find((d) => d.code === id)?.title
  return (
    <>
      <section className="section">
        <h2>Правила вывода ответов</h2>
        <p className="muted">Если выбран вариант из условия, ответ на другой вопрос считается известным, и система его не задаёт.</p>
        {KB.rules.map((r) => (
          <article key={r.id} className="card rule">
            <span className="rule__id">{r.title}</span>
            <p><b>ЕСЛИ</b> «{q[r.if.question].parameter}» = «{opt(r.if.question, r.if.option)}»<br />
              <b>ТО</b> «{q[r.then.question].parameter}» = «{opt(r.then.question, r.then.option)}»</p>
            <p className="muted small">{r.note}</p>
          </article>
        ))}
      </section>
      <section className="section">
        <h2>Продукционные правила из отчёта</h2>
        <p className="muted">Факты A-F вычисляются из профиля ответов как степень истинности от 0 до 1. Вывод прямой: И = минимум, НЕ = 1 − x, правило срабатывает при степени не ниже 0,5.</p>
        <div className="table-scroll">
          <table className="kb-table kb-table--plain">
            <thead><tr><th>№</th><th>Правило</th><th>Формула</th></tr></thead>
            <tbody>
              {KB.productions.map((r) => (
                <tr key={r.id}><td>{r.title}</td><td>{r.text}</td>
                  <td className="mono">{r.if.map(([v, p]) => (p ? v : `¬${v}`)).join(' ∧ ')} → {r.then}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <dl className="legend">
          {[...KB.facts.map((f) => f.id), ...KB.derived.map((f) => f.id), ...KB.directions.map((d) => d.code)].map((id) => (
            <div key={id}><dt>{id}</dt><dd>{factTitle(id)}</dd></div>
          ))}
        </dl>
      </section>
    </>
  )
}

/* ---------------- Рабочая БД ---------------- */
function WorkingDB({ answers }) {
  const r = useMemo(() => result(KB, answers), [answers])
  const has = Object.keys(answers).length > 0
  if (!has) {
    return (
      <div className="wrap narrow empty">
        <h1>Рабочая база данных пуста</h1>
        <p className="muted">Рабочая БД хранит факты о текущем пользователе. Ответь на вопросы теста, и здесь появятся факты и ход вывода.</p>
        <a className="btn btn--primary" href="#/test/0">Начать тест</a>
      </div>
    )
  }
  const qs = allQuestions(KB)
  const label = (id) => [...KB.facts, ...KB.derived].find((f) => f.id === id)?.title
    ?? KB.directions.find((d) => d.code === id)?.title ?? id
  return (
    <div className="wrap">
      <h1 className="page-title">Рабочая база данных</h1>
      <p className="lead">Факты о текущем пользователе: ответы, выведенные ответы, профиль и результат продукционного вывода.</p>

      <section className="card">
        <h2>Факты-ответы</h2>
        <div className="table-scroll">
          <table className="kb-table kb-table--plain">
            <thead><tr><th>Параметр</th><th>Значение</th><th>Источник</th></tr></thead>
            <tbody>
              {qs.filter((q) => (r.answers[q.id] ?? []).length).map((q) => (
                <tr key={q.id}>
                  <td>{q.parameter}</td>
                  <td>{q.options.filter((o) => r.answers[q.id].includes(o.id)).map((o) => o.text).join('; ')}</td>
                  <td>{r.inferred.has(q.id) ? <span className="badge badge--rule">правило {r.inferred.get(q.id).title}</span> : 'ответ'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>Профиль: предпочтения по атрибутам</h2>
        <p className="muted small">Баллы атрибута, делённые на максимально возможную сумму по отвеченным вопросам: 0 - нейтрально, +1 - максимум «за», −1 - максимум «против».</p>
        <ul className="diverging">
          {KB.attributes.map((a) => {
            const v = r.profile.preference[a.id]
            return (
              <li key={a.id}>
                <span className="diverging__label">{a.title}</span>
                <span className="diverging__track"><span className={v < 0 ? 'diverging__fill minus' : 'diverging__fill'}
                  style={{ width: `${Math.abs(v) * 50}%`, [v < 0 ? 'right' : 'left']: '50%' }} /></span>
                <span className="diverging__value">{v > 0 ? '+' : ''}{fmt(v)}</span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card">
        <h2>Продукционный вывод</h2>
        <p className="muted small">Факты A-F = (предпочтение + 1) / 2. Стратегия - прямой вывод, конфликт разрешается выбором правила с меньшим номером, сработавшее правило повторно не применяется.</p>
        <div className="facts">
          {KB.facts.map((f) => (
            <div key={f.id} className="fact"><b>{f.id}</b><span>{f.title}</span><em>{fmt(r.facts[f.id])}</em></div>
          ))}
        </div>
        <div className="table-scroll">
          <table className="kb-table kb-table--plain">
            <thead><tr><th>Цикл</th><th>Конфликтный набор</th><th>Сработало</th><th>Степень</th><th>Добавлено в рабочую БД</th></tr></thead>
            <tbody>
              {r.chain.log.map((l) => (
                <tr key={l.cycle}>
                  <td>{l.cycle}</td>
                  <td>{l.cycle === 0 ? 'исходные факты A-F' : l.conflict.join(', ') || 'пусто, вывод окончен'}</td>
                  <td>{l.rule ? l.rule.title : '-'}</td>
                  <td>{l.rule ? fmt(l.degree) : '-'}</td>
                  <td>{l.rule ? `${l.rule.then} - ${label(l.rule.then)}` : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
