import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: false,
    watch: {
      // 编辑器写入时的临时目录会让 watcher 撞 EBUSY
      ignored: ["**/.*.tmpdir/**", "**/.*.tmp"],
    },
  },
});
