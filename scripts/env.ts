// Load .env.local / .env the same way Next.js does, for CLI scripts.
import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
