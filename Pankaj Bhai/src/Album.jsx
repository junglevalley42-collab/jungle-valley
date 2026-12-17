import React, {useEffect, useRef, useState} from 'react'

const originals = [
  ['valley','The valley from the resort','nature'], ['gate','Resort entrance','resort'],
  ['room','Inside the lodge','hotel'], ['night','Cottages at dusk','resort'],
  ['camp','The campsite at night','activities'], ['forest','Forest walking trail','nature']
].map(([id,title,category])=>({id,title,category,src:'/photos/'+id+'.jpg'}))

export function Album({preview=false}) {
  const [items,setItems] = useState(originals)
  const [status,setStatus] = useState('')
  const [filter,setFilter] = useState('all')
  const [selected,setSelected] = useState(null)
  const dialog = useRef(null)
  useEffect(()=>{
    const controller = new AbortController()
    let timer
    async function refresh() {
      try {
        const response = await fetch('/api/photos/album',{signal:controller.signal,cache:'no-store'})
        if (!response.ok) throw Error()
        const album = await response.json()
        if (!Array.isArray(album)) throw Error()
        setItems(album);setStatus('')
      } catch {
        if (!controller.signal.aborted) setStatus('Live album unavailable.')
      } finally {
        if (!controller.signal.aborted) timer=setTimeout(refresh,60000)
      }
    }
    refresh()
    return ()=>{controller.abort();clearTimeout(timer)}
  },[])
  const categories = [...new Set(items.map(item=>item.category).filter(Boolean))]
  const visible = filter==='all'||!categories.includes(filter)?items:items.filter(item=>item.category===filter)
  const photos = preview?visible.slice(0,5):visible
  return <>{!preview && categories.length>0 && <div className="filter-chips">{['all',...categories].map(c=><button key={c} aria-pressed={filter===c} className={filter===c?'active':''} onClick={()=>setFilter(c)}>{c}</button>)}</div>}
    <div className={preview?'mosaic':'album-grid'}>{photos.map(item=><button key={item.id} className="album-tile" onClick={()=>{setSelected(item);dialog.current.showModal()}}><img alt={item.title} loading="lazy" decoding="async" src={item.src} onError={fallback}/></button>)}</div>
    {!photos.length && <p>The album has no photos yet.</p>}{!preview && status && <small>{status} Showing saved resort photos.</small>}
    <dialog ref={dialog} className="album-dialog" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}><button autoFocus onClick={()=>dialog.current.close()}>Close</button>{selected && <><img src={selected.src} alt={selected.title} onError={fallback}/><p>{selected.title}</p>{[-1,1].map(step=><button key={step} disabled={photos.length<2} onClick={()=>setSelected(photos[(photos.findIndex(p=>p.id===selected.id)+step+photos.length)%photos.length])}>{step<0?'Previous':'Next'}</button>)}</>}</dialog>
  </>
}
function fallback(event) {
  const img = event.currentTarget
  if (!img.src.endsWith('/photos/valley.jpg')) {img.src='/photos/valley.jpg';img.alt='Resort valley view — original photo unavailable'}
}
