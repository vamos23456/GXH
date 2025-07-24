// vite.config.mjs
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import cesium from "vite-plugin-cesium"

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    plugins: [
        react(),
        cesium({ outputDir: 'Cesium' })
    ],
    // ② 告诉 Cesium 静态文件在哪里
    define: {
        'process.env': { NODE_ENV: JSON.stringify(process.env.NODE_ENV || 'development') },
       // CESIUM_BASE_URL: JSON.stringify('/Cesium/')
    },
    // ③ 可选：路径别名
    resolve: {
        alias: {
            '@': resolve(__dirname, 'src')
        }
    },
    // ④ 可选：依然输出到 build/ 目录，方便保留原部署脚本
    build: {
        outDir: 'build'
    }
});
