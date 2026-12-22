import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = [
  {
    ignores: [".next/**", "node_modules/**", "out/**", "android-app/**"],
  },
  ...nextCoreWebVitals,
  {
    rules: {
      // Reglas nuevas de React Compiler en eslint-plugin-react-hooks v7: aviso en lugar de bloqueo
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
      "react-hooks/immutability": "warn",
    },
  },
];

export default eslintConfig;
