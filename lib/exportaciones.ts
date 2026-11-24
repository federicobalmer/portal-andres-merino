export function escaparHTML(valor: unknown) {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}
export function celdaCSV(valor: unknown) {
  let texto = String(valor ?? '')
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(texto)) texto = "'" + texto
  return `"${texto.replace(/"/g, '""')}"`
}
