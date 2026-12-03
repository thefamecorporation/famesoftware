/* omega-live.js — vérifications en direct des portails Fame Software.
 *
 * Ce que fait ce fichier (et rien d'autre) :
 *  1. Joignabilité des 6 applis : chaque <div class="reach"
 *     data-reach-url="URL"> est vérifié par une requête vers l'adresse
 *     (même origine, GitHub Pages) et passe à « En ligne » ou
 *     « Indisponible » sous 8 s (délai d'expiration).
 *  2. Badge OMEGA AI (#omega-badge) + capacités (#omega-caps) : lus en direct
 *     sur le vrai serveur Cloudflare (/api/health puis /api/omega/capabilities),
 *     avec repli automatique principal -> secours. Les POST ne vont jamais
 *     sur le secours.
 *
 * Ce que ce fichier ne fait JAMAIS : toucher aux prix, aux compteurs bêta,
 * aux statistiques d'artistes, aux versions ou aux listes d'actualités.
 * Ce sont des instantanés datés affichés tels quels dans la page, sans
 * source en direct — les modifier serait inventer des données.
 * Aucune donnée n'est envoyée nulle part : que des lectures (GET/HEAD).
 */
(function () {
  "use strict";

  var SERVER = "https://fame-server.thastevefame.workers.dev";
  var SERVER_BACKUP = "https://fame-server-backup.thastevefame.workers.dev";
  var TIMEOUT_MS = 8000;

  function timedFetch(url, ms) {
    return fetch(url, { signal: AbortSignal.timeout(ms || TIMEOUT_MS) });
  }

  function fetchServerJSON(path) {
    return timedFetch(SERVER + path).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).catch(function () {
      return timedFetch(SERVER_BACKUP + path).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      });
    });
  }

  function lang() {
    return (document.documentElement.lang || "fr").indexOf("en") === 0 ? "en" : "fr";
  }

  /* 1) Joignabilité des applis et portails (divs .reach[data-reach-url]).
   * Chaque état se résout en « En ligne » ou « Indisponible » sous 8 s
   * (délai d'expiration AbortSignal) — jamais d'état d'attente affiché
   * une fois la page chargée. */
  function checkReach() {
    var nodes = document.querySelectorAll("[data-reach-url], [data-reach]");
    Array.prototype.forEach.call(nodes, function (node) {
      var url = node.getAttribute("data-reach-url") || node.getAttribute("data-reach");
      if (!url) return;
      var txt = node.querySelector(".reach-text") || node;
      function setState(ok) {
        txt.textContent = "Site : " + (lang() === "en" ? (ok ? "Online" : "Unavailable") : (ok ? "En ligne" : "Indisponible"));
        node.classList.remove("is-ok", "is-bad");
        node.classList.add(ok ? "is-ok" : "is-bad");
      }
      timedFetch(url, TIMEOUT_MS).then(function (r) {
        setState(r.ok);
      }).catch(function () {
        setState(false);
      });
    });
  }

  /* 2) Badge OMEGA AI + capacités (serveur Cloudflare). */
  function checkOmega() {
    var badge = document.getElementById("omega-badge");
    var caps = document.getElementById("omega-caps");
    if (!badge && !caps) return;

    function setBadge(online, version) {
      if (!badge) return;
      var txt = badge.querySelector(".badge-text");
      if (!txt) {
        var spans = badge.querySelectorAll("span");
        txt = spans.length > 1 ? spans[1] : spans[0] || badge;
      }
      var dot = badge.querySelector(".dot, .live-dot");
      var time = badge.querySelector(".badge-time");
      var now = new Date();
      var hhmm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
      if (online) {
        txt.textContent = "OMEGA AI — " + (lang() === "en" ? "Server online" : "Serveur en ligne") + (version ? " (v" + version + ")" : "");
        if (dot) dot.className = dot.className.replace("dot-unknown", "dot-live").replace("live-dot", "live-dot");
        badge.classList.add("is-online");
        badge.classList.remove("is-local");
        if (time) time.textContent = " — " + (lang() === "en" ? "checked " : "vérifié ") + hhmm;
      } else {
        txt.textContent = "OMEGA AI — " + (lang() === "en" ? "Server offline" : "Serveur hors ligne");
        if (dot && dot.className.indexOf("dot ") === 0) dot.className = "dot dot-off";
        badge.classList.remove("is-online");
        if (time) time.textContent = " — " + (lang() === "en" ? "checked " : "vérifié ") + hhmm;
      }
    }

    /* État affiché par capacité, à partir du statut réel renvoyé par
       /api/omega/capabilities : live -> En ligne, degraded -> Dégradé
       (quota Workers AI épuisé), unavailable -> Indisponible, sauf
       Chansons et Vidéo, déjà annoncées « à venir » sur la page. */
    function capState(item) {
      var status = item && item.status;
      var label = (item && item.label) || "";
      if (status === "live") return { text: lang() === "en" ? "Online" : "En ligne", cls: "cap is-live" };
      if (status === "degraded") return { text: lang() === "en" ? "Degraded" : "Dégradé", cls: "cap is-demo" };
      if (status === "unavailable" && (label === "Chansons" || label === "Vidéo" || label === "Video" || label === "Songs")) {
        return { text: lang() === "en" ? "Coming soon" : "À venir", cls: "cap is-local" };
      }
      return { text: lang() === "en" ? "Unavailable" : "Indisponible", cls: "cap is-off" };
    }
    function renderCaps(items) {
      if (!caps) return;
      caps.innerHTML = "";
      items.forEach(function (x) {
        if (!x || !x.label) return;
        var st = capState(x);
        var el = document.createElement("span");
        el.className = st.cls;
        el.textContent = x.label + " · " + st.text;
        caps.appendChild(el);
      });
      if (!caps.hasChildNodes()) {
        var el = document.createElement("span");
        el.className = "cap is-off";
        el.textContent = lang() === "en" ? "Capabilities: unavailable" : "Capacités : indisponibles";
        caps.appendChild(el);
      }
    }
    /* Repli si la vérification en direct échoue : les 5 pastilles
       statiques passent à un état résolu (Indisponible, sauf Chansons
       et Vidéo, déjà annoncées « à venir »), sans état d'attente. */
    function fallbackCaps() {
      if (!caps) return;
      var spans = caps.querySelectorAll(".cap[data-cap]");
      if (!spans.length) return;
      Array.prototype.forEach.call(spans, function (sp) {
        var key = sp.getAttribute("data-cap");
        var state = sp.querySelector(".cap-state");
        if (!state) return;
        if (key === "songs" || key === "video") {
          state.textContent = lang() === "en" ? "Coming soon" : "À venir";
          sp.className = "cap is-local";
        } else {
          state.textContent = lang() === "en" ? "Unavailable" : "Indisponible";
          sp.className = "cap is-off";
        }
      });
    }

    /* Santé et capacités vérifiées indépendamment : un échec des
       capacités ne doit pas marquer le badge hors ligne à tort. */
    fetchServerJSON("/api/health").then(function (h) {
      setBadge(true, h.version || null);
    }).catch(function () {
      setBadge(false, null);
    });
    fetchServerJSON("/api/omega/capabilities").then(function (c) {
      if (!caps) return;
      var items = [];
      if (Array.isArray(c.capabilities)) {
        items = c.capabilities;
      } else if (c.capabilities && typeof c.capabilities === "object") {
        items = Object.keys(c.capabilities).map(function (k) { return c.capabilities[k]; });
      }
      renderCaps(items);
    }).catch(function () {
      fallbackCaps();
    });
  }

  function run() { checkReach(); checkOmega(); }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
