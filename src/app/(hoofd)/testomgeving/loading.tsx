// Terwijl een pagina laadt: dezelfde plekken als de echte pagina (navigatie,
// kop, tegels, lijst), zodat er straks niets verspringt.

export default function PaLaden() {
  return (
    <>
      <div className="pa-tabs pa-tabs--leeg" aria-hidden />
      <p className="sr-only" role="status">De pagina laadt.</p>
      <div className="ptd-skelet pa-skelet-kop" aria-hidden />
      <div className="ptd-tegels" aria-hidden>
        {[1, 2, 3, 4].map((i) => <div key={i} className="ptd-skelet ptd-skelet--tegel" />)}
      </div>
      <div className="ptd-laden" aria-hidden>
        {[1, 2, 3].map((i) => <div key={i} className="ptd-skelet ptd-skelet--rij" />)}
      </div>
    </>
  )
}
