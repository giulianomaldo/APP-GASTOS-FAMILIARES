export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null

  return (
    <div className="modal-overlay">
      <section className="modal-content confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        <button
          className="btn-icon modal-close"
          type="button"
          aria-label="Cerrar"
          onClick={onCancel}
          disabled={busy}
        >
          ✕
        </button>
        <h2 id="confirm-title" className="modal-title">{title}</h2>
        <p className="page-description">{message}</p>
        <div className="modal-actions">
          <button className="btn btn-secondary" type="button" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            className={`btn${danger ? ' btn-danger' : ''}`}
            type="button"
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Un momento…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  )
}
