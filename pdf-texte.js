// MYL : lecture du texte d'un PDF avec pdf.js (Mozilla), sur l'appareil, sans réseau.
// Appelé depuis Dart (lib/donnees/texte_pdf_web.dart). pdf.js n'est chargé qu'à la première lecture.
(function () {
  let pdfjs = null;
  async function charger() {
    if (pdfjs) return pdfjs;
    const base = new URL('pdfjs/', document.baseURI).href;
    pdfjs = await import(base + 'pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
    return pdfjs;
  }

  // Renvoie le texte (pages séparées par un saut de ligne), au plus maxCaracteres caractères.
  // Lève une erreur si le fichier n'est pas un PDF lisible (ou protégé par mot de passe).
  async function texte(octets, maxPages, maxCaracteres) {
    const lib = await charger();
    const doc = await lib.getDocument({ data: octets, isEvalSupported: false, disableFontFace: true }).promise;
    try {
      let sortie = '';
      const n = Math.min(doc.numPages, maxPages);
      for (let i = 1; i <= n && sortie.length < maxCaracteres; i++) {
        const page = await doc.getPage(i);
        const contenu = await page.getTextContent();
        for (const item of contenu.items) {
          if (typeof item.str === 'string') sortie += item.str;
          if (item.hasEOL) sortie += '\n';
          else if (item.str && !item.str.endsWith(' ')) sortie += ' ';
        }
        sortie += '\n';
        page.cleanup();
      }
      return sortie.slice(0, maxCaracteres);
    } finally {
      doc.destroy();
    }
  }

  window.mylPdf = { texte };
})();
