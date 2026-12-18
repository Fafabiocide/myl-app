// Le message de chargement disparaît dès que l'appli s'affiche (fichier à part : la CSP interdit le code dans la page).
window.addEventListener('flutter-first-frame', () => document.getElementById('chargement')?.remove());
