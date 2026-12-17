import { albumMiddleware } from './server/photos.mjs'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { readdirSync } from 'node:fs'

const pageFiles = readdirSync('pages').filter(file => file.endsWith('.html'))
const legacyPages = new Set(pageFiles.map(file => file.slice(0, -5)))

function redirectOldPages(server) {
  server.middlewares.use((req, res, next) => {
    const url = new URL(req.url, 'http://localhost')
    const name = url.pathname.slice(1).replace(/\.html$/, '')
    if (!legacyPages.has(name)) return next()
    res.writeHead(302, { Location: '/pages/' + name + '.html' + url.search }).end()
  })
}

export default defineConfig(({ mode }) => ({
  plugins: [tailwindcss(), {name:'legacy-page-links', configureServer:redirectOldPages, configurePreviewServer:redirectOldPages}, {
    name: 'google-photos-album',
    configureServer(server) { server.middlewares.use(albumMiddleware({...loadEnv(mode,'.','PHOTOS_'), ...process.env})) },
    configurePreviewServer(server) { server.middlewares.use(albumMiddleware({...loadEnv(mode,'.','PHOTOS_'), ...process.env})) }
  }],
  build: { rollupOptions: { input: ['index.html', ...pageFiles.map(file => 'pages/' + file)] } }
}))
