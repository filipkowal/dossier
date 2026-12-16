import nextConfig from "eslint-config-next/core-web-vitals";

const eslintConfig = [
  {
    ignores: [
      "playwright-report/**",
      "test-results/**",
      ".upgrade/**",
      "public/pdfjs/**",
    ],
  },
  ...nextConfig,
  {
    settings: {
      "import/resolver": {
        typescript: {},
      },
    },
  },
];

export default eslintConfig;
