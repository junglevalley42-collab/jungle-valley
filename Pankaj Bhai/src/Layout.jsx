import React from 'react'
import { ArrowRight, CalendarDays, MapPin, Users, Menu } from 'lucide-react'

export const address = 'Bagar Malla'
export const links = [['Stays','/pages/properties.html'],['Explore Us','/pages/activities.html'],['Gallery','/pages/gallery.html'],['Offers','/pages/offers.html'],['Locations','/pages/how-to-reach.html']]
export function Brand() {
  return <a className="wordmark" href="/index.html"><span data-resort-name>JUNGLE VALLEY</span><small data-resort-subtitle>CAMP &amp; RESORT</small></a>
}
export function Header() {
  const [open,setOpen] = React.useState(false)
  return <header className="topbar"><Brand/><button className="mobile-menu" aria-label="Toggle navigation" aria-expanded={open} onClick={()=>setOpen(!open)}><Menu/></button><nav className={open?'expanded':''}>{links.map(([name,url])=><a key={url} href={url}>{name}</a>)}</nav><div id="header-socials" className="header-socials" aria-label="Social links"/><a className="pill outline" href="/pages/booking.html">Book Now</a></header>
}
export function BookingBar() {
  const today = new Date()
  const dateString = d => new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)
  const [arrival,setArrival] = React.useState(dateString(today))
  const next = new Date((arrival || dateString(today))+'T12:00:00')
  next.setDate(next.getDate()+1)
  const minEnd = dateString(next)
  const [end,setEnd] = React.useState(minEnd)
  return <form action="/pages/booking.html" className="trip"><label><CalendarDays/>Check in<input required type="date" name="checkIn" min={dateString(today)} value={arrival} onChange={e=>setArrival(e.target.value)}/></label><label><CalendarDays/>Check out<input required type="date" name="checkOut" min={minEnd} value={end<minEnd?minEnd:end} onChange={e=>setEnd(e.target.value)}/></label>{[['guests',2,30],['rooms',1,10]].map(([key,value,max])=><label key={key}><Users/>{key}<select name={key} defaultValue={value}>{Array.from({length:max},(_,i)=><option key={i}>{i+1}</option>)}</select></label>)}<button className="pill">Check availability <ArrowRight size={16}/></button></form>
}
export function Footer() {
  return <><section className="finale"><h2>Your mountain stay<br/>starts here.</h2><a className="pill outline" href="/pages/booking.html">Book your stay</a></section><footer className="foot grid gap-10 md:grid-cols-4"><div><Brand/><p>Nature. Comfort. Together.</p><div id="footer-socials" className="social-links"/><div id="footer-credit" className="footer-credit" hidden/></div><div><strong>Quick links</strong>{[...links,['Journal','/pages/blogs.html'],['FAQs','/pages/faq.html'],['Privacy','/pages/privacy-policy.html'],['Terms','/pages/terms.html'],['Unsubscribe','/pages/unsubscribe.html']].map(([n,u])=><a key={u} href={u}>{n}</a>)}<button data-privacy-choices>Privacy choices</button></div><div><strong>Contact us</strong><p><MapPin size={16}/><span id="resort-address">{address}</span></p><div id="footer-contact"/><a href="/pages/contact.html">Send an enquiry →</a></div><form className="subscribe-form"><strong>Stay in touch</strong><label>Email address<input name="email" type="email" required/></label><button className="pill outline">Subscribe</button><p className="form-message" aria-live="polite"/></form></footer></>
}
