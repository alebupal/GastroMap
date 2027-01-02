(function () {
  "use strict";

  /* -----------------------------------------------------------------------
   * Implementación mínima autónoma de LZString (URI-safe) compatible con
   * lz-string `compressToEncodedURIComponent` / `decompressFromEncodedURIComponent`.
   * Así no dependemos de ningún CDN externo para descomprimir el #hash.
   * --------------------------------------------------------------------- */
  var LZ = (function () {
    var f = String.fromCharCode;
    var keyStrUriSafe =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$";
    var baseReverseDic = {};

    function getBaseValue(alphabet, character) {
      if (!baseReverseDic[alphabet]) {
        baseReverseDic[alphabet] = {};
        for (var i = 0; i < alphabet.length; i++) {
          baseReverseDic[alphabet][alphabet.charAt(i)] = i;
        }
      }
      return baseReverseDic[alphabet][character];
    }

    function _compress(uncompressed, bitsPerChar, getCharFromInt) {
      if (uncompressed == null) return "";
      var i,
        value,
        context_dictionary = {},
        context_dictionaryToCreate = {},
        context_c = "",
        context_wc = "",
        context_w = "",
        context_enlargeIn = 2,
        context_dictSize = 3,
        context_numBits = 2,
        context_data = [],
        context_data_val = 0,
        context_data_position = 0,
        ii;

      for (ii = 0; ii < uncompressed.length; ii += 1) {
        context_c = uncompressed.charAt(ii);
        if (!Object.prototype.hasOwnProperty.call(context_dictionary, context_c)) {
          context_dictionary[context_c] = context_dictSize++;
          context_dictionaryToCreate[context_c] = true;
        }
        context_wc = context_w + context_c;
        if (Object.prototype.hasOwnProperty.call(context_dictionary, context_wc)) {
          context_w = context_wc;
        } else {
          if (Object.prototype.hasOwnProperty.call(context_dictionaryToCreate, context_w)) {
            if (context_w.charCodeAt(0) < 256) {
              for (i = 0; i < context_numBits; i++) {
                context_data_val = context_data_val << 1;
                if (context_data_position === bitsPerChar - 1) {
                  context_data_position = 0;
                  context_data.push(getCharFromInt(context_data_val));
                  context_data_val = 0;
                } else context_data_position++;
              }
              value = context_w.charCodeAt(0);
              for (i = 0; i < 8; i++) {
                context_data_val = (context_data_val << 1) | (value & 1);
                if (context_data_position === bitsPerChar - 1) {
                  context_data_position = 0;
                  context_data.push(getCharFromInt(context_data_val));
                  context_data_val = 0;
                } else context_data_position++;
                value = value >> 1;
              }
            } else {
              value = 1;
              for (i = 0; i < context_numBits; i++) {
                context_data_val = (context_data_val << 1) | value;
                if (context_data_position === bitsPerChar - 1) {
                  context_data_position = 0;
                  context_data.push(getCharFromInt(context_data_val));
                  context_data_val = 0;
                } else context_data_position++;
                value = 0;
              }
              value = context_w.charCodeAt(0);
              for (i = 0; i < 16; i++) {
                context_data_val = (context_data_val << 1) | (value & 1);
                if (context_data_position === bitsPerChar - 1) {
                  context_data_position = 0;
                  context_data.push(getCharFromInt(context_data_val));
                  context_data_val = 0;
                } else context_data_position++;
                value = value >> 1;
              }
            }
            context_enlargeIn--;
            if (context_enlargeIn === 0) {
              context_enlargeIn = Math.pow(2, context_numBits);
              context_numBits++;
            }
            delete context_dictionaryToCreate[context_w];
          } else {
            value = context_dictionary[context_w];
            for (i = 0; i < context_numBits; i++) {
              context_data_val = (context_data_val << 1) | (value & 1);
              if (context_data_position === bitsPerChar - 1) {
                context_data_position = 0;
                context_data.push(getCharFromInt(context_data_val));
                context_data_val = 0;
              } else context_data_position++;
              value = value >> 1;
            }
          }
          context_enlargeIn--;
          if (context_enlargeIn === 0) {
            context_enlargeIn = Math.pow(2, context_numBits);
            context_numBits++;
          }
          context_dictionary[context_wc] = context_dictSize++;
          context_w = String(context_c);
        }
      }

      if (context_w !== "") {
        if (Object.prototype.hasOwnProperty.call(context_dictionaryToCreate, context_w)) {
          if (context_w.charCodeAt(0) < 256) {
            for (i = 0; i < context_numBits; i++) {
              context_data_val = context_data_val << 1;
              if (context_data_position === bitsPerChar - 1) {
                context_data_position = 0;
                context_data.push(getCharFromInt(context_data_val));
                context_data_val = 0;
              } else context_data_position++;
            }
            value = context_w.charCodeAt(0);
            for (i = 0; i < 8; i++) {
              context_data_val = (context_data_val << 1) | (value & 1);
              if (context_data_position === bitsPerChar - 1) {
                context_data_position = 0;
                context_data.push(getCharFromInt(context_data_val));
                context_data_val = 0;
              } else context_data_position++;
              value = value >> 1;
            }
          } else {
            value = 1;
            for (i = 0; i < context_numBits; i++) {
              context_data_val = (context_data_val << 1) | value;
              if (context_data_position === bitsPerChar - 1) {
                context_data_position = 0;
                context_data.push(getCharFromInt(context_data_val));
                context_data_val = 0;
              } else context_data_position++;
              value = 0;
            }
            value = context_w.charCodeAt(0);
            for (i = 0; i < 16; i++) {
              context_data_val = (context_data_val << 1) | (value & 1);
              if (context_data_position === bitsPerChar - 1) {
                context_data_position = 0;
                context_data.push(getCharFromInt(context_data_val));
                context_data_val = 0;
              } else context_data_position++;
              value = value >> 1;
            }
          }
          context_enlargeIn--;
          if (context_enlargeIn === 0) {
            context_enlargeIn = Math.pow(2, context_numBits);
            context_numBits++;
          }
          delete context_dictionaryToCreate[context_w];
        } else {
          value = context_dictionary[context_w];
          for (i = 0; i < context_numBits; i++) {
            context_data_val = (context_data_val << 1) | (value & 1);
            if (context_data_position === bitsPerChar - 1) {
              context_data_position = 0;
              context_data.push(getCharFromInt(context_data_val));
              context_data_val = 0;
            } else context_data_position++;
            value = value >> 1;
          }
        }
        context_enlargeIn--;
        if (context_enlargeIn === 0) {
          context_enlargeIn = Math.pow(2, context_numBits);
          context_numBits++;
        }
      }

      value = 2;
      for (i = 0; i < context_numBits; i++) {
        context_data_val = (context_data_val << 1) | (value & 1);
        if (context_data_position === bitsPerChar - 1) {
          context_data_position = 0;
          context_data.push(getCharFromInt(context_data_val));
          context_data_val = 0;
        } else context_data_position++;
        value = value >> 1;
      }

      while (true) {
        context_data_val = context_data_val << 1;
        if (context_data_position === bitsPerChar - 1) {
          context_data.push(getCharFromInt(context_data_val));
          break;
        } else context_data_position++;
      }
      return context_data.join("");
    }

    function _decompress(length, resetValue, getNextValue) {
      var MAX_DECOMPRESSED_CHARS = 2 * 1024 * 1024;
      var totalChars = 0;
      var dictionary = [],
        next,
        enlargeIn = 4,
        dictSize = 4,
        numBits = 3,
        entry = "",
        result = [],
        i,
        w,
        bits,
        resb,
        maxpower,
        power,
        c,
        data = { val: getNextValue(0), position: resetValue, index: 1 };

      for (i = 0; i < 3; i += 1) {
        dictionary[i] = i;
      }

      bits = 0;
      maxpower = Math.pow(2, 2);
      power = 1;
      while (power !== maxpower) {
        resb = data.val & data.position;
        data.position >>= 1;
        if (data.position === 0) {
          data.position = resetValue;
          data.val = getNextValue(data.index++);
        }
        bits |= (resb > 0 ? 1 : 0) * power;
        power <<= 1;
      }

      switch ((next = bits)) {
        case 0:
          bits = 0;
          maxpower = Math.pow(2, 8);
          power = 1;
          while (power !== maxpower) {
            resb = data.val & data.position;
            data.position >>= 1;
            if (data.position === 0) {
              data.position = resetValue;
              data.val = getNextValue(data.index++);
            }
            bits |= (resb > 0 ? 1 : 0) * power;
            power <<= 1;
          }
          c = f(bits);
          break;
        case 1:
          bits = 0;
          maxpower = Math.pow(2, 16);
          power = 1;
          while (power !== maxpower) {
            resb = data.val & data.position;
            data.position >>= 1;
            if (data.position === 0) {
              data.position = resetValue;
              data.val = getNextValue(data.index++);
            }
            bits |= (resb > 0 ? 1 : 0) * power;
            power <<= 1;
          }
          c = f(bits);
          break;
        case 2:
          return "";
      }
      dictionary[3] = c;
      w = c;
      result.push(c);
      while (true) {
        if (data.index > length) {
          return "";
        }
        bits = 0;
        maxpower = Math.pow(2, numBits);
        power = 1;
        while (power !== maxpower) {
          resb = data.val & data.position;
          data.position >>= 1;
          if (data.position === 0) {
            data.position = resetValue;
            data.val = getNextValue(data.index++);
          }
          bits |= (resb > 0 ? 1 : 0) * power;
          power <<= 1;
        }
        switch ((c = bits)) {
          case 0:
            bits = 0;
            maxpower = Math.pow(2, 8);
            power = 1;
            while (power !== maxpower) {
              resb = data.val & data.position;
              data.position >>= 1;
              if (data.position === 0) {
                data.position = resetValue;
                data.val = getNextValue(data.index++);
              }
              bits |= (resb > 0 ? 1 : 0) * power;
              power <<= 1;
            }
            dictionary[dictSize++] = f(bits);
            c = dictSize - 1;
            enlargeIn--;
            break;
          case 1:
            bits = 0;
            maxpower = Math.pow(2, 16);
            power = 1;
            while (power !== maxpower) {
              resb = data.val & data.position;
              data.position >>= 1;
              if (data.position === 0) {
                data.position = resetValue;
                data.val = getNextValue(data.index++);
              }
              bits |= (resb > 0 ? 1 : 0) * power;
              power <<= 1;
            }
            dictionary[dictSize++] = f(bits);
            c = dictSize - 1;
            enlargeIn--;
            break;
          case 2:
            return result.join("");
        }

        if (enlargeIn === 0) {
          enlargeIn = Math.pow(2, numBits);
          numBits++;
        }

        if (dictionary[c]) {
          entry = dictionary[c];
        } else if (c === dictSize) {
          entry = w + w.charAt(0);
        } else {
          return null;
        }
        totalChars += entry.length;
        if (totalChars > MAX_DECOMPRESSED_CHARS) {
          return null;
        }
        result.push(entry);
        dictionary[dictSize++] = w + entry.charAt(0);
        enlargeIn--;
        w = entry;

        if (enlargeIn === 0) {
          enlargeIn = Math.pow(2, numBits);
          numBits++;
        }
      }
    }

    return {
      compressToEncodedURIComponent: function (input) {
        if (input == null) return "";
        return _compress(input, 6, function (a) {
          return keyStrUriSafe.charAt(a);
        });
      },
      decompressFromEncodedURIComponent: function (input) {
        if (input == null) return "";
        if (input === "") return null;
        input = input.replace(/ /g, "+");
        return _decompress(input.length, 32, function (index) {
          return getBaseValue(keyStrUriSafe, input.charAt(index));
        });
      },
    };
  })();

  /* -----------------------------------------------------------------------
   * Textos i18n (ES / EN)
   * --------------------------------------------------------------------- */
  var I18N = {
    es: {
      back: "Volver a la landing",
      badge_hash: "🔒 Lista en el enlace (#hash · sin servidor)",
      badge_src: "🌐 Lista externa JSON",
      badge_demo: "✨ Lista de ejemplo",
      demo_notice:
        "Estás viendo una lista de ejemplo. Comparte cualquier lista desde GastroMap para abrirla aquí al instante.",
      demo_hash_btn: "Probar enlace #hash",
      copy_link: "Copiar enlace",
      route_maps: "🗺️ Abrir ruta en Google Maps",
      copied: "¡Enlace copiado!",
      search_placeholder: "Buscar por nombre, ciudad, nota o plato…",
      open_maps: "Abrir en Google Maps ↗",
      open_app: "Abrir / Importar en la app",
      download_app: "Descargar GastroMap",
      funnel_text: "Guarda esta lista offline y vota platos en GastroMap",
      count_one: "1 sitio",
      count_many: "{n} sitios",
      empty_filtered: "No hay paradas que coincidan con tu búsqueda.",
      empty_list: "Esta lista no contiene establecimientos válidos.",
      err_hash:
        "No se pudo leer la lista comprimida del enlace. Comprueba que la URL esté completa.",
      err_src_proto: "Por seguridad, solo se permiten enlaces JSON externos con https://.",
      err_src_fetch: "No se pudo descargar el archivo JSON externo (revisa CORS o la URL).",
      default_title: "Lista compartida en GastroMap",
      guide_title: "Carga o comparte tu propia lista",
      guide_subtitle:
        "Pega el enlace público https:// a un archivo .json o .gastromap (por ejemplo un GitHub Gist raw) para generar su vista interactiva al instante.",
      src_submit: "Cargar lista",
      src_placeholder: "https://gist.githubusercontent.com/.../mi-lista.gastromap",
      step1_title: "1. Exporta desde GastroMap",
      step1_desc:
        "En Mis listas o en una guía pública, pulsa «Exportar .gastromap» o «Enlace sin servidor».",
      step2_title: "2. Súbela (si es larga)",
      step2_desc:
        "Para listas de muchos sitios, súbela a un GitHub Gist o a tu web y pega arriba el enlace raw con https://.",
      step3_title: "3. Comparte la URL",
      step3_desc:
        "Copia el enlace generado: cualquiera podrá ver el mapa y las paradas sin instalar nada ni crear cuenta.",
      drop_title: "Arrastra aquí un archivo .gastromap o .json",
      drop_sub:
        "O pulsa para seleccionarlo desde tu dispositivo (se abre al instante y genera un enlace #hash sin subir nada)",
      err_file_invalid:
        "El archivo no tiene un formato válido de GastroMap (.gastromap o .json).",
    },
    en: {
      back: "Back to landing",
      badge_hash: "🔒 Link-embedded list (#hash · zero server)",
      badge_src: "🌐 External JSON list",
      badge_demo: "✨ Sample list",
      demo_notice:
        "You are viewing a sample list. Share any list from GastroMap to open it here instantly.",
      demo_hash_btn: "Try #hash link",
      copy_link: "Copy link",
      route_maps: "🗺️ Open route in Google Maps",
      copied: "Link copied!",
      search_placeholder: "Search by name, city, note or dish…",
      open_maps: "Open in Google Maps ↗",
      open_app: "Open / Import in app",
      download_app: "Download GastroMap",
      funnel_text: "Save this list offline and vote dishes in GastroMap",
      count_one: "1 place",
      count_many: "{n} places",
      empty_filtered: "No stops match your search.",
      empty_list: "This list contains no valid places.",
      err_hash: "Could not decode the compressed list from the link. Verify the URL is complete.",
      err_src_proto: "For security, only external JSON URLs using https:// are allowed.",
      err_src_fetch: "Could not fetch the external JSON file (check CORS or URL).",
      default_title: "Shared list on GastroMap",
      guide_title: "Load or share your own list",
      guide_subtitle:
        "Paste a public https:// URL to a .json or .gastromap file (for example a raw GitHub Gist) to render its interactive map right away.",
      src_submit: "Load list",
      src_placeholder: "https://gist.githubusercontent.com/.../my-list.gastromap",
      step1_title: "1. Export from GastroMap",
      step1_desc:
        "From My Lists or a public guide, tap «Export .gastromap» or «Serverless link».",
      step2_title: "2. Host it (for large lists)",
      step2_desc:
        "For longer lists, upload the file to a GitHub Gist or your website and paste its https:// raw URL above.",
      step3_title: "3. Share the link",
      step3_desc:
        "Copy the resulting URL: anyone can explore the map and stops with zero sign-up or installation.",
      drop_title: "Drop a .gastromap or .json file here",
      drop_sub:
        "Or click to pick one from your device (opens instantly and generates a #hash link without uploading anything)",
      err_file_invalid:
        "This file is not a valid GastroMap list (.gastromap or .json).",
    },
  };

  var DEMO_LIST = {
    title: "Tapas imprescindibles en Granada",
    author: "@gastromap_demo",
    description:
      "Ruta clásica para tapear y probar platos estrella en el centro de Granada sin complicaciones.",
    places: [
      {
        name: "Bodegas Castañeda",
        address: "C. Almireceros, 1-3, 18010",
        city: "Granada",
        priceRange: "< 20 €",
        latitude: 37.1766,
        longitude: -3.5974,
        note: "Clásico absoluto para vermut y tablas junto a Plaza Nueva.",
        tags: ["tapas", "barra", "tradicional"],
        dishes: ["Vermut de grifo", "Tabla caliente"],
      },
      {
        name: "Bar Los Diamantes",
        address: "C. Navas, 28, 18009",
        city: "Granada",
        priceRange: "< 20 €",
        latitude: 37.1744,
        longitude: -3.5986,
        note: "Ideal para ir pronto si quieres sitio cómodo en barra.",
        tags: ["pescado", "tapas"],
        dishes: ["Fritura variada", "Berenjenas con miel"],
      },
      {
        name: "La Tana",
        address: "Pl. Virgen del Rosario, 3, 18009",
        city: "Granada",
        priceRange: "20-30 €",
        latitude: 37.1731,
        longitude: -3.5955,
        note: "Selección brutal de vinos por copas y raciones para compartir.",
        tags: ["vinos", "quesos"],
        dishes: ["Tomate aliñado", "Tabla de quesos"],
      },
      {
        name: "Heladería Los Italianos",
        address: "Gran Vía de Colón, 4, 18010",
        city: "Granada",
        priceRange: "< 20 €",
        latitude: 37.1773,
        longitude: -3.5991,
        note: "Broche perfecto al final de la ruta por Gran Vía.",
        tags: ["postre", "helado"],
        dishes: ["Cassata"],
      },
    ],
  };

  var langParam = new URLSearchParams(window.location.search).get("lang");
  var savedLandingLang = null;
  try {
    savedLandingLang = localStorage.getItem("gastromap_landing_lang");
  } catch (e) {
    /* Silencioso */
  }
  var lang =
    langParam === "en" || langParam === "es"
      ? langParam
      : savedLandingLang === "en"
        ? "en"
        : "es";
  var currentData = null;
  var currentMode = "demo";
  var map = null;
  var tileLayer = null;
  var markersByIdx = [];
  var activeIdx = -1;

  function t(key, vars) {
    var dict = I18N[lang] || I18N.es;
    var out = dict[key] || I18N.es[key] || key;
    if (vars) {
      Object.keys(vars).forEach(function (k) {
        out = out.replace("{" + k + "}", String(vars[k]));
      });
    }
    return out;
  }

  function safeHttpUrl(raw) {
    if (typeof raw !== "string") return null;
    var trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      var u = new URL(trimmed);
      if (u.protocol === "https:" || u.protocol === "http:") return u.href;
    } catch (e) {
      /* URL inválida */
    }
    return null;
  }

  function normalizeListPayload(raw) {
    var obj = Array.isArray(raw) ? { places: raw } : raw;
    if (!obj || typeof obj !== "object") return null;
    var rawPlaces = Array.isArray(obj.places)
      ? obj.places
      : Array.isArray(obj.items)
        ? obj.items
        : [];
    var MAX_PLACES = 500;
    var places = rawPlaces
      .slice(0, MAX_PLACES)
      .map(function (p) {
        if (!p || typeof p !== "object") return null;
        var name = String(p.name || "").trim();
        if (!name) return null;
        var lat = p.latitude != null ? Number(p.latitude) : p.lat != null ? Number(p.lat) : null;
        var lng = p.longitude != null ? Number(p.longitude) : p.lng != null ? Number(p.lng) : null;
        var validCoords =
          typeof lat === "number" &&
          typeof lng === "number" &&
          isFinite(lat) &&
          isFinite(lng) &&
          lat >= -90 &&
          lat <= 90 &&
          lng >= -180 &&
          lng <= 180;
        var dishes = Array.isArray(p.dishes)
          ? p.dishes
              .map(function (d) {
                return typeof d === "string" ? d.trim() : String((d && d.name) || "").trim();
              })
              .filter(Boolean)
          : [];
        var occasions = Array.isArray(p.occasions)
          ? p.occasions
              .map(function (oc) {
                return typeof oc === "string" ? oc.trim() : String((oc && oc.name) || "").trim();
              })
              .filter(Boolean)
          : [];
        var tags = Array.isArray(p.tags)
          ? p.tags
              .map(function (tg) {
                return typeof tg === "string" ? tg.trim() : String((tg && tg.name) || "").trim();
              })
              .filter(Boolean)
          : [];
        return {
          name: name,
          city: p.city ? String(p.city).trim() : "",
          address: p.address ? String(p.address).trim() : "",
          priceRange: p.priceRange ? String(p.priceRange).trim() : "",
          dayLabel: p.dayLabel ? String(p.dayLabel).trim() : "",
          note: p.note
            ? String(p.note).trim()
            : p.notes
              ? String(p.notes).trim()
              : p.stopNote
                ? String(p.stopNote).trim()
                : "",
          latitude: validCoords ? lat : null,
          longitude: validCoords ? lng : null,
          googleMapsUrl: safeHttpUrl(p.googleMapsUrl || p.mapsUrl || ""),
          occasions: occasions,
          tags: tags,
          dishes: dishes,
        };
      })
      .filter(Boolean);

    return {
      title: String(obj.title || obj.name || t("default_title")).trim(),
      author: obj.author ? String(obj.author).trim() : "",
      description: obj.description ? String(obj.description).trim() : "",
      places: places,
    };
  }

  function applyTheme(theme) {
    var isDark = theme === "dark";
    if (isDark) {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    var icon = document.getElementById("viewer-theme-icon");
    if (icon) icon.textContent = isDark ? "☀️" : "🌙";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", isDark ? "#0b1120" : "#f8f9ff");
    try {
      localStorage.setItem("gastromap_landing_theme", theme);
    } catch (e) {}
    updateTileLayer();
  }

  function updateTileLayer() {
    if (!map || typeof L === "undefined" || tileLayer) return;
    tileLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
  }

  function ensureMap() {
    if (map || typeof L === "undefined") return;
    map = L.map("viewer-map", { scrollWheelZoom: true }).setView([40.4168, -3.7038], 5);
    updateTileLayer();
  }

  function setActivePlace(idx, shouldFly) {
    activeIdx = idx;
    document.querySelectorAll(".viewer-stop").forEach(function (el) {
      el.classList.toggle("active", Number(el.dataset.idx) === idx);
    });
    markersByIdx.forEach(function (m, i) {
      if (!m) return;
      var el = m.getElement();
      if (el) {
        var dot = el.querySelector(".gm-num-marker");
        if (dot) dot.classList.toggle("active", i === idx);
      }
    });
    var targetMarker = markersByIdx[idx];
    if (targetMarker && shouldFly && map) {
      map.flyTo(targetMarker.getLatLng(), Math.max(map.getZoom(), 15), { duration: 0.45 });
      targetMarker.openPopup();
    }
  }

  function renderMapMarkers(places) {
    ensureMap();
    if (!map || typeof L === "undefined") return;
    markersByIdx.forEach(function (m) {
      if (m) map.removeLayer(m);
    });
    markersByIdx = [];
    var bounds = [];

    places.forEach(function (p, idx) {
      if (p.latitude == null || p.longitude == null) {
        markersByIdx.push(null);
        return;
      }
      var icon = L.divIcon({
        className: "",
        html: '<div class="gm-num-marker">' + (idx + 1) + "</div>",
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      var marker = L.marker([p.latitude, p.longitude], { icon: icon }).addTo(map);
      var popupNode = document.createElement("div");
      var strong = document.createElement("strong");
      strong.textContent = p.name;
      popupNode.appendChild(strong);
      var locParts = [p.address, p.city].filter(Boolean).join(", ");
      if (locParts || p.priceRange) {
        var cityEl = document.createElement("div");
        cityEl.textContent = [locParts, p.priceRange].filter(Boolean).join(" · ");
        cityEl.style.fontSize = "12px";
        cityEl.style.marginTop = "2px";
        popupNode.appendChild(cityEl);
      }
      if (p.note) {
        var noteEl = document.createElement("div");
        noteEl.textContent = p.note;
        noteEl.style.fontSize = "12px";
        noteEl.style.marginTop = "4px";
        noteEl.style.color = "#475569";
        popupNode.appendChild(noteEl);
      }
      marker.bindPopup(popupNode);
      marker.on("click", function () {
        setActivePlace(idx, false);
        var card = document.querySelector('.viewer-stop[data-idx="' + idx + '"]');
        if (card) card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      markersByIdx.push(marker);
      bounds.push([p.latitude, p.longitude]);
    });

    if (bounds.length === 1) {
      map.setView(bounds[0], 15);
    } else if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [44, 44], maxZoom: 16 });
    }
  }

  function renderCards(places, filterText) {
    var container = document.getElementById("viewer-cards");
    if (!container) return;
    container.textContent = "";

    var q = (filterText || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

    var visible = 0;
    places.forEach(function (p, idx) {
      var haystack = [p.name, p.city, p.address, p.note]
        .concat(p.occasions || [], p.tags, p.dishes)
        .join(" ")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      if (q && haystack.indexOf(q) === -1) return;
      visible++;

      var card = document.createElement("article");
      card.className = "viewer-stop" + (idx === activeIdx ? " active" : "");
      card.dataset.idx = String(idx);
      card.addEventListener("click", function (ev) {
        if (ev.target && ev.target.closest("a")) return;
        setActivePlace(idx, true);
      });

      var head = document.createElement("div");
      head.className = "viewer-stop-head";
      var titleWrap = document.createElement("div");
      titleWrap.className = "viewer-stop-title-wrap";
      var num = document.createElement("span");
      num.className = "viewer-stop-num";
      num.textContent = String(idx + 1);
      var title = document.createElement("h2");
      title.className = "viewer-stop-title";
      title.textContent = p.name;
      titleWrap.appendChild(num);
      titleWrap.appendChild(title);
      head.appendChild(titleWrap);
      if (p.priceRange) {
        var price = document.createElement("span");
        price.className = "viewer-price";
        price.textContent = p.priceRange;
        head.appendChild(price);
      }
      card.appendChild(head);

      var metaText = [p.city, p.address].filter(Boolean).join(" · ");
      if (metaText) {
        var meta = document.createElement("p");
        meta.className = "viewer-meta";
        meta.textContent = "📍 " + metaText;
        card.appendChild(meta);
      }

      if (p.note) {
        var note = document.createElement("p");
        note.className = "viewer-note";
        note.textContent = p.note;
        card.appendChild(note);
      }

      if ((p.occasions && p.occasions.length > 0) || p.dishes.length > 0 || p.tags.length > 0) {
        var tagRow = document.createElement("div");
        tagRow.className = "viewer-tags";
        (p.occasions || []).forEach(function (occ) {
          var oc = document.createElement("span");
          oc.className = "viewer-tag cat";
          oc.textContent = occ;
          tagRow.appendChild(oc);
        });
        p.dishes.forEach(function (dish) {
          var dt = document.createElement("span");
          dt.className = "viewer-tag dish";
          dt.textContent = "🍽️ " + dish;
          tagRow.appendChild(dt);
        });
        p.tags.forEach(function (tag) {
          var tg = document.createElement("span");
          tg.className = "viewer-tag";
          tg.textContent = "#" + tag;
          tagRow.appendChild(tg);
        });
        card.appendChild(tagRow);
      }

      var mapsUrl =
        p.googleMapsUrl ||
        (p.latitude != null && p.longitude != null
          ? "https://www.google.com/maps/search/?api=1&query=" + p.latitude + "," + p.longitude
          : "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent([p.name, p.city].filter(Boolean).join(" ")));

      var actions = document.createElement("div");
      actions.className = "viewer-stop-actions";
      var mapsLink = document.createElement("a");
      mapsLink.className = "viewer-link-btn";
      mapsLink.href = mapsUrl;
      mapsLink.target = "_blank";
      mapsLink.rel = "noopener noreferrer";
      mapsLink.textContent = t("open_maps");
      actions.appendChild(mapsLink);
      card.appendChild(actions);

      container.appendChild(card);
    });

    if (visible === 0) {
      var empty = document.createElement("div");
      empty.className = "viewer-empty";
      empty.textContent = places.length === 0 ? t("empty_list") : t("empty_filtered");
      container.appendChild(empty);
    }
  }

  function showNotice(text, isError, showDemoHashBtn) {
    var box = document.getElementById("viewer-notice");
    var label = document.getElementById("viewer-notice-text");
    var btn = document.getElementById("viewer-demo-hash-btn");
    if (!box || !label) return;
    box.hidden = !text;
    box.classList.toggle("error", Boolean(isError));
    label.textContent = text || "";
    if (btn) {
      btn.hidden = !showDemoHashBtn;
      btn.textContent = t("demo_hash_btn");
    }
  }

  function updateStaticLabels() {
    document.documentElement.lang = lang;
    var langLabel = document.getElementById("viewer-lang-label");
    if (langLabel) langLabel.textContent = lang === "es" ? "EN" : "ES";
    var backEl = document.querySelector('[data-i18n="back"]');
    if (backEl) backEl.textContent = t("back");
    var copyBtn = document.getElementById("viewer-copy-link");
    if (copyBtn) copyBtn.textContent = t("copy_link");
    var routeBtn = document.getElementById("viewer-route-link");
    if (routeBtn) routeBtn.textContent = t("route_maps");
    var search = document.getElementById("viewer-search");
    if (search) search.placeholder = t("search_placeholder");
    var openApp = document.getElementById("viewer-open-app");
    if (openApp) openApp.textContent = t("open_app");
    var dlApp = document.getElementById("viewer-download-app");
    if (dlApp) dlApp.textContent = t("download_app");
    var funnel = document.getElementById("viewer-funnel-text");
    if (funnel) funnel.textContent = t("funnel_text");
    var gt = document.getElementById("viewer-guide-title");
    if (gt) gt.textContent = t("guide_title");
    var gs = document.getElementById("viewer-guide-subtitle");
    if (gs) gs.textContent = t("guide_subtitle");
    var srcInput = document.getElementById("viewer-src-input");
    if (srcInput) srcInput.placeholder = t("src_placeholder");
    var srcBtn = document.getElementById("viewer-src-submit");
    if (srcBtn) srcBtn.textContent = t("src_submit");
    var s1t = document.getElementById("viewer-step1-title");
    if (s1t) s1t.textContent = t("step1_title");
    var s1d = document.getElementById("viewer-step1-desc");
    if (s1d) s1d.textContent = t("step1_desc");
    var s2t = document.getElementById("viewer-step2-title");
    if (s2t) s2t.textContent = t("step2_title");
    var s2d = document.getElementById("viewer-step2-desc");
    if (s2d) s2d.textContent = t("step2_desc");
    var s3t = document.getElementById("viewer-step3-title");
    if (s3t) s3t.textContent = t("step3_title");
    var s3d = document.getElementById("viewer-step3-desc");
    if (s3d) s3d.textContent = t("step3_desc");
    var tryHashBtn = document.getElementById("viewer-try-hash-btn");
    if (tryHashBtn) tryHashBtn.textContent = t("demo_hash_btn");
    var dropTitle = document.getElementById("viewer-drop-title");
    if (dropTitle) dropTitle.textContent = t("drop_title");
    var dropSub = document.getElementById("viewer-drop-sub");
    if (dropSub) dropSub.textContent = t("drop_sub");
  }

  function updateFunnelDeepLink() {
    var openApp = document.getElementById("viewer-open-app");
    if (!openApp) return;
    var rawHash = window.location.hash ? window.location.hash.slice(1) : "";
    var cleanHash = rawHash.replace(/^list=/i, "").trim();
    var src = new URLSearchParams(window.location.search).get("src") || "";
    if (cleanHash) {
      openApp.href = "gastromap://import#list=" + encodeURIComponent(cleanHash);
    } else if (src) {
      openApp.href = "gastromap://import?src=" + encodeURIComponent(src);
    } else {
      openApp.href = "gastromap://import";
    }
  }

  function renderAll() {
    updateStaticLabels();
    updateFunnelDeepLink();
    if (!currentData) return;

    var titleEl = document.getElementById("viewer-title");
    var descEl = document.getElementById("viewer-description");
    var authorBadge = document.getElementById("viewer-author-badge");
    var countBadge = document.getElementById("viewer-count-badge");

    if (titleEl) titleEl.textContent = currentData.title || t("default_title");
    document.title = (currentData.title || "GastroMap") + " — GastroMap";
    if (descEl) {
      descEl.textContent = currentData.description || "";
      descEl.hidden = !currentData.description;
    }
    if (authorBadge) {
      authorBadge.textContent = currentData.author ? "👤 " + currentData.author : "";
      authorBadge.hidden = !currentData.author;
    }
    if (countBadge) {
      countBadge.textContent =
        currentData.places.length === 1
          ? t("count_one")
          : t("count_many", { n: currentData.places.length });
    }
    var routeLink = document.getElementById("viewer-route-link");
    if (routeLink) {
      var coords = currentData.places
        .filter(function (p) { return p.latitude != null && p.longitude != null; })
        .slice(0, 10)
        .map(function (p) { return p.latitude + "," + p.longitude; });
      if (coords.length >= 2) {
        var origin = encodeURIComponent(coords[0]);
        var dest = encodeURIComponent(coords[coords.length - 1]);
        var waypoints = coords.slice(1, -1).map(encodeURIComponent).join("%7C");
        routeLink.href =
          "https://www.google.com/maps/dir/?api=1&origin=" +
          origin +
          "&destination=" +
          dest +
          (waypoints ? "&waypoints=" + waypoints : "");
        routeLink.hidden = false;
      } else {
        routeLink.hidden = true;
      }
    }

    var searchEl = document.getElementById("viewer-search");
    renderMapMarkers(currentData.places);
    renderCards(currentData.places, searchEl ? searchEl.value : "");
  }

  function setTutorialMode(isTutorial) {
    var heroEl = document.getElementById("viewer-hero");
    var layoutEl = document.getElementById("viewer-layout");
    var funnelEl = document.getElementById("viewer-funnel-bar");
    var guideEl = document.getElementById("viewer-guide") || document.querySelector(".viewer-guide");
    if (heroEl) heroEl.hidden = isTutorial;
    if (layoutEl) layoutEl.hidden = isTutorial;
    if (funnelEl) funnelEl.hidden = isTutorial;
    if (guideEl) guideEl.hidden = !isTutorial;
    if (isTutorial) {
      document.title = t("guide_title") + " — GastroMap";
    }
  }

  async function loadFromSource() {
    var hash = window.location.hash
      ? window.location.hash.slice(1).trim().replace(/^list=/i, "")
      : "";
    var src = new URLSearchParams(window.location.search).get("src");

    if (hash) {
      setTutorialMode(false);
      try {
        var jsonStr = LZ.decompressFromEncodedURIComponent(hash);
        if (!jsonStr) throw new Error("empty");
        var parsed = JSON.parse(jsonStr);
        var normalized = normalizeListPayload(parsed);
        if (!normalized) throw new Error("invalid");
        currentMode = "hash";
        currentData = normalized;
        showNotice("", false, false);
        renderAll();
        return;
      } catch (e) {
        currentMode = "hash";
        currentData = { title: t("default_title"), author: "", description: "", places: [] };
        showNotice(t("err_hash"), true, false);
        renderAll();
        return;
      }
    }

    if (src) {
      setTutorialMode(false);
      try {
        var u = new URL(src);
        if (u.protocol !== "https:") {
          showNotice(t("err_src_proto"), true, false);
          currentMode = "src";
          currentData = { title: t("default_title"), author: "", description: "", places: [] };
          renderAll();
          return;
        }
        var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        var abortTimer = controller
          ? setTimeout(function () {
              controller.abort();
            }, 12000)
          : null;
        var res;
        try {
          res = await fetch(u.href, {
            cache: "no-store",
            signal: controller ? controller.signal : undefined,
          });
        } finally {
          if (abortTimer) clearTimeout(abortTimer);
        }
        if (!res.ok) throw new Error("http");
        var contentLen = Number(res.headers.get("content-length") || "0");
        if (contentLen > 2 * 1024 * 1024) throw new Error("too_large");
        var rawText = await res.text();
        if (rawText.length > 2 * 1024 * 1024) throw new Error("too_large");
        var data = JSON.parse(rawText);
        var norm = normalizeListPayload(data);
        if (!norm) throw new Error("invalid");
        currentMode = "src";
        currentData = norm;
        showNotice("", false, false);
        renderAll();
        return;
      } catch (e) {
        currentMode = "src";
        currentData = { title: t("default_title"), author: "", description: "", places: [] };
        showNotice(t("err_src_fetch"), true, false);
        renderAll();
        return;
      }
    }

    currentMode = "demo";
    currentData = null;
    showNotice("", false, false);
    updateStaticLabels();
    setTutorialMode(true);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var initTheme =
      document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    applyTheme(initTheme);

    var themeBtn = document.getElementById("viewer-theme-toggle");
    if (themeBtn) {
      themeBtn.addEventListener("click", function () {
        var isDark = document.documentElement.getAttribute("data-theme") === "dark";
        applyTheme(isDark ? "light" : "dark");
      });
    }

    var langBtn = document.getElementById("viewer-lang-toggle");
    if (langBtn) {
      langBtn.addEventListener("click", function () {
        lang = lang === "es" ? "en" : "es";
        try {
          localStorage.setItem("gastromap_landing_lang", lang);
        } catch (e) {
          /* Silencioso */
        }
        if (window.GastroMapLayout && typeof window.GastroMapLayout.apply === "function") {
          window.GastroMapLayout.apply();
        }
        if (currentMode === "demo" && currentData) {
          showNotice(t("demo_notice"), false, true);
        }
        renderAll();
      });
    }

    var searchEl = document.getElementById("viewer-search");
    if (searchEl) {
      searchEl.addEventListener("input", function () {
        if (!currentData) return;
        renderCards(currentData.places, searchEl.value);
        if (map) {
          var q = (searchEl.value || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .trim();
          var visibleBounds = [];
          currentData.places.forEach(function (p, idx) {
            var m = markersByIdx[idx];
            if (!m) return;
            var haystack = [p.name, p.city, p.address, p.note]
              .concat(p.occasions || [], p.tags, p.dishes)
              .join(" ")
              .toLowerCase()
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "");
            var match = !q || haystack.indexOf(q) !== -1;
            if (match) {
              if (!map.hasLayer(m)) m.addTo(map);
              visibleBounds.push([p.latitude, p.longitude]);
            } else if (map.hasLayer(m)) {
              map.removeLayer(m);
            }
          });
          if (visibleBounds.length === 1) {
            map.setView(visibleBounds[0], 15);
          } else if (visibleBounds.length > 1) {
            map.fitBounds(visibleBounds, { padding: [44, 44], maxZoom: 16 });
          }
        }
      });
    }

    var copyBtn = document.getElementById("viewer-copy-link");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        if (!navigator.clipboard || !navigator.clipboard.writeText) return;
        navigator.clipboard
          .writeText(window.location.href)
          .then(function () {
            copyBtn.textContent = t("copied");
            setTimeout(function () {
              copyBtn.textContent = t("copy_link");
            }, 1800);
          })
          .catch(function () {});
      });
    }

    var demoHashBtn = document.getElementById("viewer-demo-hash-btn");
    if (demoHashBtn) {
      demoHashBtn.addEventListener("click", function () {
        var compressed = LZ.compressToEncodedURIComponent(JSON.stringify(DEMO_LIST));
        window.location.hash = compressed;
      });
    }

    var tryHashBtnEl = document.getElementById("viewer-try-hash-btn");
    if (tryHashBtnEl) {
      tryHashBtnEl.addEventListener("click", function () {
        var compressed = LZ.compressToEncodedURIComponent(JSON.stringify(DEMO_LIST));
        window.location.hash = compressed;
      });
    }

    var srcForm = document.getElementById("viewer-src-form");
    var srcInputEl = document.getElementById("viewer-src-input");
    var srcErrorEl = document.getElementById("viewer-src-error");
    if (srcForm && srcInputEl) {
      var existingSrc = new URLSearchParams(window.location.search).get("src");
      if (existingSrc) srcInputEl.value = existingSrc;

      srcForm.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var raw = (srcInputEl.value || "").trim();
        var valid = safeHttpUrl(raw);
        if (!valid || !/^https:\/\//i.test(valid)) {
          if (srcErrorEl) {
            srcErrorEl.textContent = t("err_src_proto");
            srcErrorEl.hidden = false;
          }
          return;
        }
        if (srcErrorEl) {
          srcErrorEl.hidden = true;
          srcErrorEl.textContent = "";
        }
        var target = new URL(window.location.href);
        target.hash = "";
        target.searchParams.set("src", valid);
        window.history.pushState({}, "", target.toString());
        void loadFromSource();
      });
    }

    var dropzone = document.getElementById("viewer-dropzone");
    var fileInput = document.getElementById("viewer-file-input");

    function handleLocalFile(file) {
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        if (srcErrorEl) {
          srcErrorEl.textContent = t("err_file_invalid");
          srcErrorEl.hidden = false;
        }
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result || ""));
          var normalized = normalizeListPayload(parsed);
          if (!normalized || normalized.places.length === 0) {
            throw new Error("empty");
          }
          if (srcErrorEl) {
            srcErrorEl.hidden = true;
            srcErrorEl.textContent = "";
          }
          var compressed = LZ.compressToEncodedURIComponent(JSON.stringify(normalized));
          if (compressed.length <= 12000) {
            window.history.replaceState({}, "", window.location.pathname + "#" + compressed);
            void loadFromSource();
          } else {
            currentData = normalized;
            currentMode = "hash";
            showNotice("", false, false);
            renderAll();
          }
        } catch (err) {
          if (srcErrorEl) {
            srcErrorEl.textContent = t("err_file_invalid");
            srcErrorEl.hidden = false;
          }
        }
      };
      reader.readAsText(file);
    }

    if (fileInput) {
      fileInput.addEventListener("change", function () {
        var f = fileInput.files && fileInput.files[0];
        handleLocalFile(f);
        fileInput.value = "";
      });
    }

    if (dropzone) {
      ["dragenter", "dragover"].forEach(function (evtName) {
        dropzone.addEventListener(evtName, function (ev) {
          ev.preventDefault();
          dropzone.classList.add("is-dragover");
        });
      });
      ["dragleave", "drop"].forEach(function (evtName) {
        dropzone.addEventListener(evtName, function (ev) {
          ev.preventDefault();
          dropzone.classList.remove("is-dragover");
        });
      });
      dropzone.addEventListener("drop", function (ev) {
        var dt = ev.dataTransfer;
        var f = dt && dt.files && dt.files[0];
        handleLocalFile(f);
      });
    }

    window.addEventListener("hashchange", function () {
      void loadFromSource();
    });
    window.addEventListener("popstate", function () {
      void loadFromSource();
    });

    void loadFromSource();
  });
})();
