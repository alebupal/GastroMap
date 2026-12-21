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

  var state = {
    isNative: isNativeAndroid(),
    isAdFree: readCachedAdFree(),
    bannerVisible: false,
  };

  async function initPurchases() {
    var cfg = getConfig();
    var plugins = getPlugins();
    if (!state.isNative || !plugins.Purchases || !cfg.revenueCatAndroidKey) {
      return state.isAdFree;
    }
    try {
      await plugins.Purchases.configure({ apiKey: cfg.revenueCatAndroidKey });
      var info = await plugins.Purchases.getCustomerInfo();
      var entitlementId = cfg.entitlementId || "ad_free";
      state.isAdFree = hasEntitlement(info && info.customerInfo ? info.customerInfo : info, entitlementId);
      writeCachedAdFree(state.isAdFree);
    } catch (_) {
      /* Mantener caché si no hay red */
    }
    return state.isAdFree;
  }

  async function syncBanner() {
    var cfg = getConfig();
    var plugins = getPlugins();
    if (!state.isNative || !plugins.AdMob) {
      state.bannerVisible = false;
      return;
    }

    if (state.isAdFree || !cfg.admobBannerId) {
      if (state.bannerVisible) {
        try {
          await plugins.AdMob.removeBanner();
        } catch (_) {
          /* Silencioso */
        }
        state.bannerVisible = false;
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
        margin: 0,
      });
      state.bannerVisible = true;
    } catch (_) {
      state.bannerVisible = false;
    }
  }

  async function purchasePlan(planId) {
    var cfg = getConfig();
    var plugins = getPlugins();
    if (!state.isNative || !plugins.Purchases) {
      return { ok: false, reason: "play_store_only" };
    }
    try {
      var offerings = await plugins.Purchases.getOfferings();
      var available =
        offerings &&
        offerings.current &&
        Array.isArray(offerings.current.availablePackages)
          ? offerings.current.availablePackages
          : [];
      var target = available.find(function (pkg) {
        return pkg.packageType && pkg.packageType.toLowerCase().indexOf(planId) !== -1;
      }) || available[0];
      if (!target) return { ok: false, reason: "no_package" };

      var res = await plugins.Purchases.purchasePackage({ aPackage: target });
      var entitlementId = cfg.entitlementId || "ad_free";
      state.isAdFree = hasEntitlement(
        res && res.customerInfo ? res.customerInfo : res,
        entitlementId
      );
      writeCachedAdFree(state.isAdFree);
      await syncBanner();
      return { ok: state.isAdFree };
    } catch (_) {
      return { ok: false, reason: "cancelled_or_error" };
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
    await initPurchases();
    await syncBanner();
    return state;
  }

  window.GastroMapMonetization = {
    getState: function () {
      return Object.assign({}, state);
    },
    bootstrap: bootstrap,
    purchasePlan: purchasePlan,
    restorePurchases: restorePurchases,
    syncBanner: syncBanner,
  };
})();
