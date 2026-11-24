export default function Loading() {
  return (
    <div className="registration-loading">
      <div className="registration-loading-content" role="status" aria-live="polite">
        <p>Cargando…</p>
        <div className="registration-loading-bar" aria-hidden="true"><span /></div>
      </div>
    </div>
  )
}
