const config = {
  appId: "com.alebupal.gastromap",
  appName: "GastroMap",
  webDir: "www",
  server: {
    androidScheme: "https",
    allowNavigation: ["*"],
  },
  plugins: {
    AdMob: {
      initializeForTesting: false,
    },
  },
};

export default config;
