(function () {
  var MODE_KEY = "gastromap_runtime_mode";
  var SERVER_KEY = "gastromap_server_url";
  var PLACES_KEY = "gastromap_local_places";

  var selectorEl = document.getElementById("mode-selector");
  var workspaceEl = document.getElementById("local-workspace");
  var switchModeBtn = document.getElementById("switch-mode-btn");
  var subtitleEl = document.getElementById("mode-subtitle");
  var serverForm = document.getElementById("server-form");
  var serverInput = document.getElementById("server-url-input");
  var serverError = document.getElementById("server-error");
  var startLocalBtn = document.getElementById("start-local-btn");
  var addPlaceForm = document.getElementById("add-place-form");

  var searchInput = document.getElementById("search-local");
  var filterStatusEl = document.getElementById("filter-status");
  var filterPriceEl = document.getElementById("filter-price");
  var filterCityEl = document.getElementById("filter-city");
  var filterFavBtn = document.getElementById("filter-fav");
  var nearMeBtn = document.getElementById("near-me-btn");
  var nearMeRadiusEl = document.getElementById("near-me-radius");
  var rouletteBtn = document.getElementById("roulette-btn");
  var resultsCountEl = document.getElementById("results-count");
  var statusBannerEl = document.getElementById("status-banner");

  var viewListBtn = document.getElementById("view-list-btn");
  var viewMapBtn = document.getElementById("view-map-btn");
  var mapWrapEl = document.getElementById("local-map-wrap");
  var mapEl = document.getElementById("local-map");
  var mapEmptyHintEl = document.getElementById("map-empty-hint");
  var placesListEl = document.getElementById("places-list");

  var exportJsonBtn = document.getElementById("export-json-btn");
  var importJsonInput = document.getElementById("import-json-input");
  var migrateServerBtn = document.getElementById("migrate-server-btn");

  var currentView = "list";
  var onlyFavorites = false;
  var nearMeCoords = null;
  var leafletMap = null;
  var leafletLayer = null;

  function secureRandomIndex(length) {
    var buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return buf[0] % length;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    var toRad = function (deg) {
      return (deg * Math.PI) / 180;
    };
    var R = 6371;
    var dLat = toRad(lat2 - lat1);
    var dLng = toRad(lng2 - lng1);
    var a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function parseCoordsOrUrl(raw) {
    var text = (raw || "").trim();
    if (!text) return { lat: null, lng: null, googleMapsUrl: null };

    var urlMatch = text.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    var qMatch = text.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
    var rawMatch = text.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    var match = urlMatch || qMatch || rawMatch;
    var lat = match ? parseFloat(match[1]) : null;
    var lng = match ? parseFloat(match[2]) : null;
    var validCoords =
      lat !== null &&
      lng !== null &&
      lat >= -90 &&
      lat <= 90 &&
      lng >= -180 &&
      lng <= 180;

    return {
      lat: validCoords ? lat : null,
      lng: validCoords ? lng : null,
      googleMapsUrl: /^https?:\/\//i.test(text) ? text : null,
    };
  }

  function loadPlaces() {
    try {
      var raw = localStorage.getItem(PLACES_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function savePlaces(items) {
    localStorage.setItem(PLACES_KEY, JSON.stringify(items));
  }

  function normalizeUrl(raw) {
    var trimmed = (raw || "").trim();
    if (!trimmed) return null;
    var hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed);
    var candidate = hasScheme ? trimmed : "https://" + trimmed;
    try {
      var parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return parsed.origin + parsed.pathname.replace(/\/+$/, "");
    } catch (_) {
      return null;
    }
  }

  function showBanner(msg) {
    statusBannerEl.textContent = msg;
    statusBannerEl.hidden = !msg;
  }

  function refreshCityOptions(allPlaces) {
    var prev = filterCityEl.value;
    var cities = [];
    allPlaces.forEach(function (p) {
      if (p.city && cities.indexOf(p.city) === -1) {
        cities.push(p.city);
      }
    });
    cities.sort();
    while (filterCityEl.options.length > 1) {
      filterCityEl.remove(1);
    }
    cities.forEach(function (city) {
      var opt = document.createElement("option");
      opt.value = city;
      opt.textContent = city;
      filterCityEl.appendChild(opt);
    });
    filterCityEl.value = cities.indexOf(prev) !== -1 ? prev : "all";
  }

  function getFilteredPlaces() {
    var all = loadPlaces();
    refreshCityOptions(all);

    var query = (searchInput.value || "").trim().toLowerCase();
    var statusFilter = filterStatusEl.value;
    var priceFilter = filterPriceEl.value;
    var cityFilter = filterCityEl.value;
    var radiusKm = parseFloat(nearMeRadiusEl.value || "5");

    var filtered = all
      .map(function (p) {
        var copy = Object.assign({}, p);
        if (
          nearMeCoords &&
          typeof p.lat === "number" &&
          typeof p.lng === "number" &&
          (p.lat !== 0 || p.lng !== 0)
        ) {
          copy.distanceKm = haversineKm(nearMeCoords.lat, nearMeCoords.lng, p.lat, p.lng);
        }
        return copy;
      })
      .filter(function (p) {
        if (statusFilter !== "all" && p.status !== statusFilter) return false;
        if (priceFilter !== "all" && p.priceRange !== priceFilter) return false;
        if (cityFilter !== "all" && p.city !== cityFilter) return false;
        if (onlyFavorites && !p.isFavorite) return false;
        if (nearMeCoords && (typeof p.distanceKm !== "number" || p.distanceKm > radiusKm)) {
          return false;
        }
        if (query) {
          var haystack = [
            p.name || "",
            p.city || "",
            p.address || "",
            (p.tags || []).join(" "),
          ]
            .join(" ")
            .toLowerCase();
          if (haystack.indexOf(query) === -1) return false;
        }
        return true;
      });

    if (nearMeCoords) {
      filtered.sort(function (a, b) {
        return (a.distanceKm || 0) - (b.distanceKm || 0);
      });
    }
    return filtered;
  }

  function renderMap(items) {
    if (currentView !== "map") {
      mapWrapEl.hidden = true;
      return;
    }
    mapWrapEl.hidden = false;

    var mappable = items.filter(function (p) {
      return typeof p.lat === "number" && typeof p.lng === "number" && (p.lat !== 0 || p.lng !== 0);
    });
    mapEmptyHintEl.hidden = mappable.length > 0;

    if (typeof window.L === "undefined") {
      mapEmptyHintEl.hidden = false;
      mapEmptyHintEl.textContent = "Mapa Leaflet no disponible sin conexión inicial de teselas.";
      return;
    }

    if (!leafletMap) {
      leafletMap = window.L.map(mapEl).setView([40.4168, -3.7038], 6);
      window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap",
      }).addTo(leafletMap);
      leafletLayer = window.L.layerGroup().addTo(leafletMap);
    }

    leafletLayer.clearLayers();
    var bounds = [];
    mappable.forEach(function (place) {
      var color = place.status === "visited" ? "#ea580c" : "#0284c7";
      var marker = window.L.circleMarker([place.lat, place.lng], {
        radius: 8,
        fillColor: color,
        color: "#ffffff",
        weight: 2,
        fillOpacity: 0.95,
      });
      var popupEl = document.createElement("div");
      var strong = document.createElement("strong");
      strong.textContent = place.name;
      var meta = document.createElement("div");
      meta.textContent = [place.city, place.priceRange].filter(Boolean).join(" · ");
      popupEl.appendChild(strong);
      popupEl.appendChild(meta);
      marker.bindPopup(popupEl);
      marker.addTo(leafletLayer);
      bounds.push([place.lat, place.lng]);
    });

    if (bounds.length > 0) {
      leafletMap.fitBounds(bounds, { padding: [24, 24], maxZoom: 15 });
    }
    setTimeout(function () {
      leafletMap.invalidateSize();
    }, 60);
  }

  function updatePlace(placeId, mutator) {
    var items = loadPlaces().map(function (p) {
      if (p.id !== placeId) return p;
      return mutator(Object.assign({}, p, { updatedAt: new Date().toISOString() }));
    });
    savePlaces(items);
    render();
  }

  function renderList(items) {
    placesListEl.hidden = currentView !== "list";
    while (placesListEl.firstChild) {
      placesListEl.removeChild(placesListEl.firstChild);
    }

    if (items.length === 0) {
      var empty = document.createElement("li");
      empty.className = "place-item";
      empty.textContent = "No hay sitios que coincidan con los filtros actuales.";
      placesListEl.appendChild(empty);
      return;
    }

    items.forEach(function (place) {
      var li = document.createElement("li");
      li.className = "place-item";

      var head = document.createElement("div");
      head.className = "place-head";

      var info = document.createElement("div");
      var title = document.createElement("strong");
      title.textContent = (place.isFavorite ? "♥ " : "") + place.name;
      var meta = document.createElement("div");
      meta.className = "place-meta";
      var distLabel =
        typeof place.distanceKm === "number" ? place.distanceKm.toFixed(1) + " km" : "";
      meta.textContent = [
        place.city || "Sin ciudad",
        place.address || "",
        place.priceRange || "",
        place.status === "visited" ? "Ya he ido" : "Quiero ir",
        distLabel,
        (place.tags || []).join(" "),
      ]
        .filter(Boolean)
        .join(" · ");
      info.appendChild(title);
      info.appendChild(meta);

      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-ghost btn-mini";
      delBtn.textContent = "Borrar";
      delBtn.addEventListener("click", function () {
        savePlaces(
          loadPlaces().filter(function (entry) {
            return entry.id !== place.id;
          })
        );
        render();
      });

      head.appendChild(info);
      head.appendChild(delBtn);

      var actions = document.createElement("div");
      actions.className = "place-actions";

      var toggleStatusBtn = document.createElement("button");
      toggleStatusBtn.type = "button";
      toggleStatusBtn.className = "btn-ghost btn-mini";
      toggleStatusBtn.textContent =
        place.status === "visited" ? "Pasar a pendiente" : "Marcar visitado";
      toggleStatusBtn.addEventListener("click", function () {
        updatePlace(place.id, function (p) {
          p.status = p.status === "visited" ? "pending" : "visited";
          return p;
        });
      });

      var toggleFavBtn = document.createElement("button");
      toggleFavBtn.type = "button";
      toggleFavBtn.className =
        "btn-ghost btn-mini" + (place.isFavorite ? " active-pill" : "");
      toggleFavBtn.textContent = place.isFavorite ? "♥ Favorito" : "♡ Favorito";
      toggleFavBtn.addEventListener("click", function () {
        updatePlace(place.id, function (p) {
          p.isFavorite = !p.isFavorite;
          return p;
        });
      });

      actions.appendChild(toggleStatusBtn);
      actions.appendChild(toggleFavBtn);

      if (
        (typeof place.lat === "number" && typeof place.lng === "number" && (place.lat !== 0 || place.lng !== 0)) ||
        place.googleMapsUrl
      ) {
        var mapsLink = document.createElement("a");
        mapsLink.className = "btn-ghost btn-mini";
        mapsLink.target = "_blank";
        mapsLink.rel = "noopener noreferrer";
        mapsLink.textContent = "Cómo llegar";
        mapsLink.href =
          place.googleMapsUrl ||
          "https://www.google.com/maps/search/?api=1&query=" +
            encodeURIComponent(place.lat + "," + place.lng);
        actions.appendChild(mapsLink);
      }

      li.appendChild(head);
      li.appendChild(actions);
      placesListEl.appendChild(li);
    });
  }

  function render() {
    var items = getFilteredPlaces();
    resultsCountEl.textContent = items.length + (items.length === 1 ? " sitio" : " sitios");
    renderList(items);
    renderMap(items);
  }

  function showLocalWorkspace() {
    selectorEl.hidden = true;
    workspaceEl.hidden = false;
    switchModeBtn.hidden = false;
    subtitleEl.textContent = "Modo Local · Mapa Personal";
    render();
  }

  function showModeSelector() {
    selectorEl.hidden = false;
    workspaceEl.hidden = true;
    switchModeBtn.hidden = true;
    subtitleEl.textContent = "Modo Dual Android";
  }

  function buildImportCompatiblePayload() {
    return loadPlaces().map(function (p) {
      return {
        name: p.name,
        city: p.city || null,
        address: p.address || null,
        latitude: p.lat || null,
        longitude: p.lng || null,
        priceRange: p.priceRange || undefined,
        googleMapsUrl: p.googleMapsUrl || null,
        notes: p.privateNotes || null,
        tags: p.tags || [],
        personalStatus: p.status || "pending",
      };
    });
  }

  startLocalBtn.addEventListener("click", function () {
    localStorage.setItem(MODE_KEY, "local");
    showLocalWorkspace();
  });

  switchModeBtn.addEventListener("click", function () {
    localStorage.removeItem(MODE_KEY);
    showModeSelector();
  });

  viewListBtn.addEventListener("click", function () {
    currentView = "list";
    viewListBtn.classList.add("active");
    viewMapBtn.classList.remove("active");
    render();
  });

  viewMapBtn.addEventListener("click", function () {
    currentView = "map";
    viewMapBtn.classList.add("active");
    viewListBtn.classList.remove("active");
    render();
  });

  filterFavBtn.addEventListener("click", function () {
    onlyFavorites = !onlyFavorites;
    filterFavBtn.setAttribute("aria-pressed", String(onlyFavorites));
    filterFavBtn.classList.toggle("active-pill", onlyFavorites);
    render();
  });

  nearMeBtn.addEventListener("click", function () {
    if (nearMeCoords) {
      nearMeCoords = null;
      nearMeBtn.setAttribute("aria-pressed", "false");
      nearMeBtn.classList.remove("active-pill");
      nearMeRadiusEl.hidden = true;
      render();
      return;
    }
    if (!navigator.geolocation) {
      showBanner("Geolocalización no disponible en este dispositivo.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        nearMeCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        nearMeBtn.setAttribute("aria-pressed", "true");
        nearMeBtn.classList.add("active-pill");
        nearMeRadiusEl.hidden = false;
        showBanner("");
        render();
      },
      function () {
        showBanner("Activa el permiso de ubicación para usar Cerca de mí.");
      }
    );
  });

  [searchInput, filterStatusEl, filterPriceEl, filterCityEl, nearMeRadiusEl].forEach(
    function (el) {
      el.addEventListener("input", render);
      el.addEventListener("change", render);
    }
  );

  serverForm.addEventListener("submit", function (event) {
    event.preventDefault();
    serverError.hidden = true;
    var url = normalizeUrl(serverInput.value);
    if (!url) {
      serverError.textContent = "Introduce una URL válida (http:// o https://).";
      serverError.hidden = false;
      return;
    }

    fetch(url + "/api/health")
      .then(function (res) {
        if (!res.ok) throw new Error("health");
        localStorage.setItem(MODE_KEY, "server");
        localStorage.setItem(SERVER_KEY, url);
        window.location.href = url;
      })
      .catch(function () {
        serverError.textContent = "No se pudo conectar con /api/health en ese servidor.";
        serverError.hidden = false;
      });
  });

  addPlaceForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var nameEl = document.getElementById("place-name");
    var cityEl = document.getElementById("place-city");
    var addressEl = document.getElementById("place-address");
    var coordsOrUrlEl = document.getElementById("place-coords-or-url");
    var priceEl = document.getElementById("place-price");
    var statusEl = document.getElementById("place-status");
    var tagsEl = document.getElementById("place-tags");

    var name = (nameEl.value || "").trim();
    if (!name) return;

    var parsedGeo = parseCoordsOrUrl(coordsOrUrlEl.value);
    var parsedTags = (tagsEl.value || "")
      .split(",")
      .map(function (tag) {
        return tag.trim().replace(/^#/, "");
      })
      .filter(Boolean);

    var now = new Date().toISOString();
    var items = loadPlaces();
    items.unshift({
      id: window.crypto.randomUUID(),
      name: name,
      city: (cityEl.value || "").trim() || null,
      address: (addressEl.value || "").trim() || null,
      lat: parsedGeo.lat !== null ? parsedGeo.lat : 0,
      lng: parsedGeo.lng !== null ? parsedGeo.lng : 0,
      googleMapsUrl: parsedGeo.googleMapsUrl,
      priceRange: priceEl.value,
      status: statusEl.value,
      isFavorite: false,
      tags: parsedTags,
      createdAt: now,
      updatedAt: now,
    });
    savePlaces(items);
    nameEl.value = "";
    cityEl.value = "";
    addressEl.value = "";
    coordsOrUrlEl.value = "";
    tagsEl.value = "";
    render();
  });

  rouletteBtn.addEventListener("click", function () {
    var items = getFilteredPlaces();
    if (items.length === 0) {
      showBanner("No hay sitios filtrados para lanzar la ruleta.");
      return;
    }
    var winner = items[secureRandomIndex(items.length)];
    showBanner("🎲 Elegido: " + winner.name + (winner.city ? " (" + winner.city + ")" : ""));
  });

  exportJsonBtn.addEventListener("click", function () {
    var payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      source: "android-local",
      places: buildImportCompatiblePayload(),
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "gastromap-local-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  importJsonInput.addEventListener("change", function (event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || "{}"));
        var list = Array.isArray(parsed) ? parsed : parsed.places;
        if (!Array.isArray(list)) throw new Error("invalid");
        var current = loadPlaces();
        var now = new Date().toISOString();
        var added = 0;
        list.forEach(function (entry) {
          if (!entry || !entry.name) return;
          current.push({
            id: entry.id || window.crypto.randomUUID(),
            name: String(entry.name),
            city: entry.city || null,
            address: entry.address || null,
            lat: Number(entry.latitude ?? entry.lat ?? 0) || 0,
            lng: Number(entry.longitude ?? entry.lng ?? 0) || 0,
            googleMapsUrl: entry.googleMapsUrl || null,
            priceRange: entry.priceRange || "< 20 €",
            status: entry.personalStatus || entry.status || "pending",
            isFavorite: Boolean(entry.isFavorite),
            tags: Array.isArray(entry.tags) ? entry.tags : [],
            createdAt: entry.createdAt || now,
            updatedAt: now,
          });
          added += 1;
        });
        savePlaces(current);
        showBanner("✓ Importados " + added + " sitios al mapa local.");
        render();
      } catch (_) {
        showBanner("El archivo JSON no tiene un formato válido de GastroMap.");
      }
    };
    reader.readAsText(file);
  });

  migrateServerBtn.addEventListener("click", function () {
    var rawUrl = window.prompt(
      "Introduce la URL de tu servidor GastroMap:",
      localStorage.getItem(SERVER_KEY) || "https://demo.gastromap.duckdns.org"
    );
    var url = normalizeUrl(rawUrl || "");
    if (!url) {
      showBanner("URL de servidor no válida.");
      return;
    }
    var payload = JSON.stringify(buildImportCompatiblePayload(), null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).catch(function () {});
    }
    fetch(url + "/api/health")
      .then(function (res) {
        if (!res.ok) throw new Error("health");
        localStorage.setItem(SERVER_KEY, url);
        showBanner("✓ Servidor verificado. Copia JSON lista; abriendo servidor para importar...");
        setTimeout(function () {
          window.location.href = url;
        }, 900);
      })
      .catch(function () {
        showBanner("No se pudo alcanzar /api/health en " + url);
      });
  });

  var savedMode = localStorage.getItem(MODE_KEY);
  var savedServer = localStorage.getItem(SERVER_KEY);
  if (savedMode === "local") {
    showLocalWorkspace();
  } else if (savedMode === "server" && savedServer) {
    serverInput.value = savedServer;
  }

  var adFreeOpenBtn = document.getElementById("adfree-open-btn");
  var adFreeModal = document.getElementById("adfree-modal");
  var adFreeCloseBtn = document.getElementById("adfree-close-btn");
  var adFreeStatusText = document.getElementById("adfree-status-text");
  var adFreePlansEl = document.getElementById("adfree-plans");
  var adFreeRestoreBtn = document.getElementById("adfree-restore-btn");

  function syncMonetizationUi() {
    if (!window.GastroMapMonetization) return;
    var mState = window.GastroMapMonetization.getState();
    adFreeOpenBtn.hidden = !mState.isNative;
    if (mState.isAdFree) {
      adFreeOpenBtn.textContent = "✓ Sin anuncios";
      adFreeStatusText.textContent = "✓ Tienes activa la experiencia sin anuncios en este dispositivo.";
      adFreePlansEl.hidden = true;
    } else {
      adFreeOpenBtn.textContent = "✨ Sin anuncios";
      adFreeStatusText.textContent = "Elimina los banners en Android y apoya el desarrollo de GastroMap.";
      adFreePlansEl.hidden = false;
    }
  }

  if (adFreeOpenBtn && adFreeModal) {
    adFreeOpenBtn.addEventListener("click", function () {
      syncMonetizationUi();
      adFreeModal.hidden = false;
    });
    adFreeCloseBtn.addEventListener("click", function () {
      adFreeModal.hidden = true;
    });
    adFreePlansEl.querySelectorAll("[data-plan]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var planId = btn.getAttribute("data-plan");
        window.GastroMapMonetization.purchasePlan(planId).then(function (res) {
          syncMonetizationUi();
          if (res && res.ok) {
            adFreeModal.hidden = true;
            showBanner("✓ Anuncios desactivados. ¡Gracias por apoyar GastroMap!");
          } else {
            showBanner("Disponible únicamente en la app Android de Google Play.");
          }
        });
      });
    });
    adFreeRestoreBtn.addEventListener("click", function () {
      window.GastroMapMonetization.restorePurchases().then(function (res) {
        syncMonetizationUi();
        if (res && res.restored) {
          adFreeModal.hidden = true;
          showBanner("✓ Compras restauradas correctamente.");
        } else {
          showBanner("No se encontraron suscripciones activas en esta cuenta.");
        }
      });
    });
  }

  if (window.GastroMapMonetization) {
    window.GastroMapMonetization.bootstrap().then(syncMonetizationUi);
  }
})();
