// MYL : lecture du texte des photos et des scans (OCR) avec Tesseract, sur l'appareil, sans réseau.
// Tous les fichiers sont dans MYL (dossier ocr/) ; rien n'est envoyé nulle part.
// Appelé depuis Dart (lib/donnees/texte_ocr_web.dart). Chargé seulement quand un document doit être lu.
(function () {
  let worker = null;
  let enCours = null;
  let arret = null;
  const base = () => new URL('ocr/', document.baseURI).href;

  function script(src) {
    return new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = ok;
      s.onerror = () => ko(new Error('ocr'));
      document.head.append(s);
    });
  }

  async function lecteur() {
    if (worker) return worker;
    if (!enCours) {
      enCours = (async () => {
        if (!window.Tesseract) await script(base() + 'tesseract.min.js');
        worker = await window.Tesseract.createWorker(['fra', 'eng'], 1 /* LSTM seulement */, {
          workerPath: base() + 'worker.min.js',
          corePath: base(),
          langPath: base(),
          gzip: true,
          cacheMethod: 'none',
          workerBlobURL: false,
        });
        return worker;
      })().finally(() => { enCours = null; });
    }
    return enCours;
  }

  // Libère la mémoire (une centaine de Mo) une minute après la dernière lecture.
  function arreterPlusTard() {
    clearTimeout(arret);
    arret = setTimeout(async () => {
      const w = worker;
      worker = null;
      if (w) await w.terminate();
    }, 60000);
  }

  // Une image → un canevas d'au plus 2 500 px de côté (au-delà, l'OCR est lent sans lire mieux).
  async function canevasImage(octets) {
    const bmp = await createImageBitmap(new Blob([octets]));
    const echelle = Math.min(1, 2500 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * echelle);
    c.height = Math.round(bmp.height * echelle);
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return c;
  }

  async function pdfjs() {
    const b = new URL('pdfjs/', document.baseURI).href;
    const lib = await import(b + 'pdf.min.mjs');
    lib.GlobalWorkerOptions.workerSrc = b + 'pdf.worker.min.mjs';
    return lib;
  }

  // Les pages d'un PDF scanné, dessinées à environ 1 800 px de large.
  async function canevasPdf(octets, maxPages) {
    const lib = await pdfjs();
    const doc = await lib.getDocument({ data: octets, isEvalSupported: false, disableFontFace: true }).promise;
    const pages = [];
    try {
      for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
        const page = await doc.getPage(i);
        const v1 = page.getViewport({ scale: 1 });
        const v = page.getViewport({ scale: Math.min(3, 1800 / v1.width) });
        const c = document.createElement('canvas');
        c.width = Math.round(v.width);
        c.height = Math.round(v.height);
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: g, viewport: v }).promise;
        page.cleanup();
        pages.push(c);
      }
    } finally {
      doc.destroy();
    }
    return pages;
  }

  // type : 'pdf' ou 'image'. Renvoie le texte lu (pages séparées par un saut de ligne).
  async function texte(octets, type, maxPages, maxCaracteres) {
    clearTimeout(arret);
    try {
      const w = await lecteur();
      const pages = type === 'pdf' ? await canevasPdf(octets, maxPages) : [await canevasImage(octets)];
      let sortie = '';
      for (const c of pages) {
        if (sortie.length >= maxCaracteres) break;
        const r = await w.recognize(c);
        sortie += (r.data.text || '') + '\n';
        c.width = c.height = 0;
      }
      return sortie.slice(0, maxCaracteres);
    } finally {
      arreterPlusTard();
    }
  }

  window.mylOcr = { texte };
})();
