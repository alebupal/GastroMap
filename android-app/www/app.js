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
  var rouletteBtn = document.getElementById("roulette-btn");
  var rouletteResult = document.getElementById("roulette-result");
  var exportJsonBtn = document.getElementById("export-json-btn");
  var placesListEl = document.getElementById("places-list");

  function secureRandomIndex(length) {
    var buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return buf[0] % length;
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
    var candidate = /^https?:\/\//i.test(trimmed) ? trimmed : "https://" + trimmed;
    try {
      var parsed = new URL(candidate);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
      return parsed.origin + parsed.pathname.replace(/\/+$/, "");
    } catch (_) {
      return null;
    }
  }

  function renderPlaces() {
    var query = (searchInput.value || "").trim().toLowerCase();
    var items = loadPlaces().filter(function (p) {
      if (!query) return true;
      return (
        (p.name || "").toLowerCase().indexOf(query) !== -1 ||
        (p.city || "").toLowerCase().indexOf(query) !== -1
      );
    });

    while (placesListEl.firstChild) {
      placesListEl.removeChild(placesListEl.firstChild);
    }

    if (items.length === 0) {
      var empty = document.createElement("li");
      empty.className = "place-item";
      empty.textContent = "No hay sitios locales guardados todavía.";
      placesListEl.appendChild(empty);
      return;
    }

    items.forEach(function (place) {
      var li = document.createElement("li");
      li.className = "place-item";

      var info = document.createElement("div");
      var title = document.createElement("strong");
      title.textContent = place.name;
      var meta = document.createElement("div");
      meta.className = "place-meta";
      meta.textContent = [
        place.city || "Sin ciudad",
        place.priceRange || "",
        place.status === "visited" ? "Ya he ido" : "Quiero ir",
      ]
        .filter(Boolean)
        .join(" · ");
      info.appendChild(title);
      info.appendChild(meta);

      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-ghost";
      delBtn.textContent = "Borrar";
      delBtn.addEventListener("click", function () {
        savePlaces(
          loadPlaces().filter(function (entry) {
            return entry.id !== place.id;
          })
        );
        renderPlaces();
      });

      li.appendChild(info);
      li.appendChild(delBtn);
      placesListEl.appendChild(li);
    });
  }

  function showLocalWorkspace() {
    selectorEl.hidden = true;
    workspaceEl.hidden = false;
    switchModeBtn.hidden = false;
    subtitleEl.textContent = "Modo Local · Mapa Personal";
    renderPlaces();
  }

  function showModeSelector() {
    selectorEl.hidden = false;
    workspaceEl.hidden = true;
    switchModeBtn.hidden = true;
    subtitleEl.textContent = "Modo Dual Android";
  }

  startLocalBtn.addEventListener("click", function () {
    localStorage.setItem(MODE_KEY, "local");
    showLocalWorkspace();
  });

  switchModeBtn.addEventListener("click", function () {
    localStorage.removeItem(MODE_KEY);
    showModeSelector();
  });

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
    var nameInput = document.getElementById("place-name");
    var cityInput = document.getElementById("place-city");
    var priceInput = document.getElementById("place-price");
    var statusInput = document.getElementById("place-status");
    var name = (nameInput.value || "").trim();
    if (!name) return;

    var now = new Date().toISOString();
    var items = loadPlaces();
    items.unshift({
      id: window.crypto.randomUUID(),
      name: name,
      city: (cityInput.value || "").trim() || null,
      lat: 0,
      lng: 0,
      priceRange: priceInput.value,
      status: statusInput.value,
      createdAt: now,
      updatedAt: now,
    });
    savePlaces(items);
    nameInput.value = "";
    cityInput.value = "";
    renderPlaces();
  });

  searchInput.addEventListener("input", renderPlaces);

  rouletteBtn.addEventListener("click", function () {
    var items = loadPlaces();
    if (items.length === 0) return;
    var winner = items[secureRandomIndex(items.length)];
    rouletteResult.textContent = "🎲 Elegido: " + winner.name;
    rouletteResult.hidden = false;
  });

  exportJsonBtn.addEventListener("click", function () {
    var payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      source: "android-local",
      places: loadPlaces(),
      lists: [],
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "gastromap-local-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  });

  var savedMode = localStorage.getItem(MODE_KEY);
  var savedServer = localStorage.getItem(SERVER_KEY);
  if (savedMode === "local") {
    showLocalWorkspace();
  } else if (savedMode === "server" && savedServer) {
    serverInput.value = savedServer;
  }
})();
