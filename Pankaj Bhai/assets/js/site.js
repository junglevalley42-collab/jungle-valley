import { app, db, configured } from "./firebase.js";
import { collection, addDoc, getDocs, getDoc, doc, query, where, orderBy, limit, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { logEvent, getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-analytics.js";

const page = document.body.dataset.page || "home";
const header = document.querySelector("#site-header");
const footer = document.querySelector("#site-footer");
const safe = (v="") => String(v).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeHttp = (value="") => {if(!value)return "";try {const u=new URL(value,location.origin);return ["http:","https:"].includes(u.protocol)?u.href:""} catch {return ""}};
const safeLink = (value="") => {const url=String(value||"").trim();if(url.startsWith("/")||url.startsWith("#"))return url;return safeHttp(url)||"#"};
const fallbackImage = "/photos/cottages.jpg";
const propertyRecords=new Map(),activityRecords=new Map();
let heroSlides=[],heroIndex=0,heroTimer=null,heroPaused=false,galleryItems=[];

if (header) header.innerHTML = `<header class="site-header"><div class="container nav-wrap"><a class="brand" href="/index.html"><span class="brand-mark">JV</span><span>Jungle Valley<small>Camp & Resort</small></span></a><button class="menu-toggle" aria-label="Open navigation">☰</button><nav class="main-nav"><a href="/index.html">Home</a><a href="/pages/properties.html">Stay</a><a href="/pages/activities.html">Experiences</a><a href="/pages/gallery.html">Gallery</a><a href="/pages/blogs.html">Journal</a><a href="/pages/about.html">About</a><a href="/pages/contact.html">Contact</a><a class="nav-cta" href="/pages/booking.html">Book an enquiry ↗</a></nav></div></header>`;
if (footer) footer.innerHTML = `<footer class="site-footer"><div class="container"><div class="footer-top"><div><a class="brand" href="/index.html"><span class="brand-mark">JV</span><span>Jungle Valley<small>Camp & Resort</small></span></a><p>Leave the noise behind.<br>Come find your way outside.</p><div id="footer-contact"></div><div id="footer-socials" class="social-links"></div></div><div class="footer-links"><a href="/pages/about.html">About</a><a href="/pages/properties.html">Stay</a><a href="/pages/activities.html">Experiences</a><a href="/pages/gallery.html">Gallery</a><a href="/pages/blogs.html">Journal</a><a href="/pages/faq.html">FAQs</a><a href="/pages/how-to-reach.html">How to reach</a><a href="/pages/contact.html">Contact</a><a href="/pages/privacy-policy.html">Privacy</a><a href="/pages/terms.html">Terms</a><a href="/pages/unsubscribe.html">Unsubscribe</a><button class="privacy-link" data-privacy-choices>Privacy choices</button></div></div><div class="footer-bottom"><span>© ${new Date().getFullYear()} Jungle Valley Camp & Resort</span><span>Made for the mountains</span></div></div></footer>`;
document.querySelector(".menu-toggle")?.addEventListener("click",()=>document.querySelector(".main-nav")?.classList.toggle("open"));

async function readSettings() {
  if (!configured) return {};
  const snap = await getDoc(doc(db,"settings","public"));
  return snap.exists() ? snap.data() : {};
}
async function readList(name, ...constraints) {
  if (!configured) return [];
  const snap = await getDocs(query(collection(db,name),...constraints));
  const localCover = {accommodations:"cottages", properties:"cottages", activities:"forest", blogs:"valley", heroImages:"valley"}[name];
  return snap.docs.map(d => {
    const data = { ...d.data(), id:d.id };
    if (localCover) return { ...data, images:[], imageUrl:"/photos/"+localCover+".jpg" };
    return data;
  });
}
function propertyCard(p) {
  const images=[p.imageUrl,...(Array.isArray(p.images)?p.images:[])].filter(Boolean).map(safeHttp).filter(Boolean);
  const image = safe(images[0] || fallbackImage);
  const price = Number(p.price || 0);
  const extras=images.length>1?`<div class="stay-thumbs">${images.slice(1,5).map(src=>`<img src="${safe(src)}" alt="${safe(p.name)} accommodation" loading="lazy">`).join("")}</div>`:"";
  const amenities=Array.isArray(p.amenities)&&p.amenities.length?`<p class="stay-amenities">${safe(p.amenities.join(" · "))}</p>`:"";
  return `<article class="stay-card"><img class="stay-cover" src="${image}" alt="${safe(p.name)}" loading="lazy">${extras}<div class="stay-copy"><h3>${safe(p.name)}</h3><p>${safe(p.shortDescription || p.description || "A comfortable stay close to nature.")}</p>${p.availability?`<p class="stay-availability">${safe(p.availability)}</p>`:""}${amenities}<div class="stay-meta"><span>${safe(p.capacity ? `${p.capacity} guests` : "A valley escape")}</span><strong>${price ? `₹${price.toLocaleString("en-IN")}` : "Enquire"}${price?" / night":""}</strong></div><div class="stay-actions"><button class="text-link" data-property-details="${safe(p.id)}">View details <span>↗</span></button><a class="button button-dark" href="/pages/booking.html?stay=${encodeURIComponent(p.id)}">Check availability</a></div></div></article>`;
}
function showError(e) { console.error(e); return e?.message || "Something went wrong. Please try again."; }

async function renderContent() {
  try {
    const settings = await readSettings();
    const whatsapp = settings.whatsapp || {};
    if (whatsapp.enabled && whatsapp.phone) {
      const number = String(whatsapp.phone).replace(/\D/g,"");
      const link = document.createElement("a"); link.className="whatsapp"; link.href=`https://wa.me/${number}?text=${encodeURIComponent(whatsapp.message || "Hello, I would like to know more about Jungle Valley.")}`; link.target="_blank"; link.rel="noopener"; link.setAttribute("aria-label","Chat with us on WhatsApp"); link.textContent="◉";
      link.addEventListener("click",()=>track("whatsapp_click",{category:"contact"})); document.body.append(link);
    }
    const hero = settings.banners?.home;
    if (hero && hero.enabled !== false && page === "home") {
      const title=document.querySelector("#hero-title"); if(hero.heading) title.textContent=hero.heading;
      if(hero.description) document.querySelector("#hero-description").textContent=hero.description;
      if(hero.ctaText) document.querySelector("#hero-cta").innerHTML=`${safe(hero.ctaText)} <span>↗</span>`;
      if(hero.ctaLink) document.querySelector("#hero-cta").href=safeLink(hero.ctaLink);
    }
    const banner = settings.banners?.[page];
    if (banner && banner.enabled !== false && page !== "home") {
      const el=document.querySelector(".page-hero");
      const h=el?.querySelector("h1"); if(h && banner.heading) h.textContent=banner.heading;
      const p=el?.querySelector(".container>p:not(.eyebrow)"); if(p && banner.description) p.textContent=banner.description;
      if(el && banner.ctaText){let cta=el.querySelector(".banner-cta");if(!cta){cta=document.createElement("a");cta.className="button button-light banner-cta";el.querySelector(".container").append(cta)}cta.href=safeLink(banner.ctaLink);cta.innerHTML=`${safe(banner.ctaText)} <span>↗</span>`}
    }
    const contacts=settings.contact||{};
    const contactTarget=document.querySelector("#contact-details"); if(contactTarget) contactTarget.innerHTML=[contacts.phone&&`<p>Phone · <a href="tel:${safe(contacts.phone)}">${safe(contacts.phone)}</a></p>`,contacts.email&&`<p>Email · <a href="mailto:${safe(contacts.email)}">${safe(contacts.email)}</a></p>`,contacts.address&&`<p>${safe(contacts.address)}</p>`].filter(Boolean).join("");
    const footerContact=document.querySelector("#footer-contact");if(footerContact)footerContact.innerHTML=[contacts.phone&&`<p><a href="tel:${safe(contacts.phone)}">${safe(contacts.phone)}</a></p>`,contacts.email&&`<p><a href="mailto:${safe(contacts.email)}">${safe(contacts.email)}</a></p>`].filter(Boolean).join("");
    const socials=document.querySelector("#footer-socials");if(socials&&settings.socials)socials.innerHTML=Object.entries(settings.socials).filter(([,url])=>safeHttp(url)).map(([name,url])=>`<a href="${safe(safeHttp(url))}" target="_blank" rel="noopener">${safe(name)}</a>`).join("");
    const address=contacts.address||"";
    const mapUrl=address?`https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`:"";
    const map=document.querySelector("#home-map");if(map&&mapUrl)map.innerHTML=`<iframe title="Map to Jungle Valley" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${safe(mapUrl)}"></iframe>`;
    const homeInfo=document.querySelector("#home-contact-info");if(homeInfo)homeInfo.innerHTML=[contacts.phone&&`<p><a href="tel:${safe(contacts.phone)}">${safe(contacts.phone)}</a></p>`,contacts.email&&`<p><a href="mailto:${safe(contacts.email)}">${safe(contacts.email)}</a></p>`,address&&`<p>${safe(address)}</p>`].filter(Boolean).join("");
    const reach=document.querySelector("#reach-details");if(reach)reach.innerHTML=[address&&`<p>${safe(address)}</p>`,contacts.directions&&`<p>${safe(contacts.directions)}</p>`,contacts.checkIn&&`<p><strong>Check-in</strong> · ${safe(contacts.checkIn)}</p>`,contacts.checkOut&&`<p><strong>Check-out</strong> · ${safe(contacts.checkOut)}</p>`,contacts.phone&&`<p>Call · <a href="tel:${safe(contacts.phone)}">${safe(contacts.phone)}</a></p>`].filter(Boolean).join("")||"<p>Travel details will appear after the resort has configured its address and directions.</p>";
    const reachMap=document.querySelector("#reach-map");if(reachMap&&mapUrl)reachMap.innerHTML=`<iframe title="Directions to Jungle Valley" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="${safe(mapUrl)}"></iframe>`;
    const directionLink=document.querySelector("#directions-link");if(directionLink){directionLink.hidden=!address;if(address)directionLink.href=`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`}
    const bookStay=document.querySelector("#booking-property");if(bookStay){const params=new URLSearchParams(location.search);const selected=params.get("stay");if(selected){const option=[...bookStay.options].find(o=>o.value===selected);if(option)option.selected=true}}
    if(page==="home"){const slides=await readList("heroImages",where("enabled","==",true),orderBy("order"));heroSlides=slides.length?slides:[hero&&hero.enabled!==false?{...hero,imageUrl:"/photos/valley.jpg"}:{heading:"A quiet escape into the wild.",description:"Jungle Valley Camp & Resort ? Pangot, Uttarakhand",ctaText:"Explore the stay",ctaLink:"#stays"}];setupHeroCarousel();}
  } catch(e) { console.warn(showError(e)); }
  if(!configured) document.querySelectorAll(".empty-state").forEach(el=>el.textContent="Connect Firebase to publish live stays and guest reviews.");
}

async function renderProperties() {
  if(!configured) return;
  const [accommodations,legacy]=await Promise.all([readList("accommodations",where("enabled","==",true),orderBy("order")),readList("properties",where("enabled","==",true),orderBy("order"))]);
  const props=[...accommodations,...legacy];props.forEach(p=>propertyRecords.set(p.id,p));
  const feature=document.querySelector("#featured-properties"); const all=document.querySelector("#all-properties");
  if(feature) feature.innerHTML=props.slice(0,3).map(propertyCard).join("")||"<p class='empty-state'>No stays are available right now.</p>";
  if(all) all.innerHTML=props.map(propertyCard).join("")||"<p class='empty-state'>No stays are available right now.</p>";
  const select=document.querySelector("#enquiry-property"); if(select) props.forEach(p=>select.insertAdjacentHTML("beforeend",`<option value="${safe(p.id)}">${safe(p.name)}</option>`));
  const bookingSelect=document.querySelector("#booking-property");if(bookingSelect){props.forEach(p=>bookingSelect.insertAdjacentHTML("beforeend",`<option value="${safe(p.id)}">${safe(p.name)}</option>`));const selected=new URLSearchParams(location.search).get("stay");if(selected&&[...bookingSelect.options].some(o=>o.value===selected))bookingSelect.value=selected}
}
async function renderReviews() {
  const target=document.querySelector("#home-reviews"); if(!target||!configured)return;
  const [reviews,legacy]=await Promise.all([readList("reviews",where("status","==","approved"),orderBy("createdAt","desc"),limit(3)),readList("feedback",where("status","==","approved"),orderBy("createdAt","desc"),limit(3))]);
  const visible=[...reviews,...legacy].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).slice(0,3);
  target.innerHTML=visible.map(r=>`<article class="review-card"><div class="stars">${"★".repeat(Math.max(0,Math.min(5,Number(r.rating)||0)))}</div><blockquote>“${safe(r.message)}”</blockquote><cite>${safe(r.name)}</cite></article>`).join("")||"<p class='empty-state'>Guest stories will appear here.</p>";
}
async function renderAllReviews(){const target=document.querySelector("#all-reviews");if(!target||!configured)return;const [reviews,legacy]=await Promise.all([readList("reviews",where("status","==","approved"),orderBy("createdAt","desc")),readList("feedback",where("status","==","approved"),orderBy("createdAt","desc"))]);const all=[...reviews,...legacy].sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));target.innerHTML=all.map(r=>`<article class="review-card"><div class="stars">${"★".repeat(Math.max(0,Math.min(5,Number(r.rating)||0)))}</div><blockquote>“${safe(r.message)}”</blockquote><cite>${safe(r.name)}</cite><small>${safe(dateLabel(r.createdAt))}</small></article>`).join("")||"<p class='empty-state'>No guest reviews are published yet.</p>"}
async function renderActivities(){const target=document.querySelector("#all-activities"),preview=document.querySelector("#home-activities");if((!target&&!preview)||!configured)return;const rows=await readList("activities",where("published","==",true),orderBy("order"));rows.forEach(a=>activityRecords.set(a.id,a));const html=rows.map(a=>`<article class="experience-card"><img src="${safe(safeHttp(a.imageUrl)||fallbackImage)}" alt="${safe(a.name)}" loading="lazy"><div><p class="eyebrow">${safe(a.category||"Experience")}</p><h3>${safe(a.name)}</h3><p>${safe(a.shortDescription||a.description||"")}</p><button class="text-link" data-activity-details="${safe(a.id)}">Explore experience <span>↗</span></button><a class="text-link" href="/pages/contact.html?topic=${encodeURIComponent(a.name)}">Ask us about it</a></div></article>`).join("")||"<p class='empty-state'>No experiences are currently published.</p>";if(target)target.innerHTML=html;if(preview)preview.innerHTML=rows.slice(0,4).map(a=>`<article class="experience-card"><img src="${safe(safeHttp(a.imageUrl)||fallbackImage)}" alt="${safe(a.name)}" loading="lazy"><div><p class="eyebrow">${safe(a.category||"Experience")}</p><h3>${safe(a.name)}</h3><p>${safe(a.shortDescription||a.description||"")}</p><a class="text-link" href="/pages/activities.html">Discover more <span>↗</span></a></div></article>`).join("")||"<p class='empty-state'>No experiences are currently published.</p>";document.querySelectorAll("[data-activity-details]").forEach(b=>b.addEventListener("click",()=>showActivity(activityRecords.get(b.dataset.activityDetails))))}
function blogCard(post){return`<article class="blog-card"><a href="/pages/blog.html?id=${encodeURIComponent(post.id)}"><img src="${safe(safeHttp(post.imageUrl)||fallbackImage)}" alt="${safe(post.title)}" loading="lazy"></a><div><p class="eyebrow">${safe(post.category||"Field notes")} · ${safe(dateLabel(post.publishedAt||post.createdAt))}</p><h3><a href="/pages/blog.html?id=${encodeURIComponent(post.id)}">${safe(post.title)}</a></h3><p>${safe(post.description||post.excerpt||"")}</p><a class="text-link" href="/pages/blog.html?id=${encodeURIComponent(post.id)}">Read story <span>↗</span></a></div></article>`}
function dateLabel(value){if(!value)return"";const d=value.toDate?value.toDate():new Date(value);return Number.isNaN(d.getTime())?"":d.toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"})}
async function renderBlogs(){const target=document.querySelector("#blog-list"),preview=document.querySelector("#home-blogs");if((!target&&!preview)||!configured)return;const posts=await readList("blogs",where("published","==",true),orderBy("publishedAt","desc"));if(preview)preview.innerHTML=posts.slice(0,3).map(blogCard).join("")||"<p class='empty-state'>No stories have been published yet.</p>";if(target){const cats=[...new Set(posts.map(p=>p.category).filter(Boolean))];cats.forEach(c=>document.querySelector("#blog-category").insertAdjacentHTML("beforeend",`<option value="${safe(c)}">${safe(c)}</option>`));const filter=()=>{const cat=document.querySelector("#blog-category").value,q=document.querySelector("#blog-search").value.toLowerCase();const found=posts.filter(p=>(!cat||p.category===cat)&&(!q||`${p.title} ${p.description} ${p.body} ${p.category}`.toLowerCase().includes(q)));target.innerHTML=found.map(blogCard).join("")||"<p class='empty-state'>No stories match that search.</p>"};document.querySelector("#blog-category").addEventListener("change",filter);document.querySelector("#blog-search").addEventListener("input",filter);filter()}}
async function renderBlogDetail(){const target=document.querySelector("#blog-detail");if(!target||!configured)return;const id=new URLSearchParams(location.search).get("id");if(!id){target.innerHTML="<p class='empty-state'>Choose a story from the journal.</p>";return}const snap=await getDoc(doc(db,"blogs",id));if(!snap.exists()||!snap.data().published){target.innerHTML="<p class='empty-state'>This story is not available.</p>";return}const post={id:snap.id,...snap.data(),imageUrl:"/photos/valley.jpg"};document.title=`${post.title} | Jungle Valley`;target.innerHTML=`<p class="eyebrow">${safe(post.category||"Field notes")} · ${safe(dateLabel(post.publishedAt))}</p><h1>${safe(post.title)}</h1><p class="lead">${safe(post.description||"")}</p>${post.imageUrl?`<img class="blog-feature" src="${safe(safeHttp(post.imageUrl))}" alt="${safe(post.title)}">`:""}<div class="blog-body"></div><a class="text-link" href="/pages/blogs.html">← All stories</a>`;target.querySelector(".blog-body").textContent=post.body||""}
async function renderFaq(){const target=document.querySelector("#faq-list");if(!target||!configured)return;const faqs=await readList("faqs",where("published","==",true),orderBy("order"));target.innerHTML=faqs.map(f=>`<details><summary>${safe(f.question)}</summary><div>${safe(f.answer)}</div></details>`).join("")||"<p class='empty-state'>No FAQs have been published yet.</p>"}
function setupHeroCarousel(){const hero=document.querySelector("#hero"),title=document.querySelector("#hero-title"),desc=document.querySelector("#hero-description"),cta=document.querySelector("#hero-cta");if(!hero||!heroSlides.length)return;const paint=()=>{const slide=heroSlides[heroIndex],image=safeHttp(slide.imageUrl);if(image)hero.style.backgroundImage=`linear-gradient(90deg,#13291ed9 0%,#172c1d80 48%,#172c1d1c 100%),url("${image.replace(/"/g,"%22")}")`;if(slide.heading)title.textContent=slide.heading;if(slide.description)desc.textContent=slide.description;if(slide.ctaText)cta.innerHTML=`${safe(slide.ctaText)} <span>↗</span>`;if(slide.ctaLink)cta.href=safeLink(slide.ctaLink);const count=document.querySelector("#hero-slide-count");if(count)count.textContent=`${String(heroIndex+1).padStart(2,"0")} / ${String(heroSlides.length).padStart(2,"0")}`};const move=n=>{heroIndex=(heroIndex+n+heroSlides.length)%heroSlides.length;paint()};document.querySelector("#hero-prev")?.addEventListener("click",()=>move(-1));document.querySelector("#hero-next")?.addEventListener("click",()=>move(1));document.querySelector("#hero-pause")?.addEventListener("click",e=>{heroPaused=!heroPaused;e.currentTarget.textContent=heroPaused?"▶":"Ⅱ";if(heroPaused)clearInterval(heroTimer);else heroTimer=setInterval(()=>move(1),6000)});paint();if(heroSlides.length>1)heroTimer=setInterval(()=>{if(!heroPaused)move(1)},6000);else{const controls=document.querySelector(".hero-controls");controls?.classList.add("single-slide");controls?.querySelectorAll("button").forEach(b=>b.disabled=true)}}
function openContentDialog(title,html){let d=document.querySelector("#content-dialog");if(!d){d=document.createElement("dialog");d.id="content-dialog";d.className="content-dialog";d.innerHTML='<form method="dialog"><button class="icon-button" aria-label="Close">×</button><div class="content-dialog-body"></div></form>';document.body.append(d)}d.querySelector(".content-dialog-body").innerHTML=`<p class="eyebrow">Jungle Valley</p><h2>${safe(title)}</h2>${html}`;d.showModal()}
function showAccommodation(p){if(!p)return;const images=[p.imageUrl,...(Array.isArray(p.images)?p.images:[])].filter(Boolean).map(safeHttp).filter(Boolean);const amenities=Array.isArray(p.amenities)?p.amenities:[];openContentDialog(p.name,`${images[0]?`<img class="detail-cover" src="${safe(images[0])}" alt="${safe(p.name)}">`:""}<p>${safe(p.description||p.shortDescription||"")}</p>${p.availability?`<p><strong>Availability</strong> · ${safe(p.availability)}</p>`:""}${p.category?`<p><strong>Room category</strong> · ${safe(p.category)}</p>`:""}${p.price?`<p><strong>From</strong> · ₹${safe(p.price)} / night</p>`:""}${amenities.length?`<p><strong>Amenities</strong> · ${safe(amenities.join(" · "))}</p>`:""}<div class="dialog-photos">${images.slice(1).map(src=>`<img src="${safe(src)}" alt="${safe(p.name)} accommodation">`).join("")}</div><a class="button button-dark" href="/pages/booking.html?stay=${encodeURIComponent(p.id)}">Send booking enquiry <span>↗</span></a>`)}
function showActivity(a){if(!a)return;openContentDialog(a.name,`${a.imageUrl?`<img class="detail-cover" src="${safe(safeHttp(a.imageUrl))}" alt="${safe(a.name)}">`:""}<p>${safe(a.description||a.shortDescription||"")}</p>${a.duration?`<p><strong>Duration</strong> · ${safe(a.duration)}</p>`:""}<a class="button button-dark" href="/pages/contact.html?topic=${encodeURIComponent(a.name)}">Ask about this experience <span>↗</span></a>`)}

let analyticsInstance = null;
let analyticsSupportPromise = null;

async function track(type, metadata = {}) {
  // Respect the visitor's analytics consent.
  if (localStorage.getItem("jv-analytics-consent") !== "accepted") {
    return;
  }

  if (!configured || !app) return;

  const getId = (storage, key) => {
    let id = storage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      storage.setItem(key, id);
    }
    return id;
  };

  try {
    await addDoc(collection(db, "analytics"), {
      eventType: type,
      page: location.pathname,
      pageName: page,
      visitorId: getId(localStorage, "jv-visitor-id"),
      sessionId: getId(sessionStorage, "jv-session-id"),
      metadata,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.warn("Firestore analytics write failed:", error);
  }

  try {
    if (!analyticsSupportPromise) {
      analyticsSupportPromise = isSupported();
    }

    const supported = await analyticsSupportPromise;
    if (!supported) return;

    if (!analyticsInstance) {
      analyticsInstance = getAnalytics(app);
    }

    logEvent(analyticsInstance, type, {
      page_name: page,
      page_location: location.href,
      page_title: document.title,
      ...metadata
    });
  } catch (error) {
    console.warn("Google Analytics event skipped:", error);
  }
}

function initConsent() {
  if (localStorage.getItem("jv-analytics-consent")) return;

  const notice = document.createElement("aside");
  notice.className = "consent-notice";
  notice.setAttribute("aria-label", "Analytics preferences");

  notice.innerHTML = `
    <div>
      <strong>Your privacy matters</strong>
      <p>Allow anonymous usage analytics to help us improve the website. We never send form contents to analytics.</p>
    </div>
    <div class="consent-actions">
      <button data-consent="declined" class="button button-outline">Decline</button>
      <button data-consent="accepted" class="button button-dark">Allow analytics</button>
    </div>
  `;

  notice.addEventListener("click", (e) => {
    const choice = e.target.closest("[data-consent]")?.dataset.consent;
    if (!choice) return;

    localStorage.setItem("jv-analytics-consent", choice);
    notice.remove();
    if (choice === "accepted") track("page_view", { category: "navigation" });
  });

  document.body.append(notice);
}
function setBusy(form,busy){const button=form.querySelector("button[type=submit],button:not([type])");if(button){button.disabled=busy;button.dataset.originalText??=button.textContent;if(busy)button.textContent="Sending…";else button.textContent=button.dataset.originalText}}
function localToday(){const d=new Date();d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10)}
function initBookingDates(){const form=document.querySelector("#booking-form");if(!form)return;const checkIn=form.elements.checkIn,checkOut=form.elements.checkOut,min=localToday();checkIn.min=min;checkOut.min=checkIn.value?new Date(new Date(checkIn.value+"T00:00:00").getTime()+86400000).toISOString().slice(0,10):min;if(form.dataset.dateListeners)return;form.dataset.dateListeners="ready";checkIn.addEventListener("change",()=>{checkOut.min=checkIn.value?new Date(new Date(checkIn.value+"T00:00:00").getTime()+86400000).toISOString().slice(0,10):localToday();if(checkOut.value&&checkOut.value<=checkIn.value)checkOut.value=""});}
function bindForms() {
  const availability=document.querySelector('.availability-bar');
  if(availability){const start=availability.elements.checkIn,end=availability.elements.checkOut;start.min=localToday();end.min=localToday();availability.addEventListener('submit',e=>{end.setCustomValidity(end.value<=start.value?'Check-out must be after check-in.':'');if(!availability.reportValidity())e.preventDefault()});end.addEventListener('input',()=>end.setCustomValidity(''));start.addEventListener('change',()=>{end.min=start.value;end.setCustomValidity('')})}
  const booking=document.querySelector('#booking-form');
  if(booking){const params=new URLSearchParams(location.search);
    const rooms=Number(params.get("rooms")),interest=params.get("interest");
    booking.elements.message.value=[interest && "Interested in: "+interest,rooms>=1 && rooms<=10 && "Rooms requested: "+rooms].filter(Boolean).join("\n");
    for(const key of ['checkIn','checkOut','guests']){const value=params.get(key);if(value&&booking.elements[key])booking.elements[key].value=value}}
  initBookingDates();
  const topic=new URLSearchParams(location.search).get("topic");const contactSubject=document.querySelector('.enquiry-form [name="subject"]');if(topic&&contactSubject)contactSubject.value=`Experience enquiry: ${topic}`;
  document.querySelectorAll("#booking-form").forEach(form=>form.addEventListener("submit",async e=>{e.preventDefault();const msg=form.querySelector(".form-message");try{if(!configured)throw new Error("Booking enquiries are unavailable until Firebase is configured.");const data=Object.fromEntries(new FormData(form));if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))throw new Error("Enter a valid email address.");if(!/^\+?[0-9\s().-]{7,40}$/.test(data.phone))throw new Error("Enter a valid phone number.");if(data.checkIn<localToday())throw new Error("Check-in cannot be in the past.");if(data.checkOut<=data.checkIn)throw new Error("Check-out must be after check-in.");data.guests=Number(data.guests);data.accommodationName=propertyRecords.get(data.propertyId)?.name||"";data.status="pending";data.createdAt=serverTimestamp();data.updatedAt=serverTimestamp();let id=sessionStorage.getItem("jv-booking-id");if(!id){id=crypto.randomUUID();sessionStorage.setItem("jv-booking-id",id)}setBusy(form,true);await setDoc(doc(db,"bookings",id),data);await track("booking_submit",{category:"conversion"});form.reset();sessionStorage.removeItem("jv-booking-id");msg.textContent=`Booking enquiry received. Reference: ${id}. Status: Pending. This is not a confirmed reservation.`;initBookingDates()}catch(err){msg.textContent=showError(err)}finally{setBusy(form,false)}}));
  document.querySelectorAll(".enquiry-form").forEach(form=>form.addEventListener("submit",async e=>{e.preventDefault();const msg=form.querySelector(".form-message");try{if(!configured)throw new Error("Contact enquiries are unavailable until Firebase is configured.");const data=Object.fromEntries(new FormData(form));if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))throw new Error("Enter a valid email address.");if(!/^\+?[0-9\s().-]{7,40}$/.test(data.phone))throw new Error("Enter a valid phone number.");data.status="new";data.notes="";data.sourcePage=page;data.createdAt=serverTimestamp();setBusy(form,true);const result=await addDoc(collection(db,"enquiries"),data);await track("enquiry_submit",{category:"conversion"});form.reset();msg.textContent=`Thanks for reaching out. Your enquiry reference is ${result.id}. We’ll be in touch.`}catch(err){msg.textContent=showError(err)}finally{setBusy(form,false)}}));
  document.querySelectorAll(".feedback-form,.review-form").forEach(form=>form.addEventListener("submit",async e=>{e.preventDefault();const msg=form.querySelector(".form-message");try{if(!configured)throw new Error("Reviews are unavailable until Firebase is configured.");const data=Object.fromEntries(new FormData(form));data.rating=Number(data.rating);data.status="pending";data.createdAt=serverTimestamp();setBusy(form,true);await addDoc(collection(db,"reviews"),data);await track("feedback_submit",{category:"engagement"});form.reset();msg.textContent="Thank you for your feedback!"}catch(err){msg.textContent=showError(err)}finally{setBusy(form,false)}}));
  document.querySelectorAll(".subscribe-form").forEach(form=>form.addEventListener("submit",async e=>{e.preventDefault();const msg=form.querySelector(".form-message");try{if(!configured)throw new Error("Subscriptions are unavailable until Firebase is configured.");const email=String(new FormData(form).get("email")).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error("Enter a valid email address.");const id=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(email)).then(buf=>[...new Uint8Array(buf)].map(b=>b.toString(16).padStart(2,"0")).join(""));setBusy(form,true);await setDoc(doc(db,"subscriptions",id),{email,sourcePage:page,status:"active",createdAt:serverTimestamp()},{merge:false});await track("subscription_submit",{category:"conversion"});form.reset();msg.textContent="You’re subscribed. Thanks for joining us."}catch(err){msg.textContent=err.code==="permission-denied"?"This email is already subscribed.":showError(err)}finally{setBusy(form,false)}}));
  document.querySelectorAll(".unsubscribe-form").forEach(form=>form.addEventListener("submit",async e=>{e.preventDefault();const msg=form.querySelector(".form-message");try{if(!configured)throw new Error("Email preferences are unavailable until Firebase is configured.");const email=String(new FormData(form).get("email")).trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new Error("Enter a valid email address.");setBusy(form,true);await addDoc(collection(db,"unsubscribe_requests"),{email,createdAt:serverTimestamp(),status:"new"});await track("unsubscribe_request",{category:"engagement"});form.reset();msg.textContent="Your request has been received."}catch(err){msg.textContent=showError(err)}finally{setBusy(form,false)}}));
}
async function init() {
  initConsent();
  await renderContent();
  try {await Promise.all([renderProperties(),renderReviews(),renderAllReviews(),renderActivities(),renderBlogs(),renderFaq(),renderBlogDetail()])} catch(e){console.warn(showError(e))}
  bindForms();
  document.querySelectorAll("[data-property-details]").forEach(b=>b.addEventListener("click",()=>showAccommodation(propertyRecords.get(b.dataset.propertyDetails))));
  await track("page_view",{category:"navigation"});
  document.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{if(!a.href||new URL(a.href).origin!==location.origin)return;const target=new URL(a.href).pathname;if(a.closest(".hero,.page-hero"))track("banner_click",{category:"conversion"});else if(a.href.includes("?stay="))track("property_view",{category:"property"});else if(a.classList.contains("button"))track("button_click",{category:"conversion"});else track("navigation_click",{target})}));
  document.querySelector("[data-privacy-choices]")?.addEventListener("click",()=>{localStorage.removeItem("jv-analytics-consent");initConsent()});
}
init();
