// MYL - déverrouillage par empreinte, visage (Face ID) ou Windows Hello.
//
// Utilise WebAuthn (les « passkeys ») avec l'extension PRF : l'appareil vérifie que c'est
// bien toi, puis renvoie un secret qui ne sort jamais de sa puce de sécurité sans cette
// vérification. MYL dérive de ce secret une clé qui ouvre ta clé de chiffrement.
// Rien n'est envoyé sur internet : tout se passe entre le navigateur et l'appareil.
(function () {
  'use strict';

  function versB64(octets) {
    var s = '';
    var t = new Uint8Array(octets);
    for (var i = 0; i < t.length; i++) s += String.fromCharCode(t[i]);
    return btoa(s);
  }

  function depuisB64(texte) {
    var s = atob(texte);
    var t = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) t[i] = s.charCodeAt(i);
    return t;
  }

  function hasard(n) {
    return crypto.getRandomValues(new Uint8Array(n));
  }

  // Les erreurs renvoyées à MYL : « annule » (fenêtre fermée), « prf » (appareil trop ancien),
  // « autre ».
  function erreur(e) {
    if (e && e.message === 'prf') return new Error('prf');
    if (e && (e.name === 'NotAllowedError' || e.name === 'AbortError')) return new Error('annule');
    return new Error('autre');
  }

  async function obtenirSecret(idCle, sel) {
    var reponse = await navigator.credentials.get({
      publicKey: {
        challenge: hasard(32),
        rpId: location.hostname,
        allowCredentials: [{ type: 'public-key', id: idCle }],
        userVerification: 'required',
        timeout: 60000,
        extensions: { prf: { eval: { first: sel } } },
      },
    });
    var r = reponse.getClientExtensionResults();
    if (!r.prf || !r.prf.results || !r.prf.results.first) throw new Error('prf');
    return r.prf.results.first;
  }

  window.mylBio = {
    // « ok », « contexte » (adresse non sécurisée : il faut https ou localhost) ou « appareil ».
    dispo: async function () {
      if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials) return 'contexte';
      try {
        var ok = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        return ok ? 'ok' : 'appareil';
      } catch (e) {
        return 'appareil';
      }
    },

    // Crée la clé sur l'appareil et renvoie {"id": ..., "prf": ...} en JSON.
    creer: async function (selB64) {
      try {
        var sel = depuisB64(selB64);
        var cle = await navigator.credentials.create({
          publicKey: {
            rp: { name: 'MYL', id: location.hostname },
            user: { id: hasard(16), name: 'MYL', displayName: 'MYL' },
            challenge: hasard(32),
            pubKeyCredParams: [
              { type: 'public-key', alg: -7 },
              { type: 'public-key', alg: -257 },
            ],
            authenticatorSelection: {
              authenticatorAttachment: 'platform',
              userVerification: 'required',
              residentKey: 'preferred',
            },
            timeout: 60000,
            extensions: { prf: { eval: { first: sel } } },
          },
        });
        var ext = cle.getClientExtensionResults();
        if (!ext.prf || ext.prf.enabled === false) throw new Error('prf');
        var secret = ext.prf.results && ext.prf.results.first;
        // Certains appareils ne donnent le secret qu'à la première utilisation : on la fait tout de suite.
        if (!secret) secret = await obtenirSecret(cle.rawId, sel);
        return JSON.stringify({ id: versB64(cle.rawId), prf: versB64(secret) });
      } catch (e) {
        throw erreur(e);
      }
    },

    // Demande l'empreinte / le visage et renvoie le secret (base64).
    ouvrir: async function (idB64, selB64) {
      try {
        return versB64(await obtenirSecret(depuisB64(idB64), depuisB64(selB64)));
      } catch (e) {
        throw erreur(e);
      }
    },
  };
})();
