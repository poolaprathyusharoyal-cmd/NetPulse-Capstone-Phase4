import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const apiTarget = loadEnv(mode, ".", "NETPULSE_").NETPULSE_API_TARGET;

  return {
    plugins: [react()],
    server: {
      proxy: {
        "/devices": apiTarget || "http://127.0.0.1:8000",
      },
    },
  };
});
