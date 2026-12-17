import { Album } from './Album'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { Header, Footer } from './Layout'
import Home, { Offers } from './Home'
import './resort.css'

const mount = (id, component) => {
  const node = document.getElementById(id)
  if (node) createRoot(node).render(component)
}

flushSync(() => {
  if (document.getElementById('root')) {
    mount('root', <><Header/>{document.body.dataset.page === 'offers' ? <Offers/> : <Home/>}<Footer/></>)
  } else {
    mount('album-page', <Album/>)
    mount('public-header', <Header/>)
    mount('public-footer', <Footer/>)
  }
})
import('../assets/js/site.js').catch(() => {
  const notice = document.createElement('p')
  notice.setAttribute('role', 'alert')
  notice.textContent = 'Online enquiries are currently unavailable. Please refresh to reconnect.'
  document.body.prepend(notice)
  document.querySelectorAll('.subscribe-form,.booking-form,.feedback-form,.enquiry-form,.unsubscribe-form').forEach(form => form.addEventListener('submit', event => event.preventDefault()))
})
