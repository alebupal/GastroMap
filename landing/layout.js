(function () {
  "use strict";

  var APP_VERSION = "v0.9.12";
  var DEMO_URL = "https://demo.gastromap.duckdns.org/";
  var GITHUB_URL = "https://github.com/alebupal/GastroMap";
  var DONATE_URL = "https://www.paypal.me/alebupal";

  var COPY = {
    es: {
      back: "Volver a la landing",
      demoBtn: "Demo en vivo ↗",
      donateBtn: "♥ Donar",
      demo: "Demo en vivo",
      viewer: "Visor de listas",
      docs: "Documentación",
      privacy: "Privacidad",
      terms: "Términos",
      donate: "Donar ♥",
      langAria: "Cambiar idioma",
      themeAria: "Cambiar tema claro u oscuro",
    },
    en: {
      back: "Back to landing",
      demoBtn: "Live demo ↗",
      donateBtn: "♥ Donate",
      demo: "Live demo",
      viewer: "List viewer",
      docs: "Docs",
      privacy: "Privacy",
      terms: "Terms",
      donate: "Donate ♥",
      langAria: "Switch language",
      themeAria: "Toggle light or dark theme",
    },
  };

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (attrs[k] !== null && attrs[k] !== undefined) {
          node.setAttribute(k, attrs[k]);
        }
      });
    }
    if (children) {
      children.forEach(function (child) {
        if (typeof child === "string") {
          node.appendChild(document.createTextNode(child));
        } else if (child) {
          node.appendChild(child);
        }
      });
    }
    return node;
  }

  function buildLogoSvg(small) {
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", small ? "brand-icon small" : "brand-icon");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");

    var rect = document.createElementNS(NS, "rect");
    rect.setAttribute("width", "64");
    rect.setAttribute("height", "64");
    rect.setAttribute("rx", "18");
    rect.setAttribute("fill", "#ea580c");
    svg.appendChild(rect);

    var c1 = document.createElementNS(NS, "circle");
    c1.setAttribute("cx", "32");
    c1.setAttribute("cy", "32");
    c1.setAttribute("r", "22.5");
    c1.setAttribute("stroke", "#ffffff");
    c1.setAttribute("stroke-width", "2.6");
    c1.setAttribute("stroke-opacity", "0.45");
    svg.appendChild(c1);

    var c2 = document.createElementNS(NS, "circle");
    c2.setAttribute("cx", "32");
    c2.setAttribute("cy", "32");
    c2.setAttribute("r", "14");
    c2.setAttribute("stroke", "#ffffff");
    c2.setAttribute("stroke-width", "4.2");
    svg.appendChild(c2);

    var c3 = document.createElementNS(NS, "circle");
    c3.setAttribute("cx", "32");
    c3.setAttribute("cy", "32");
    c3.setAttribute("r", "5.5");
    c3.setAttribute("fill", "#ffffff");
    svg.appendChild(c3);

    return svg;
  }

  function getLang() {
    var docLang = (document.documentElement.lang || "").toLowerCase();
    return docLang === "en" ? "en" : "es";
  }

  function renderHeader(target) {
    var lang = getLang();
    var t = COPY[lang];
    var langToggleId = target.getAttribute("data-lang-toggle-id") || "lang-toggle";
    var langLabelId = target.getAttribute("data-lang-label-id") || "lang-label";
    var themeToggleId = target.getAttribute("data-theme-toggle-id") || "theme-toggle";
    var themeIconId = target.getAttribute("data-theme-icon-id") || "theme-icon";
    var hideLang = target.getAttribute("data-hide-lang") === "true";

    var wordmark = el("span", { class: "brand-wordmark" }, [
      "Gastro",
      el("span", null, ["Map"]),
    ]);

    var brand = el("a", { href: "index.html", class: "brand", "aria-label": "GastroMap Landing" }, [
      buildLogoSvg(false),
      wordmark,
    ]);

    var backBtn = el(
      "a",
      {
        href: "index.html",
        class: "btn btn-secondary btn-sm docs-back-btn",
        "aria-label": t.back,
        "data-i18n-aria": "docs.back_landing",
      },
      [
        el("span", { "aria-hidden": "true" }, ["←"]),
        el("span", { class: "docs-back-text", "data-i18n": "docs.back_landing" }, [t.back]),
      ]
    );

    var brandGroup = el("div", { class: "docs-brand-group" }, [brand, backBtn]);

    var actionsChildren = [];
    if (!hideLang) {
      actionsChildren.push(
        el(
          "button",
          {
            type: "button",
            id: langToggleId,
            class: "icon-pill",
            "aria-label": t.langAria,
            "data-i18n-aria": "nav.lang_aria",
          },
          [el("span", { id: langLabelId }, [lang === "es" ? "EN" : "ES"])]
        )
      );
    }

    actionsChildren.push(
      el(
        "button",
        {
          type: "button",
          id: themeToggleId,
          class: "icon-pill",
          "aria-label": t.themeAria,
          "data-i18n-aria": "nav.theme_aria",
        },
        [el("span", { id: themeIconId, "aria-hidden": "true" }, ["🌙"])]
      ),
      el(
        "a",
        {
          href: DEMO_URL,
          target: "_blank",
          rel: "noopener noreferrer",
          class: "btn btn-primary btn-sm desktop-only",
          "data-i18n": "nav.demo_btn",
        },
        [t.demoBtn]
      ),
      el(
        "a",
        {
          href: DONATE_URL,
          target: "_blank",
          rel: "noopener noreferrer",
          class: "btn btn-donate btn-sm desktop-only",
          "data-i18n": "nav.donate",
        },
        [t.donateBtn]
      ),
      el(
        "a",
        {
          href: GITHUB_URL,
          target: "_blank",
          rel: "noopener noreferrer",
          class: "btn btn-secondary btn-sm desktop-only",
          "data-i18n": "nav.github",
        },
        ["GitHub"]
      )
    );

    var inner = el("div", { class: "container navbar-inner" }, [
      brandGroup,
      el("div", { class: "nav-actions" }, actionsChildren),
    ]);

    target.className = "navbar";
    target.id = "top";
    while (target.firstChild) target.removeChild(target.firstChild);
    target.appendChild(inner);
  }

  function renderFooter(target) {
    var lang = getLang();
    var t = COPY[lang];

    var brand = el("div", { class: "footer-brand" }, [
      buildLogoSvg(true),
      el("div", null, [
        el("strong", null, ["GastroMap"]),
        el("span", { class: "footer-ver" }, [APP_VERSION + " · Web GPL-3.0"]),
      ]),
    ]);

    var links = el("div", { class: "footer-links" }, [
      el("a", { href: DEMO_URL, target: "_blank", rel: "noopener noreferrer", "data-i18n": "footer.demo" }, [t.demo]),
      el("a", { href: "view.html", "data-i18n": "footer.viewer" }, [t.viewer]),
      el(
        "a",
        { href: "docs.html?tab=docs&lang=" + lang, "data-doc-tab-link": "docs", "data-i18n": "footer.docs" },
        [t.docs]
      ),
      el("a", { href: "privacy.html", "data-i18n": "footer.privacy" }, [t.privacy]),
      el("a", { href: "terms.html", "data-i18n": "footer.terms" }, [t.terms]),
      el("a", { href: GITHUB_URL, target: "_blank", rel: "noopener noreferrer" }, ["GitHub"]),
      el("a", { href: DONATE_URL, target: "_blank", rel: "noopener noreferrer", "data-i18n": "footer.donate" }, [t.donate]),
    ]);

    target.className = "footer";
    while (target.firstChild) target.removeChild(target.firstChild);
    target.appendChild(el("div", { class: "container footer-inner" }, [brand, links]));
  }

  function ensureBackToTop() {
    var lang = getLang();
    var label = lang === "en" ? "Back to top" : "Volver arriba";
    var btn = document.getElementById("back-to-top");
    if (!btn) {
      btn = el(
        "button",
        {
          type: "button",
          id: "back-to-top",
          class: "back-to-top",
          "aria-label": label,
          hidden: "hidden",
        },
        ["↑"]
      );
      document.body.appendChild(btn);
    } else {
      btn.setAttribute("aria-label", label);
    }

    if (btn.getAttribute("data-btt-bound") !== "1") {
      btn.setAttribute("data-btt-bound", "1");
      var onScroll = function () {
        var y = window.scrollY || document.documentElement.scrollTop || 0;
        btn.hidden = y < 160;
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      btn.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      onScroll();
    }
  }

  function applySharedLayout() {
    document.querySelectorAll("[data-shared-header]").forEach(renderHeader);
    document.querySelectorAll("[data-shared-footer]").forEach(renderFooter);
    ensureBackToTop();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", applySharedLayout);
  } else {
    applySharedLayout();
  }

  window.GastroMapLayout = {
    apply: applySharedLayout,
    version: APP_VERSION,
  };
})();
