(function () {
  var AD_FREE_CACHE_KEY = "gastromap_ad_free_cache";

  function isNativeAndroid() {
    try {
      return Boolean(
        window.Capacitor &&
          typeof window.Capacitor.isNativePlatform === "function" &&
          window.Capacitor.isNativePlatform()
      );
    } catch (_) {
      return false;
    }
  }

  function getPlugins() {
    return (window.Capacitor && window.Capacitor.Plugins) || {};
  }

  function getConfig() {
    return window.GASTROMAP_ANDROID_CONFIG || {};
  }

  function readCachedAdFree() {
    try {
      return localStorage.getItem(AD_FREE_CACHE_KEY) === "1";
    } catch (_) {
      return false;
    }
  }

  function writeCachedAdFree(value) {
    try {
      localStorage.setItem(AD_FREE_CACHE_KEY, value ? "1" : "0");
    } catch (_) {
      /* Ignorar */
    }
  }

  function hasEntitlement(customerInfo, entitlementId) {
    var active =
      customerInfo &&
      customerInfo.entitlements &&
      customerInfo.entitlements.active;
    if (!active) return false;
    var entry = active[entitlementId];
    return Boolean(entry && (entry === true || entry.isActive !== false));
  }

  function isAdsEnabled() {
    var cfg = getConfig();
    return cfg.adsEnabled !== false;
  }

  var state = {
    isNative: isNativeAndroid(),
    isAdFree: isAdsEnabled() ? readCachedAdFree() : true,
    bannerVisible: false,
    configured: false,
  };

  async function initPurchases() {
    var cfg = getConfig();
    var plugins = getPlugins();
    if (!isAdsEnabled()) {
      state.isAdFree = true;
      return true;
    }
    if (!state.isNative || !plugins.Purchases || !cfg.revenueCatAndroidKey) {
      return state.isAdFree;
    }
    try {
      if (!state.configured) {
        await plugins.Purchases.configure({ apiKey: cfg.revenueCatAndroidKey });
        state.configured = true;
      }
      var info = await plugins.Purchases.getCustomerInfo();
      var entitlementId = cfg.entitlementId || "ad_free";
      state.isAdFree = hasEntitlement(info && info.customerInfo ? info.customerInfo : info, entitlementId);
      writeCachedAdFree(state.isAdFree);
    } catch (_) {
      /* Mantener caché si no hay red */
    }
    return state.isAdFree;
  }

  async function hideBanner() {
    var plugins = getPlugins();
    if (!state.isNative || !plugins.AdMob) {
      state.bannerVisible = false;
      return;
    }
    try {
      await plugins.AdMob.removeBanner();
    } catch (_) {
      /* Silencioso */
    }
    state.bannerVisible = false;
  }

  async function syncBanner() {
    var cfg = getConfig();
    var plugins = getPlugins();
    if (!state.isNative || !plugins.AdMob) {
      state.bannerVisible = false;
      return;
    }

    if (!isAdsEnabled() || state.isAdFree || !cfg.admobBannerId) {
      if (state.bannerVisible) {
        await hideBanner();
      }
      return;
    }

    try {
      await plugins.AdMob.initialize({ initializeForTesting: false });
      if (typeof plugins.AdMob.requestConsentInfo === "function") {
        var consent = await plugins.AdMob.requestConsentInfo();
        if (consent && consent.isConsentFormAvailable && consent.status === "REQUIRED") {
          await plugins.AdMob.showConsentForm();
        }
      }
      await plugins.AdMob.showBanner({
        adId: cfg.admobBannerId,
        position: "BOTTOM_CENTER",
        margin: 64,
      });
      state.bannerVisible = true;
    } catch (_) {
      state.bannerVisible = false;
    }
  }

  function matchPackageForPlan(available, planId) {
    var normalizedPlan = String(planId || "").toLowerCase();
    var aliases =
      normalizedPlan === "yearly"
        ? ["annual", "yearly", "year"]
        : normalizedPlan === "monthly"
          ? ["monthly", "month"]
          : ["lifetime"];
    return (
      available.find(function (pkg) {
        var pType = String(pkg.packageType || "").toLowerCase();
        var ident = String(pkg.identifier || "").toLowerCase();
        var prodId = String((pkg.product && pkg.product.identifier) || "").toLowerCase();
        return aliases.some(function (a) {
          return pType.indexOf(a) !== -1 || ident.indexOf(a) !== -1 || prodId.indexOf(a) !== -1;
        });
      }) || null
    );
  }

  async function fetchOfferingsPackages() {
    var cfg = getConfig();
    var plugins = getPlugins();
    if (!state.isNative || !plugins.Purchases || !cfg.revenueCatAndroidKey) {
      return [];
    }
    if (!state.configured) {
      await plugins.Purchases.configure({ apiKey: cfg.revenueCatAndroidKey });
      state.configured = true;
    }
    var offerings = await plugins.Purchases.getOfferings();
    return offerings &&
      offerings.current &&
      Array.isArray(offerings.current.availablePackages)
      ? offerings.current.availablePackages
      : [];
  }

  async function getPlanPrices() {
    try {
      var available = await fetchOfferingsPackages();
      var prices = {};
      ["monthly", "yearly", "lifetime"].forEach(function (planId) {
        var pkg = matchPackageForPlan(available, planId);
        var priceString =
          pkg && pkg.product && typeof pkg.product.priceString === "string"
            ? pkg.product.priceString.trim()
            : "";
        if (priceString) {
          prices[planId] = priceString;
        }
      });
      return prices;
    } catch (_) {
      return {};
    }
  }

  async function purchasePlan(planId) {
    var cfg = getConfig();
    var plugins = getPlugins();
    if (!state.isNative || !plugins.Purchases) {
      return { ok: false, reason: "play_store_only" };
    }
    if (!cfg.revenueCatAndroidKey) {
      return { ok: false, reason: "not_configured" };
    }
    try {
      var available = await fetchOfferingsPackages();
      var target = matchPackageForPlan(available, planId);
      if (!target) {
        return {
          ok: false,
          reason: "no_package",
          message: "No hay planes activos en RevenueCat/Google Play para esta versión.",
        };
      }

      var res = await plugins.Purchases.purchasePackage({ aPackage: target });
      var entitlementId = cfg.entitlementId || "ad_free";
      state.isAdFree = hasEntitlement(
        res && res.customerInfo ? res.customerInfo : res,
        entitlementId
      );
      writeCachedAdFree(state.isAdFree);
      await syncBanner();
      return {
        ok: state.isAdFree,
        reason: state.isAdFree ? undefined : "entitlement_inactive",
      };
    } catch (err) {
      var cancelled = Boolean(err && (err.userCancelled || err.code === "1"));
      var msg = err && err.message ? String(err.message) : undefined;
      return {
        ok: false,
        reason: cancelled ? "cancelled" : "error",
        message: cancelled ? undefined : msg,
      };
    }
  }

  async function restorePurchases() {
    var cfg = getConfig();
    var plugins = getPlugins();
    if (!state.isNative || !plugins.Purchases) {
      return { ok: false, restored: false };
    }
    try {
      var res = await plugins.Purchases.restorePurchases();
      var entitlementId = cfg.entitlementId || "ad_free";
      state.isAdFree = hasEntitlement(
        res && res.customerInfo ? res.customerInfo : res,
        entitlementId
      );
      writeCachedAdFree(state.isAdFree);
      await syncBanner();
      return { ok: true, restored: state.isAdFree };
    } catch (_) {
      return { ok: false, restored: false };
    }
  }

  async function bootstrap() {
    if (!state.isNative) return state;
    if (!isAdsEnabled()) {
      state.isAdFree = true;
      await hideBanner();
      return state;
    }
    await initPurchases();
    await syncBanner();
    return state;
  }

  window.GastroMapMonetization = {
    getState: function () {
      return Object.assign({}, state);
    },
    bootstrap: bootstrap,
    getPlanPrices: getPlanPrices,
    purchasePlan: purchasePlan,
    restorePurchases: restorePurchases,
    syncBanner: syncBanner,
    hideBanner: hideBanner,
  };
})();
