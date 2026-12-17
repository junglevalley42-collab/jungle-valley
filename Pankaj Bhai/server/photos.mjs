import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { pathToFileURL } from 'node:url'

export function albumMiddleware(env) {
  let cache, refreshing
  async function request(url, options) {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) })
    if (!response.ok) throw new Error('Photo service returned ' + response.status)
    return response
  }
  async function load() {
    const form = new URLSearchParams({
      grant_type: 'refresh_token', client_id: env.PHOTOS_CLIENT_ID,
      client_secret: env.PHOTOS_CLIENT_SECRET, refresh_token: env.PHOTOS_REFRESH_TOKEN
    })
    const {access_token} = await (await request('https://oauth2.googleapis.com/token', { method:'POST', body:form })).json()
    const headers = { Authorization:'Bearer '+access_token, 'Content-Type':'application/json' }
    const photos = new Map()
    let pageToken
    do {
      const body = JSON.stringify({ albumId:env.PHOTOS_ALBUM_ID, pageSize:100, pageToken })
      const result = await (await request('https://photoslibrary.googleapis.com/v1/mediaItems:search', {method:'POST',headers,body})).json()
      for (const item of result.mediaItems || []) {
        if (item.mimeType?.startsWith('image/')) photos.set(item.id,item)
      }
      pageToken = result.nextPageToken
    } while (pageToken)
    cache = { photos, headers, expires:Date.now()+60000 }
    return cache
  }
  return async function serve(req,res,next) {
    const path = new URL(req.url,'http://localhost').pathname
    if (!path.startsWith('/api/photos/')) return next()
    if (req.method !== 'GET') {res.writeHead(405).end();return}
    if (!env.PHOTOS_ALBUM_ID) {res.writeHead(503).end();return}
    try {
      const data = cache?.expires > Date.now() ? cache : await (refreshing ||= load().finally(()=>{refreshing=null}))
      if (path === '/api/photos/album') {
        const items = [...data.photos.values()].map(item=>({id:item.id,title:item.description || 'Jungle Valley album photo',src:'/api/photos/image/'+encodeURIComponent(item.id)}))
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(items))
        return
      }
      const item = path.startsWith('/api/photos/image/') && data.photos.get(decodeURIComponent(path.slice('/api/photos/image/'.length)))
      if (!item) {res.writeHead(404).end();return}
      const image = await request(item.baseUrl+'=w1400-h1000',{headers:data.headers})
      res.writeHead(200,{'Content-Type':image.headers.get('content-type'),'Cache-Control':'public,max-age=60'})
      Readable.fromWeb(image.body).on('error',()=>res.destroy()).pipe(res)
    } catch {if (!res.headersSent) res.writeHead(503);res.end()}
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const serve = albumMiddleware(process.env)
  createServer((req,res)=>serve(req,res,()=>res.writeHead(404).end())).listen(Number(process.env.PORT || 8080))
}
