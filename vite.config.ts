import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 開発時: `npm run dev` は画面だけ。API も動かすには `npm run preview` (wrangler) を使う。
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:8788" } },
});
