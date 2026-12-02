import packageJson from "../../package.json";

import { t } from "@/i18n";

const currentYear = new Date().getFullYear();

export const APP_CONFIG = {
  name: "Центр",
  version: packageJson.version,
  copyright: `© ${currentYear}, Центр.`,
  meta: {
    title: "Центр — платформа автономного тестирования на проникновение",
    description: "Платформа для LLM-управляемого автономного тестирования на проникновение",
  },
};
