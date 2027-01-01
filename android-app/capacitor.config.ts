const config = {
  appId: "com.alebupal.gastromap",
  appName: "GastroMap",
  webDir: "www",
  server: {
    androidScheme: "https",
    allowNavigation: ["*"],
  },
  plugins: {
    SystemBars: {
      insetsHandling: "disable",
    },
    AdMob: {
      initializeForTesting: false,
    },
  },
};

export default config;
