/**
 * Google Docs -> GitHub Pages
 * Publica el texto de un documento de Google Docs como JSONP.
 *
 * Configuración:
 * 1. Cambia DOCUMENT_ID por el ID del documento.
 * 2. Implementa como aplicación web: ejecutar como tú; acceso: cualquiera.
 * 3. Usa la URL /exec de la implementación en lore.html.
 */

const DOCUMENT_ID = "15Bt2p2fMIre6UFmpybhWtu4qtowmQD0_lPdfXdUklwE";

function doGet(e) {
  const callback = (e && e.parameter && e.parameter.callback) || "loreCallback";

  // Solo permite nombres simples de función para evitar inyección de código.
  if (!/^[A-Za-z_$][0-9A-Za-z_$\.]*$/.test(callback)) {
    return ContentService
      .createTextOutput("/* callback inválido */")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  try {
    const doc = DocumentApp.openById(DOCUMENT_ID);
    const text = doc.getBody().getText();

    const payload = {
      ok: true,
      title: doc.getName(),
      text: text,
      updatedAt: new Date().toISOString()
    };

    return ContentService
      .createTextOutput(callback + "(" + JSON.stringify(payload) + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);

  } catch (err) {
    const payload = {
      ok: false,
      error: String(err)
    };

    return ContentService
      .createTextOutput(callback + "(" + JSON.stringify(payload) + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
}
