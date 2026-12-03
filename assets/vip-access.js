/* vip-access.js — Accès VIP du portail Fame Software.
 *
 * Parcours : 4 questions de vérification -> création du compte (courriel,
 * double PIN, mot de passe) -> code d'activation VIP à entrer dans chaque
 * application. Après une inscription, le box reste actif pour le suivant ;
 * seule la série de questions change.
 *
 * CONFIGURATION — bloc VIP_SERIES (à remplir par Steve) :
 *   VIP_SERIES = [ { id: "serie-1", questions: [
 *     { q: "…?", a_sha256: "empreinte sha-256 hex de la réponse" }, x4 ] } ]
 * Les réponses ne sont JAMAIS en clair ici : seules leurs empreintes
 * SHA-256 sont stockées (vérification côté navigateur, crypto.subtle).
 *
 * ÉTAT ACTUEL : aucune série configurée — le box affiche honnêtement que
 * les inscriptions VIP ouvriront bientôt. Aucune fausse inscription n'est
 * possible : sans série, aucun formulaire n'est affiché.
 *
 * LIMITE HONNÊTE : aujourd'hui le code d'activation est dérivé localement
 * (SHA-256 courriel + PIN) et le courriel est gardé dans le navigateur.
 * Le code ne débloquera réellement les 6 applications que quand la
 * validation côté serveur sera branchée (table D1 + endpoint + contrôle
 * dans chaque appli) — jusque-là, le panneau de succès le dit clairement.
 */
(function () {
  "use strict";

  /* À remplir par Steve pour ouvrir les inscriptions (voir l'en-tête). */
  var VIP_SERIES = [];

  var LS_COUNT = "fame-vip-series-count";
  var LS_ACCOUNT = "fame-vip-account";

  function lang() {
    return (document.documentElement.lang || "fr").indexOf("en") === 0 ? "en" : "fr";
  }
  function t(fr, en) { return lang() === "en" ? en : fr; }

  function $(id) { return document.getElementById(id); }

  function showMsg(kind, text) {
    var m = $("vip-msg");
    if (!m) return;
    m.style.display = "block";
    m.className = "vip-msg " + (kind === "ok" ? "vip-msg-ok" : "vip-msg-err");
    m.textContent = text;
  }
  function hideMsg() {
    var m = $("vip-msg");
    if (m) { m.style.display = "none"; m.textContent = ""; }
  }

  function sha256Hex(str) {
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error("crypto.subtle indisponible"));
    var data = new TextEncoder().encode(str.trim().toLowerCase());
    return crypto.subtle.digest("SHA-256", data).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ("0" + b.toString(16)).slice(-2);
      }).join("");
    });
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  /* -- État "bientôt" : aucune série configurée. -- */
  function renderSoon(body) {
    body.innerHTML = "";
    var p = el("p", "vip-hint", t(
      "Les inscriptions VIP ouvriront bientôt : les questions de vérification sont en cours de préparation. Revenez bientôt — 6 comptes 100 % gratuits à vie.",
      "VIP registration will open soon: the verification questions are being prepared. Check back soon — 6 accounts 100% free forever."
    ));
    p.style.textAlign = "center";
    body.appendChild(p);
  }

  /* -- Étape 1 : les 4 questions, une par une. -- */
  function renderQuestions(body, series, onDone) {
    body.innerHTML = "";
    var idx = 0;
    var title = el("h3", null, t("Vérification — question ", "Verification — question ") + (idx + 1) + " / 4");
    var hint = el("p", "vip-hint", "");
    var field = el("div", "vip-field");
    var label = el("label", null, "");
    var input = el("input");
    input.type = "text";
    input.autocomplete = "off";
    var btn = el("button", "vip-btn", t("Valider", "Check"));
    btn.type = "button";
    field.appendChild(label);
    field.appendChild(input);
    body.appendChild(title);
    body.appendChild(hint);
    body.appendChild(field);
    body.appendChild(btn);

    function ask() {
      var q = series.questions[idx];
      title.textContent = t("Vérification — question ", "Verification — question ") + (idx + 1) + " / 4";
      label.textContent = q.q;
      input.value = "";
      input.focus();
      hideMsg();
    }
    btn.addEventListener("click", function () {
      var answer = input.value.trim();
      if (!answer) { showMsg("err", t("Écrivez votre réponse.", "Write your answer.")); return; }
      btn.disabled = true;
      sha256Hex(answer).then(function (hash) {
        btn.disabled = false;
        if (hash === String(series.questions[idx].a_sha256).toLowerCase()) {
          idx++;
          if (idx >= series.questions.length) { onDone(); }
          else { ask(); }
        } else {
          showMsg("err", t("Réponse incorrecte — réessayez.", "Wrong answer — try again."));
          input.focus();
        }
      }).catch(function () {
        btn.disabled = false;
        showMsg("err", t("Vérification impossible dans ce navigateur (WebCrypto requis).", "Verification is not possible in this browser (WebCrypto required)."));
      });
    });
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); btn.click(); } });
    ask();
  }

  /* -- Étape 2 : création du compte. -- */
  function renderSignup(body, onDone) {
    body.innerHTML = "";
    body.appendChild(el("h3", null, t("Créez votre compte VIP", "Create your VIP account")));
    function field(labelText, type, id, extra) {
      var f = el("div", "vip-field");
      var l = el("label", null, labelText);
      l.htmlFor = id;
      var i = el("input");
      i.type = type; i.id = id; i.autocomplete = "off";
      if (extra) { for (var k in extra) i.setAttribute(k, extra[k]); }
      f.appendChild(l); f.appendChild(i);
      body.appendChild(f);
      return i;
    }
    var email = field(t("Courriel", "Email"), "email", "vip-email");
    var pin1 = field(t("PIN (4 à 6 chiffres)", "PIN (4 to 6 digits)"), "password", "vip-pin1", { inputmode: "numeric", maxlength: "6" });
    var pin2 = field(t("Confirmez le PIN", "Confirm the PIN"), "password", "vip-pin2", { inputmode: "numeric", maxlength: "6" });
    var pass = field(t("Mot de passe (8 caractères minimum)", "Password (at least 8 characters)"), "password", "vip-pass");
    var btn = el("button", "vip-btn", t("Créer mon compte VIP", "Create my VIP account"));
    btn.type = "button";
    body.appendChild(btn);
    btn.addEventListener("click", function () {
      var em = email.value.trim();
      var p1 = pin1.value, p2 = pin2.value, pw = pass.value;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { showMsg("err", t("Courriel invalide.", "Invalid email.")); return; }
      if (!/^\d{4,6}$/.test(p1)) { showMsg("err", t("Le PIN doit contenir 4 à 6 chiffres.", "The PIN must be 4 to 6 digits.")); return; }
      if (p1 !== p2) { showMsg("err", t("Les deux PIN ne correspondent pas.", "The two PINs do not match.")); return; }
      if (pw.length < 8) { showMsg("err", t("Le mot de passe doit contenir au moins 8 caractères.", "The password must be at least 8 characters.")); return; }
      hideMsg();
      onDone(em, p1);
    });
  }

  /* -- Étape 3 : code d'activation. -- */
  function renderCode(body, email, pin) {
    body.innerHTML = "";
    sha256Hex(email + "|" + pin).then(function (hash) {
      var code = "VIP-" + hash.slice(0, 12).toUpperCase();
      try {
        localStorage.setItem(LS_ACCOUNT, JSON.stringify({ email: email, code: code, created: new Date().toISOString() }));
        var n = parseInt(localStorage.getItem(LS_COUNT) || "0", 10) || 0;
        localStorage.setItem(LS_COUNT, String(n + 1));
      } catch (e) { /* stockage local indisponible : le code reste affiché */ }
      body.appendChild(el("h3", null, t("Votre compte VIP est créé", "Your VIP account is created")));
      body.appendChild(el("p", "vip-hint", t("Notez votre code d'activation : il débloquera votre compte VIP dans chaque application.", "Write down your activation code: it will unlock your VIP account in each app.")));
      var codeEl = el("span", "vip-code", code);
      body.appendChild(codeEl);
      body.appendChild(el("p", "vip-note", t(
        "Validation côté serveur à venir : aujourd'hui le code est gardé dans votre navigateur et votre courriel est enregistré sans code de vérification. Le code activera réellement les 6 applications dès que la validation serveur sera branchée.",
        "Server-side validation coming: today the code is kept in your browser and your email is stored without a verification code. The code will actually unlock the 6 apps once server validation is connected."
      )));
      showMsg("ok", t("Compte créé — conservez précieusement votre code.", "Account created — keep your code safe."));
      var again = el("button", "vip-link", t("Inscrire une autre personne", "Register another person"));
      again.type = "button";
      again.addEventListener("click", function () { start(); });
      body.appendChild(again);
    }).catch(function () {
      showMsg("err", t("Création impossible dans ce navigateur (WebCrypto requis).", "Creation is not possible in this browser (WebCrypto required)."));
    });
  }

  function start() {
    var body = $("vip-body");
    if (!body) return;
    hideMsg();
    if (!VIP_SERIES.length) { renderSoon(body); return; }
    var n = 0;
    try { n = parseInt(localStorage.getItem(LS_COUNT) || "0", 10) || 0; } catch (e) { n = 0; }
    var series = VIP_SERIES[n % VIP_SERIES.length];
    renderQuestions(body, series, function () {
      renderSignup(body, function (email, pin) { renderCode(body, email, pin); });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
