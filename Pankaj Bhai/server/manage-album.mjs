import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'

const env = process.env
const [command, argument] = process.argv.slice(2)
if (!argument || !['create','upload'].includes(command)) throw Error('Use create "Album name" or upload path/to/photo.jpg')
if (command === 'upload' && !env.PHOTOS_ALBUM_ID) throw Error('Set PHOTOS_ALBUM_ID before uploading.')
async function checked(url,options) {
  const response = await fetch(url,options)
  if (!response.ok) throw Error('Google request failed with HTTP '+response.status)
  return response
}
const form = new URLSearchParams({grant_type:'refresh_token',client_id:env.PHOTOS_CLIENT_ID,client_secret:env.PHOTOS_CLIENT_SECRET,refresh_token:env.PHOTOS_REFRESH_TOKEN})
const token = await (await checked('https://oauth2.googleapis.com/token',{method:'POST',body:form})).json()
const headers = {Authorization:'Bearer '+token.access_token}
async function post(path,body) {
  return (await checked('https://photoslibrary.googleapis.com/v1/'+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)})).json()
}
if (command === 'create') {
  console.log('Album ID:',(await post('albums',{album:{title:argument}})).id)
} else {
  const mime = {jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'}[argument.split('.').pop().toLowerCase()]
  if (!mime) throw Error('Select a JPG, PNG or WebP image.')
  const upload = await checked('https://photoslibrary.googleapis.com/v1/uploads',{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream','X-Goog-Upload-Protocol':'raw','X-Goog-Upload-Content-Type':mime},body:await readFile(argument)})
  const result = await post('mediaItems:batchCreate',{albumId:env.PHOTOS_ALBUM_ID,newMediaItems:[{simpleMediaItem:{uploadToken:await upload.text(),fileName:basename(argument)}}]})
  if (!result.newMediaItemResults?.[0]?.mediaItem) throw Error('Google could not add the uploaded photo to this album.')
  console.log('Photo added to the album.')
}
