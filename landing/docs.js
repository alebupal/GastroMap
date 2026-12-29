(function () {
  "use strict";

  var DOC_FILENAMES = {
    docs: { es: "DOCUMENTACION.MD", en: "DOCUMENTATION.MD" },
    readme: { es: "README_ES.MD", en: "README.MD" },
    changelog: { es: "CHANGELOG_ES.MD", en: "CHANGELOG.MD" },
    sponsors: { es: "SPONSORS_ES.MD", en: "SPONSORS.MD" },
    "self-hosting": { es: "SELF_HOSTING_ES.md", en: "SELF_HOSTING.md" },
    privacy: { es: "PRIVACY_ES.md", en: "PRIVACY.md" },
    security: { es: "SECURITY_ES.md", en: "SECURITY.md" },
    contributing: { es: "CONTRIBUTING_ES.md", en: "CONTRIBUTING.md" },
  };

  var LOCAL_LINK_MAP = {
    "documentacion.md": { tab: "docs", lang: "es" },
    "documentation.md": { tab: "docs", lang: "en" },
    "readme_es.md": { tab: "readme", lang: "es" },
    "readme.md": { tab: "readme", lang: "en" },
    "changelog_es.md": { tab: "changelog", lang: "es" },
    "changelog.md": { tab: "changelog", lang: "en" },
    "sponsors_es.md": { tab: "sponsors", lang: "es" },
    "sponsors.md": { tab: "sponsors", lang: "en" },
    "self_hosting_es.md": { tab: "self-hosting", lang: "es" },
    "self_hosting.md": { tab: "self-hosting", lang: "en" },
    "privacy_es.md": { tab: "privacy", lang: "es" },
    "privacy.md": { tab: "privacy", lang: "en" },
    "security_es.md": { tab: "security", lang: "es" },
    "security.md": { tab: "security", lang: "en" },
    "contributing_es.md": { tab: "contributing", lang: "es" },
    "contributing.md": { tab: "contributing", lang: "en" },
  };

  var TRANSLATIONS = {
    es: {
      "nav.lang_aria": "Cambiar idioma a inglés",
      "nav.theme_aria": "Cambiar entre modo claro y oscuro",
      "nav.demo_btn": "Demo en vivo ↗",
      "nav.donate": "♥ Donar",
      "nav.github": "GitHub",
      "nav.back_top": "Volver arriba",
      "a11y.skip_main": "Saltar al contenido principal",
      "page.title": "GastroMap — Documentación, Resumen y Cambios",
      "page.desc":
        "Documentación oficial, resumen del proyecto, guía de despliegue en Docker y registro completo de versiones de GastroMap.",
      "docs.back_landing": "Volver a la landing",
      "docs.eyebrow": "Centro de documentación",
      "docs.heading": "Documentación oficial de GastroMap",
      "docs.subheading":
        "Consulta la guía de uso, el resumen del proyecto o el registro completo de versiones sin salir de la landing.",
      "docs.tab_docs": "Documentación",
      "docs.tab_readme": "Resumen",
      "docs.tab_changelog": "Cambios",
      "docs.tab_sponsors": "Apoyar",
      "docs.tab_self_hosting": "Self-Hosting",
      "docs.tab_privacy": "Privacidad",
      "docs.tab_security": "Seguridad",
      "docs.tab_contributing": "Contribuir",
      "docs.toc_title": "Contenido",
      "docs.toc_search": "Filtrar secciones...",
      "docs.copy_link": "Copiar enlace",
      "docs.copied_link": "Enlace copiado ✓",
      "docs.loading": "Cargando documento...",
      "docs.error": "No se pudo cargar el documento localmente en este contexto.",
      "docs.open_github": "Ver archivo en GitHub ↗",
      "docs.copy": "Copiar",
      "docs.copied": "Copiado ✓",
      "docs.empty_toc": "Sin secciones",
      "docs.footer_home": "Inicio",
      "footer.demo": "Demo en vivo",
      "footer.viewer": "Visor de listas",
      "footer.privacy": "Privacidad",
      "footer.terms": "Términos",
      "footer.donate": "Donar ♥",
    },
    en: {
      "nav.lang_aria": "Switch language to Spanish",
      "nav.theme_aria": "Toggle light and dark theme",
      "nav.demo_btn": "Live demo ↗",
      "nav.donate": "♥ Donate",
      "nav.github": "GitHub",
      "nav.back_top": "Back to top",
      "a11y.skip_main": "Skip to main content",
      "page.title": "GastroMap — Documentation, README and Changelog",
      "page.desc":
        "Official user guide, technical README, Docker setup, and release changelog for GastroMap.",
      "docs.back_landing": "Back to landing",
      "docs.eyebrow": "Documentation center",
      "docs.heading": "GastroMap official documentation",
      "docs.subheading":
        "Read the user manual, project README, or full release changelog right inside the landing.",
      "docs.tab_docs": "Documentation",
      "docs.tab_readme": "README",
      "docs.tab_changelog": "Changelog",
      "docs.tab_sponsors": "Sponsors",
      "docs.tab_self_hosting": "Self-Hosting",
      "docs.tab_privacy": "Privacy",
      "docs.tab_security": "Security",
      "docs.tab_contributing": "Contributing",
      "docs.toc_title": "Contents",
      "docs.toc_search": "Filter sections...",
      "docs.copy_link": "Copy link",
      "docs.copied_link": "Link copied ✓",
      "docs.loading": "Loading document...",
      "docs.error": "Could not load the document locally in this context.",
      "docs.open_github": "View file on GitHub ↗",
      "docs.copy": "Copy",
      "docs.copied": "Copied ✓",
      "docs.empty_toc": "No sections",
      "docs.footer_home": "Home",
      "footer.demo": "Live demo",
      "footer.viewer": "List viewer",
      "footer.privacy": "Privacy",
      "footer.terms": "Terms",
      "footer.donate": "Donate ♥",
    },
  };

  var activeTab = "docs";
  var currentLang = "es";

  function clearNode(node) {
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function isSafeHttpUrl(url) {
    return /^https?:\/\//i.test(url);
  }

  function slugifyHeading(text) {
    return String(text || "")
      .toLowerCase()
      .replace(/[`*_~[\]()]/g, "")
      .replace(/[^\p{L}\p{N}\s-]/gu, "")
      .trim()
      .replace(/\s+/g, "-");
  }

  function applyTheme(theme) {
    var isDark = theme === "dark";
    if (isDark) {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    var icon = document.getElementById("theme-icon");
    if (icon) icon.textContent = isDark ? "☀️" : "🌙";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#0b1120" : "#f8f9ff");
    try {
      localStorage.setItem("gastromap_landing_theme", theme);
    } catch {
      /* Ignorar si localStorage no está disponible */
    }
  }

  function updateStaticUi() {
    var dict = TRANSLATIONS[currentLang];
    document.documentElement.lang = currentLang;

    if (dict["page.title"]) {
      document.title = dict["page.title"];
    }
    var descMeta = document.querySelector('meta[name="description"]');
    if (descMeta && dict["page.desc"]) {
      descMeta.setAttribute("content", dict["page.desc"]);
    }

    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var key = el.getAttribute("data-i18n");
      if (key && dict[key]) el.textContent = dict[key];
    });

    document.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      var key = el.getAttribute("data-i18n-aria");
      if (key && dict[key]) el.setAttribute("aria-label", dict[key]);
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      var key = el.getAttribute("data-i18n-placeholder");
      if (key && dict[key]) el.setAttribute("placeholder", dict[key]);
    });

    var langLabel = document.getElementById("lang-label");
    if (langLabel) langLabel.textContent = currentLang === "es" ? "EN" : "ES";

    document.querySelectorAll("[data-doc-tab]").forEach(function (btn) {
      var tab = btn.getAttribute("data-doc-tab");
      btn.classList.toggle("active", tab === activeTab);
      btn.setAttribute("aria-selected", String(tab === activeTab));
    });

    var filenameEl = document.getElementById("docs-filename");
    if (filenameEl) {
      filenameEl.textContent = DOC_FILENAMES[activeTab][currentLang];
    }

    var fallbackLink = document.getElementById("docs-github-fallback");
    if (fallbackLink) {
      fallbackLink.setAttribute(
        "href",
        "https://github.com/alebupal/GastroMap/blob/main/" +
          DOC_FILENAMES[activeTab][currentLang]
      );
    }
  }

  function syncUrlState() {
    try {
      var url = new URL(window.location.href);
      url.searchParams.set("tab", activeTab);
      url.searchParams.set("lang", currentLang);
      window.history.replaceState(null, "", url.toString());
    } catch {
      /* Ignorar si history.replaceState falla en file:// */
    }
  }

  function appendInlineNodes(parent, text) {
    var tokenRegex =
      /(\[!\[([^\]]*)\]\(([^)]+)\)\]\(([^)]+)\)|!\[([^\]]*)\]\(([^)]+)\)|\[([^\]]+)\]\(([^)]+)\)|`([^`]+)`|\*\*\*([^*]+)\*\*\*|\*\*([^*]+)\*\*|\*([^*\n]+)\*|~~([^~]+)~~)/g;

    var lastIndex = 0;
    var match;

    while ((match = tokenRegex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }

      if (match[2] !== undefined && match[3] && match[4]) {
        var rawBadgeHref = match[4].trim();
        var badgeHref = isSafeHttpUrl(rawBadgeHref)
          ? rawBadgeHref
          : "https://github.com/alebupal/GastroMap/blob/main/" +
            rawBadgeHref.replace(/^\.?\//, "");
        var badgeImgSrc = match[3].trim();
        var badgeAnchor = document.createElement("a");
        if (isSafeHttpUrl(badgeHref)) {
          badgeAnchor.setAttribute("href", badgeHref);
          badgeAnchor.setAttribute("target", "_blank");
          badgeAnchor.setAttribute("rel", "noopener noreferrer");
        }
        badgeAnchor.className = "doc-badge-link";
        if (isSafeHttpUrl(badgeImgSrc)) {
          var badgeImg = document.createElement("img");
          badgeImg.setAttribute("src", badgeImgSrc);
          badgeImg.setAttribute("alt", match[2]);
          badgeImg.setAttribute("loading", "lazy");
          badgeAnchor.appendChild(badgeImg);
        } else {
          badgeAnchor.textContent = match[2];
        }
        parent.appendChild(badgeAnchor);
      } else if (match[5] !== undefined && match[6]) {
        var imgSrc = match[6].trim();
        if (isSafeHttpUrl(imgSrc)) {
          var img = document.createElement("img");
          img.setAttribute("src", imgSrc);
          img.setAttribute("alt", match[5]);
          img.setAttribute("loading", "lazy");
          img.className = "doc-inline-img";
          parent.appendChild(img);
        }
      } else if (match[7] && match[8]) {
        var label = match[7];
        var rawHref = match[8].trim();
        var docKey = rawHref.split("#")[0].replace(/^\.?\//, "").toLowerCase();
        var localTarget = LOCAL_LINK_MAP[docKey];

        if (rawHref.startsWith("#")) {
          var hashLink = document.createElement("a");
          hashLink.setAttribute("href", rawHref);
          hashLink.className = "doc-link";
          appendInlineNodes(hashLink, label);
          parent.appendChild(hashLink);
        } else if (localTarget) {
          var tabBtn = document.createElement("button");
          tabBtn.type = "button";
          tabBtn.className = "doc-inline-switch";
          tabBtn.textContent = label;
          tabBtn.addEventListener(
            "click",
            (function (target) {
              return function () {
                activeTab = target.tab;
                currentLang = target.lang;
                updateStaticUi();
                syncUrlState();
                void fetchAndRender();
                window.scrollTo({ top: 0, behavior: "smooth" });
              };
            })(localTarget)
          );
          parent.appendChild(tabBtn);
        } else {
          var externalHref = isSafeHttpUrl(rawHref)
            ? rawHref
            : "https://github.com/alebupal/GastroMap/blob/main/" +
              rawHref.replace(/^\.?\//, "");
          var extAnchor = document.createElement("a");
          if (isSafeHttpUrl(externalHref)) {
            extAnchor.setAttribute("href", externalHref);
            extAnchor.setAttribute("target", "_blank");
            extAnchor.setAttribute("rel", "noopener noreferrer");
          }
          extAnchor.className = "doc-link";
          appendInlineNodes(extAnchor, label);
          parent.appendChild(extAnchor);
        }
      } else if (match[9] !== undefined) {
        var inlineCode = document.createElement("code");
        inlineCode.className = "doc-inline-code";
        inlineCode.textContent = match[9];
        parent.appendChild(inlineCode);
      } else if (match[10] !== undefined) {
        var strongEm = document.createElement("strong");
        var emInside = document.createElement("em");
        emInside.textContent = match[10];
        strongEm.appendChild(emInside);
        parent.appendChild(strongEm);
      } else if (match[11] !== undefined) {
        var strongEl = document.createElement("strong");
        appendInlineNodes(strongEl, match[11]);
        parent.appendChild(strongEl);
      } else if (match[12] !== undefined) {
        var emEl = document.createElement("em");
        appendInlineNodes(emEl, match[12]);
        parent.appendChild(emEl);
      } else if (match[13] !== undefined) {
        var delEl = document.createElement("del");
        delEl.textContent = match[13];
        parent.appendChild(delEl);
      }

      lastIndex = tokenRegex.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderMarkdown(markdownText) {
    var contentEl = document.getElementById("docs-content");
    var tocEl = document.getElementById("docs-toc");
    if (!contentEl || !tocEl) return;

    clearNode(contentEl);
    clearNode(tocEl);

    var lines = String(markdownText || "").split(/\r?\n/);
    var headings = [];
    var seenIds = {};
    var i = 0;

    function uniqueId(title) {
      var base = slugifyHeading(title) || "sec";
      var next = base;
      var n = 2;
      while (seenIds[next]) {
        next = base + "-" + n;
        n++;
      }
      seenIds[next] = true;
      return next;
    }

    while (i < lines.length) {
      var line = lines[i];
      var trimmed = line.trim();

      if (trimmed.startsWith("```")) {
        var langHint = trimmed.slice(3).trim();
        var codeLines = [];
        i++;
        while (i < lines.length && !lines[i].trim().startsWith("```")) {
          codeLines.push(lines[i]);
          i++;
        }
        i++;

        var wrapper = document.createElement("div");
        wrapper.className = "doc-code-block";

        var bar = document.createElement("div");
        bar.className = "doc-code-bar";

        var langSpan = document.createElement("span");
        langSpan.textContent = langHint || "code";
        bar.appendChild(langSpan);

        var copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "copy-btn";
        copyBtn.textContent = TRANSLATIONS[currentLang]["docs.copy"];
        var rawCode = codeLines.join("\n");
        copyBtn.addEventListener(
          "click",
          (function (btn, text) {
            return function () {
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard
                  .writeText(text)
                  .then(function () {
                    btn.textContent = TRANSLATIONS[currentLang]["docs.copied"];
                    setTimeout(function () {
                      btn.textContent = TRANSLATIONS[currentLang]["docs.copy"];
                    }, 1800);
                  })
                  .catch(function () {});
              }
            };
          })(copyBtn, rawCode)
        );
        bar.appendChild(copyBtn);
        wrapper.appendChild(bar);

        var pre = document.createElement("pre");
        var code = document.createElement("code");
        code.textContent = rawCode;
        pre.appendChild(code);
        wrapper.appendChild(pre);
        contentEl.appendChild(wrapper);
        continue;
      }

      var hMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        var level = hMatch[1].length;
        var titleText = hMatch[2].trim();
        var id = uniqueId(titleText);
        var hEl = document.createElement("h" + level);
        hEl.id = id;
        appendInlineNodes(hEl, titleText);
        if (level === 2 || level === 3) {
          var anchorBtn = document.createElement("button");
          anchorBtn.type = "button";
          anchorBtn.className = "doc-heading-anchor";
          anchorBtn.textContent = "#";
          anchorBtn.setAttribute("aria-label", TRANSLATIONS[currentLang]["docs.copy_link"]);
          anchorBtn.setAttribute("title", TRANSLATIONS[currentLang]["docs.copy_link"]);
          anchorBtn.addEventListener(
            "click",
            (function (btn, sectionId) {
              return function () {
                var shareUrl = new URL(window.location.href);
                shareUrl.searchParams.set("tab", activeTab);
                shareUrl.searchParams.set("lang", currentLang);
                shareUrl.hash = sectionId;
                if (navigator.clipboard && navigator.clipboard.writeText) {
                  navigator.clipboard
                    .writeText(shareUrl.toString())
                    .then(function () {
                      btn.textContent = "✓";
                      setTimeout(function () {
                        btn.textContent = "#";
                      }, 1500);
                    })
                    .catch(function () {});
                }
              };
            })(anchorBtn, id)
          );
          hEl.appendChild(anchorBtn);
        }
        contentEl.appendChild(hEl);

        if (level <= 3) {
          headings.push({ level: level, id: id, text: titleText.replace(/[`*_~]/g, "") });
        }
        i++;
        continue;
      }

      if (/^---+$/.test(trimmed) || /^\*\*\*+$/.test(trimmed)) {
        contentEl.appendChild(document.createElement("hr"));
        i++;
        continue;
      }

      if (trimmed.startsWith(">")) {
        var quoteLines = [];
        while (i < lines.length && lines[i].trim().startsWith(">")) {
          quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
          i++;
        }
        var bq = document.createElement("blockquote");
        appendInlineNodes(bq, quoteLines.join(" "));
        contentEl.appendChild(bq);
        continue;
      }

      if (
        trimmed.startsWith("|") &&
        i + 1 < lines.length &&
        /^\|?[\s:|-]+\|/.test(lines[i + 1].trim())
      ) {
        var parseRow = function (rawRow) {
          return rawRow
            .trim()
            .replace(/^\|/, "")
            .replace(/\|$/, "")
            .split("|")
            .map(function (c) {
              return c.trim();
            });
        };
        var headers = parseRow(lines[i]);
        i += 2;
        var tableWrap = document.createElement("div");
        tableWrap.className = "doc-table-wrap";
        var table = document.createElement("table");
        var thead = document.createElement("thead");
        var trHead = document.createElement("tr");
        headers.forEach(function (cell) {
          var th = document.createElement("th");
          appendInlineNodes(th, cell);
          trHead.appendChild(th);
        });
        thead.appendChild(trHead);
        table.appendChild(thead);

        var tbody = document.createElement("tbody");
        while (i < lines.length && lines[i].trim().startsWith("|")) {
          var rowCells = parseRow(lines[i]);
          var tr = document.createElement("tr");
          rowCells.forEach(function (cell) {
            var td = document.createElement("td");
            appendInlineNodes(td, cell);
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
          i++;
        }
        table.appendChild(tbody);
        tableWrap.appendChild(table);
        contentEl.appendChild(tableWrap);
        continue;
      }

      if (/^[-*+]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
        var isOrdered = /^\d+\.\s+/.test(trimmed);
        var listEl = document.createElement(isOrdered ? "ol" : "ul");
        while (
          i < lines.length &&
          (isOrdered
            ? /^\d+\.\s+/.test(lines[i].trim())
            : /^[-*+]\s+/.test(lines[i].trim()))
        ) {
          var itemText = lines[i]
            .trim()
            .replace(isOrdered ? /^\d+\.\s+/ : /^[-*+]\s+/, "");
          var li = document.createElement("li");
          appendInlineNodes(li, itemText);
          listEl.appendChild(li);
          i++;
        }
        contentEl.appendChild(listEl);
        continue;
      }

      if (!trimmed) {
        i++;
        continue;
      }

      var paraLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith("```") &&
        !/^#{1,4}\s+/.test(lines[i]) &&
        !lines[i].trim().startsWith(">") &&
        !/^---+$/.test(lines[i].trim()) &&
        !/^[-*+]\s+/.test(lines[i].trim()) &&
        !/^\d+\.\s+/.test(lines[i].trim())
      ) {
        paraLines.push(lines[i].trim());
        i++;
      }
      var pEl = document.createElement("p");
      appendInlineNodes(pEl, paraLines.join(" "));
      contentEl.appendChild(pEl);
    }

    if (headings.length === 0) {
      var emptyMsg = document.createElement("span");
      emptyMsg.className = "docs-toc-empty";
      emptyMsg.textContent = TRANSLATIONS[currentLang]["docs.empty_toc"];
      tocEl.appendChild(emptyMsg);
    } else {
      headings.forEach(function (item) {
        var link = document.createElement("a");
        link.setAttribute("href", "#" + item.id);
        link.className = "docs-toc-link level-" + item.level;
        link.textContent = item.text;
        tocEl.appendChild(link);
      });
    }

    var searchInput = document.getElementById("docs-toc-search");
    if (searchInput && searchInput.value) {
      filterToc(searchInput.value);
    }
    setupTocScrollspy();
  }

  var tocScrollspyHandler = null;
  function setupTocScrollspy() {
    if (tocScrollspyHandler) {
      window.removeEventListener("scroll", tocScrollspyHandler);
    }
    var links = Array.prototype.slice.call(
      document.querySelectorAll("#docs-toc .docs-toc-link")
    );
    if (!links.length) return;

    var targets = links
      .map(function (link) {
        var id = (link.getAttribute("href") || "").replace(/^#/, "");
        var el = id ? document.getElementById(id) : null;
        return el ? { link: link, el: el } : null;
      })
      .filter(Boolean);
    if (!targets.length) return;

    tocScrollspyHandler = function () {
      var active = targets[0];
      var threshold = 130;
      for (var k = 0; k < targets.length; k++) {
        if (targets[k].el.getBoundingClientRect().top <= threshold) {
          active = targets[k];
        } else {
          break;
        }
      }
      links.forEach(function (l) {
        l.classList.remove("active");
      });
      if (active) active.link.classList.add("active");
    };

    window.addEventListener("scroll", tocScrollspyHandler, { passive: true });
    tocScrollspyHandler();
  }

  function filterToc(rawQuery) {
    var q = String(rawQuery || "")
      .trim()
      .toLowerCase();
    document.querySelectorAll("#docs-toc .docs-toc-link").forEach(function (link) {
      var text = (link.textContent || "").toLowerCase();
      link.style.display = !q || text.indexOf(q) !== -1 ? "" : "none";
    });
  }

  var copyDocLinkBtn = document.getElementById("docs-copy-link");
  if (copyDocLinkBtn) {
    copyDocLinkBtn.addEventListener("click", function () {
      var shareUrl = new URL(window.location.href);
      shareUrl.searchParams.set("tab", activeTab);
      shareUrl.searchParams.set("lang", currentLang);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(shareUrl.toString())
          .then(function () {
            copyDocLinkBtn.textContent = "✓";
            copyDocLinkBtn.setAttribute("title", TRANSLATIONS[currentLang]["docs.copied_link"]);
            setTimeout(function () {
              copyDocLinkBtn.textContent = "🔗";
              copyDocLinkBtn.setAttribute("title", TRANSLATIONS[currentLang]["docs.copy_link"]);
            }, 1500);
          })
          .catch(function () {});
      }
    });
  }

  var tocSearchEl = document.getElementById("docs-toc-search");
  if (tocSearchEl) {
    tocSearchEl.addEventListener("input", function () {
      filterToc(tocSearchEl.value);
    });
  }

  async function fetchAndRender() {
    var loadingEl = document.getElementById("docs-loading");
    var errorEl = document.getElementById("docs-error");
    var errorTextEl = document.getElementById("docs-error-text");
    var contentEl = document.getElementById("docs-content");

    if (loadingEl) loadingEl.hidden = false;
    if (errorEl) errorEl.hidden = true;
    if (contentEl) clearNode(contentEl);

    var filename = DOC_FILENAMES[activeTab][currentLang];
    var text = null;

    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      var docEndpoints = [
        "/api/docs/" + activeTab + "?lang=" + currentLang,
        "https://demo.gastromap.duckdns.org/api/docs/" + activeTab + "?lang=" + currentLang,
      ];
      for (var i = 0; i < docEndpoints.length; i += 1) {
        try {
          var res = await fetch(docEndpoints[i], { cache: "no-store" });
          if (res.ok) {
            var json = await res.json();
            if (json && typeof json.content === "string") {
              text = json.content;
              break;
            }
          }
        } catch {
          /* Probar siguiente endpoint o fallback a GitHub Raw */
        }
      }
    }

    if (text === null) {
      try {
        var rawRes = await fetch(
          "https://raw.githubusercontent.com/alebupal/GastroMap/main/" + filename
        );
        if (rawRes.ok) {
          text = await rawRes.text();
        }
      } catch {
        /* Error de red o contexto file:// restringido */
      }
    }

    if (loadingEl) loadingEl.hidden = true;

    if (text === null) {
      if (errorTextEl) errorTextEl.textContent = TRANSLATIONS[currentLang]["docs.error"];
      if (errorEl) errorEl.hidden = false;
      return;
    }

    renderMarkdown(text);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var params = new URLSearchParams(window.location.search);
    var tabParam = params.get("tab");
    var langParam = params.get("lang");
    var savedLang = null;
    try {
      savedLang = localStorage.getItem("gastromap_landing_lang");
    } catch {
      savedLang = null;
    }

    activeTab = tabParam && DOC_FILENAMES[tabParam] ? tabParam : "docs";
    currentLang =
      langParam === "en" || langParam === "es"
        ? langParam
        : savedLang === "en" || savedLang === "es"
        ? savedLang
        : "es";

    var initialTheme =
      document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(initialTheme);
    updateStaticUi();

    var themeToggle = document.getElementById("theme-toggle");
    if (themeToggle) {
      themeToggle.addEventListener("click", function () {
        var isDark = document.documentElement.getAttribute("data-theme") === "dark";
        applyTheme(isDark ? "light" : "dark");
      });
    }

    var langToggle = document.getElementById("lang-toggle");
    if (langToggle) {
      langToggle.addEventListener("click", function () {
        currentLang = currentLang === "es" ? "en" : "es";
        try {
          localStorage.setItem("gastromap_landing_lang", currentLang);
        } catch {
          /* Ignorar si localStorage no está disponible */
        }
        updateStaticUi();
        syncUrlState();
        void fetchAndRender();
      });
    }

    document.querySelectorAll("[data-doc-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var tab = btn.getAttribute("data-doc-tab");
        if (!tab || !DOC_FILENAMES[tab]) return;
        activeTab = tab;
        updateStaticUi();
        syncUrlState();
        void fetchAndRender();
      });
    });

    document.querySelectorAll("[data-doc-tab-link]").forEach(function (anchor) {
      anchor.addEventListener("click", function (ev) {
        ev.preventDefault();
        var tab = anchor.getAttribute("data-doc-tab-link");
        if (!tab || !DOC_FILENAMES[tab]) return;
        activeTab = tab;
        updateStaticUi();
        syncUrlState();
        void fetchAndRender();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    var backToTopBtn = document.getElementById("back-to-top");
    if (backToTopBtn) {
      var toggleBackToTop = function () {
        backToTopBtn.hidden = window.scrollY < 160;
      };
      window.addEventListener("scroll", toggleBackToTop, { passive: true });
      toggleBackToTop();
      backToTopBtn.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    void fetchAndRender();
  });
})();
