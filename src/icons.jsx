// Простые линейные иконки направлений (рисуются цветом currentColor).
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }

const paths = {
  // ПМИ: график функции и точки данных
  pmi: (
    <>
      <path {...P} d="M4 20V4M4 20h16" />
      <path {...P} d="M6 16c3-1 4-8 7-8s3 5 7 2" />
      <circle cx="9" cy="13" r="1.2" fill="currentColor" />
      <circle cx="15" cy="10" r="1.2" fill="currentColor" />
      <circle cx="18" cy="11.5" r="1.2" fill="currentColor" />
    </>
  ),
  // БИ: столбчатая диаграмма и стрелка роста
  bi: (
    <>
      <path {...P} d="M4 20h16" />
      <path {...P} d="M6 20v-5M10 20v-8M14 20v-6M18 20v-11" />
      <path {...P} d="M5 10l5-4 4 3 5-5M16 4h3v3" />
    </>
  ),
  // ИАПТ: лупа над облаком текста
  iapt: (
    <>
      <path {...P} d="M4 6h9M4 10h6M4 14h5" />
      <circle {...P} cx="15" cy="13" r="4.5" />
      <path {...P} d="M18.3 16.3L21 19" />
    </>
  ),
  // Политология: здание с колоннами
  pol: (
    <>
      <path {...P} d="M3 9l9-5 9 5z" />
      <path {...P} d="M5 9v8M9.5 9v8M14.5 9v8M19 9v8" />
      <path {...P} d="M3 20h18M4 17h16" />
    </>
  ),
  // Менеджмент: флаг на вершине
  man: (
    <>
      <path {...P} d="M3 20l6-9 4 5 3-3 5 7z" />
      <path {...P} d="M12 11V3l5 2-5 2" />
    </>
  ),
}

export function DirIcon({ id }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="dir-icon">{paths[id]}</svg>
}
