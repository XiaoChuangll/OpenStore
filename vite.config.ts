import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { compression } from 'vite-plugin-compression2'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import fs from 'node:fs'
import path from 'node:path'

// 把构建临时目录切到项目内，避免 Windows Defender / 360 占住系统 TEMP 里的 esbuild 临时文件。
(function redirectTempDirToProjectLocal() {
  const tmpRoot = path.resolve(process.cwd(), 'build-tmp')
  try {
    fs.mkdirSync(tmpRoot, { recursive: true })
  } catch (_) {
    return
  }
  for (const key of ['TEMP', 'TMP', 'TMPDIR', 'ESBUILD_TMPDIR']) {
    process.env[key] = tmpRoot
  }
})()

// KaTeX 样式同时列了 woff2 / woff / ttf 三种字体，这里只保留 woff2，减少 dist 里的字体文件。
function katexWoff2Only(): Plugin {
  const WASTE_FORMATS = [
    /,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g,
    /,\s*url\([^)]*\.ttf\)\s*format\(['"]truetype['"]\)/g
  ]

  return {
    name: 'openstore:katex-woff2-only',
    enforce: 'pre',
    transform(code, id) {
      if (!/katex[\\/]dist[\\/]katex(\.min)?\.css$/.test(id)) return null
      let out = code
      let removed = 0
      for (const pattern of WASTE_FORMATS) {
        out = out.replace(pattern, () => {
          removed += 1
          return ''
        })
      }
      if (!removed) {
        this.warn('KaTeX 样式里没匹配到 woff/ttf 字体源，检查一下 katex 版本是否换了写法')
        return null
      }
      return out
    }
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [
      vue(),
      katexWoff2Only(),
      // Element Plus 按需引入，只把模板里用到的组件及其样式打进包。
      Components({
        resolvers: [ElementPlusResolver({ importStyle: 'css' })],
        // v-loading 这类指令也要按需引入
        directives: true,
        dts: false,
        dirs: ['src/components']
      }),
      // 预压缩成 .gz，配合 nginx 的 gzip_static 直接发压缩文件。
      compression({
        include: [/\.js$/, /\.css$/, /\.html$/, /\.json$/, /\.xml$/, /\.svg$/],
        threshold: 1024,
        algorithms: ['gzip'],
      }),
    ],
    test: {
      environment: 'jsdom',
      include: ['tests/**/*.test.ts'],
      server: {
        deps: {
          inline: ['element-plus'],
        },
      },
    },
    build: {
      rollupOptions: {
        output: {
          // 合并体积过小的碎片 chunk，减少文件数和请求数。
          experimentalMinChunkSize: 30 * 1024,
        },
      },
    },
    // 客户端只能读 VITE_ 前缀的环境变量（import.meta.env），不要在这里 define 整个 process.env。
    server: {
      // 轮询监听 + 忽略临时文件，避免 Windows 原子保存触发 fs.watch EBUSY 把 dev server 打挂。
      watch: {
        usePolling: true,
        interval: 200,
        ignored: [
          '**/node_modules/**',
          '**/.git/**',
          '**/dist/**',
          '**/build-tmp/**',
          '**/.*.tmpdir/**',
          '**/.*.tmpdir',
          '**/*.tmp',
          '**/.*.tmp',
        ],
      },
      proxy: {
        '/api/v0': {
          target: `http://localhost:${env.PORT || 3001}`,
          changeOrigin: true,
        },
        '/api': {
          target: `http://localhost:${env.PORT || 3001}`,
          changeOrigin: true,
        },
        '/uploads': {
          target: `http://localhost:${env.PORT || 3001}`,
          changeOrigin: true,
        },
        '/ws': {
          target: `http://localhost:${env.PORT || 3001}`,
          ws: true,
          changeOrigin: true,
        }
      }
    }
  }
})
