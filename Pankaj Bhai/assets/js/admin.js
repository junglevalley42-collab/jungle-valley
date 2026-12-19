import { app, auth, db, configured, storage, storageConfigured } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js";
import { collection, getDocs, getDoc, doc, query, orderBy, limit, startAfter, documentId, where, addDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, getCountFromServer, writeBatch } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-functions.js";

const content=document.querySelector("#admin-content"), title=document.querySelector("#view-title"), dialog=document.querySelector("#edit-dialog"), fields=document.querySelector("#dialog-fields"), form=document.querySelector("#edit-form");
const confirmDialog=document.querySelector("#booking-confirm-dialog"),confirmForm=document.querySelector("#booking-confirm-form");
const functions=app?getFunctions(app):null;
const labels={overview:"Overview",bookings:"Bookings",enquiries:"Contact enquiries",reviews:"Reviews",accommodations:"Accommodations",legacyProperties:"Existing stays (legacy)",activities:"Activities",gallery:"Gallery",heroImages:"Hero images",banners:"Page banners",blogs:"Blogs",faqs:"FAQs",subscribers:"Subscribers",unsubscribeRequests:"Unsubscribe requests",settings:"Business & location settings",whatsappTemplates:"WhatsApp templates",managers:"Manager access",analytics:"Analytics"};
const collections={bookings:"bookings",enquiries:"enquiries",reviews:"reviews",accommodations:"accommodations",legacyProperties:"properties",activities:"activities",gallery:"gallery",heroImages:"heroImages",banners:"banners",blogs:"blogs",faqs:"faqs",subscribers:"subscriptions",unsubscribeRequests:"unsubscribe_requests",managers:"managerAccess",analytics:"analytics",login_activity:"login_activity"};
const permissions={bookings:["bookings.read","bookings.update"],enquiries:["enquiries.read","enquiries.update"],reviews:["reviews.manage"],accommodations:["accommodations.manage"],activities:["activities.manage"],gallery:["gallery.manage"],heroImages:["heroImages.manage"],banners:["banners.manage"],blogs:["blogs.manage"],faqs:["faqs.manage"],settings:["settings.manage"],analytics:["analytics.read"]};
const schemas={
 accommodations:[f("name","Name","text",true),f("roomCategory","Room category","text"),f("shortDescription","Short description","text"),f("description","Description","textarea"),f("price","Price per night (₹)","number"),f("capacity","Guest capacity","number"),f("availability","Availability information","text"),f("amenities","Amenities (comma separated)","text"),f("imageUrl","Cover image URL","url"),f("images","Additional image URLs (one per line)","textarea"),f("enabled","Published","checkbox"),f("order","Display order","number")],
 activities:[f("name","Activity name","text",true),f("category","Category","text"),f("shortDescription","Short description","text"),f("description","Description","textarea"),f("duration","Duration","text"),f("imageUrl","Image URL","url"),f("published","Published","checkbox"),f("order","Display order","number")],
 gallery:[f("title","Title","text",true),f("alt","Alt text","text"),f("category","Category","select",true,["resort","hotel","activities","nature","birds"]),f("imageUrl","Image URL","url",true),f("enabled","Published","checkbox"),f("order","Display order","number")],
 heroImages:[f("heading","Heading","text"),f("description","Description","textarea"),f("imageUrl","Image URL","url",true),f("ctaText","CTA button text","text"),f("ctaLink","CTA destination","text"),f("enabled","Published","checkbox"),f("order","Slide order","number")],
 banners:[f("page","Page key (about, properties, gallery, contact, activities, blogs)","text",true),f("heading","Heading","text"),f("description","Description","textarea"),f("imageUrl","Image URL","url"),f("ctaText","CTA button text","text"),f("ctaLink","CTA destination","text"),f("enabled","Enabled","checkbox")],
 blogs:[f("title","Title","text",true),f("category","Category","text"),f("description","Short description","text"),f("body","Article text","textarea",true),f("imageUrl","Featured image URL","url"),f("published","Published","checkbox"),f("publishedAt","Publication date","date")],
 faqs:[f("question","Question","text",true),f("answer","Answer","textarea",true),f("published","Published","checkbox"),f("order","Display order","number")],
 bookings:[f("status","Request status","select",true,["pending","contacted","waitlist","confirmed","rejected","cancelled"]),f("internalNotes","Internal notes","textarea")],
 enquiries:[f("status","Enquiry status","select",true,["new","contacted","resolved"]),f("notes","Internal notes","textarea")],
 reviews:[f("status","Review status","select",true,["pending","approved","rejected"]),f("name","Guest name","text"),f("rating","Rating","number"),f("message","Review","textarea")]
};
for (const [module, fields] of Object.entries(schemas)) {
  if (module !== "accommodations") {
    schemas[module] = fields.filter(field => !["imageUrl","images"].includes(field.key));
  }
}
function f(key,label,type="text",required=false,options=[]){return{key,label,type,required,options}}
schemas.legacyProperties=schemas.accommodations;
let user=null,isAdmin=false,managerPermissions={},active="overview",records=[],pageCursor=null,pageHasMore=false,search="",currentCollection="",currentColumns=[],pendingBooking=null,publicSettings={};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeWebUrl=v=>{try{const u=new URL(v);return["http:","https:"].includes(u.protocol)?u.href:""}catch{return""}};
const stamp=v=>{if(!v)return"—";const d=v.toDate?v.toDate():new Date(v);return Number.isNaN(d.getTime())?"—":d.toLocaleString()};
const dateValue=v=>{if(!v)return"";const d=v.toDate?v.toDate():new Date(v);return Number.isNaN(d.getTime())?"":d.toISOString().slice(0,10)};
const allowed=(view,action="read")=>{const permissionView=view==="whatsappTemplates"?"settings":view;return isAdmin||permissions[permissionView]?.some(p=>managerPermissions[p]===true&&(action!=="write"||!p.endsWith(".read")))};
function stat(label,value){return`<article class="stat-card"><span>${esc(label)}</span><strong>${Number(value||0).toLocaleString()}</strong></article>`}
function fieldHtml(item,data){const v=data[item.key];if(item.key==="images")return`<div class="dialog-field"><label for="additional-images">${item.label}</label><textarea id="additional-images" name="images">${esc(Array.isArray(v)?v.join("\n"):v||"")}</textarea><label class="upload-label">Upload additional images<input type="file" accept="image/*" multiple data-upload-additional-images></label><small class="muted" data-upload-note>Paste public image URLs or upload images.</small></div>`;if(item.type==="checkbox")return`<label class="dialog-field"><span><input type="checkbox" name="${item.key}" ${v?"checked":""}> ${item.label}</span></label>`;if(item.type==="textarea")return`<label class="dialog-field">${item.label}<textarea name="${item.key}" ${item.required?"required":""}>${esc(Array.isArray(v)?v.join("\n"):v||"")}</textarea></label>`;if(item.type==="select")return`<label class="dialog-field">${item.label}<select name="${item.key}" ${item.required?"required":""}>${item.options.map(o=>`<option value="${esc(o)}" ${o===v?"selected":""}>${esc(o)}</option>`).join("")}</select></label>`;return`<label class="dialog-field">${item.label}<input name="${item.key}" type="${item.type}" value="${esc(item.type==="date"?dateValue(v):Array.isArray(v)?v.join(", "):v||"")}" ${item.required?"required":""}></label>`}
async function getPage(name,after=null,count=25){const byId=["managerAccess","banners"].includes(name);const opts=[byId?orderBy(documentId()):orderBy("createdAt","desc")];if(after)opts.push(startAfter(after));const snap=await getDocs(query(collection(db,name),...opts,limit(count)));return{items:snap.docs.map(d=>({id:d.id,...d.data()})),cursor:snap.docs.at(-1)||null,more:snap.docs.length===count}}
async function getCount(name,...filters){const snap=await getCountFromServer(query(collection(db,name),...filters));return snap.data().count}
function badge(status){const cl=["pending","new","waitlist","rejected","cancelled"].includes(status)?"pending":"";return`<span class="badge ${cl}">${esc(status||"—")}</span>`}
function actions(item,view){
  const out=[];
  if(["bookings","enquiries"].includes(view))out.push(`<button data-action="details" data-record-view="${view}" data-id="${esc(item.id)}">Details</button>`);
  if(view==="bookings"&&allowed(view,"write")){
    if(item.status!=="confirmed")out.push(`<button data-action="confirm-booking" data-id="${esc(item.id)}">Confirm</button>`);
    if(!["rejected","cancelled"].includes(item.status))out.push(`<button data-action="set-booking-status" data-status="rejected" data-id="${esc(item.id)}">Reject</button>`);
    if(item.status!=="cancelled")out.push(`<button data-action="set-booking-status" data-status="cancelled" data-id="${esc(item.id)}">Cancel</button>`);
  }
  if(view==="reviews"&&allowed(view,"write")){
    if(item.status!=="approved")out.push(`<button data-action="approve" data-id="${esc(item.id)}">Approve</button>`);
    if(item.status!=="rejected")out.push(`<button data-action="reject" data-id="${esc(item.id)}">Reject</button>`);
  }
  if(view==="unsubscribeRequests"){
    if(item.status!=="processed")out.push(`<button data-action="process-unsubscribe" data-id="${esc(item.id)}">Process</button>`);
    out.push(`<button class="danger" data-action="delete" data-id="${esc(item.id)}">Dismiss</button>`);
    return`<div class="row-actions">${out.join("")}</div>`;
  }
  if(allowed(view,"write")&&["accommodations","legacyProperties","activities","gallery","heroImages","banners","blogs","faqs","bookings","enquiries","reviews","managers"].includes(view))out.push(`<button data-action="edit" data-id="${esc(item.id)}">Edit</button>`);
  if(allowed(view,"write")&&["accommodations","legacyProperties","activities","gallery","heroImages","banners","blogs","faqs","enquiries","reviews","subscribers"].includes(view))out.push(`<button class="danger" data-action="delete" data-id="${esc(item.id)}">Delete</button>`);
  return`<div class="row-actions">${out.join("")}</div>`;
}
function table(items,view,cols){if(!items.length)return`<div class="empty-state">No records found.</div>`;return`<div class="table-wrap"><table><thead><tr>${cols.map(c=>`<th>${c.label}</th>`).join("")}<th>Actions</th></tr></thead><tbody>${items.map(item=>`<tr>${cols.map(c=>`<td>${c.value?c.value(item):esc(item[c.key])}</td>`).join("")}<td>${actions(item,view)}</td></tr>`).join("")}</tbody></table></div>`}
function addButton(view){return allowed(view,"write")&&["accommodations","activities","gallery","heroImages","banners","blogs","faqs","managers"].includes(view)?`<button class="button" data-action="add">Add new</button>`:""}
function searchBar(view){return`<div class="toolbar"><input id="search-records" type="search" placeholder="Search ${esc(labels[view].toLowerCase())}" value="${esc(search)}">${addButton(view)}<button class="button button-outline" data-action="refresh">Refresh</button></div>`}
async function dashboard(){if(!isAdmin){content.innerHTML=`<section class="panel"><h2>Your access</h2><p class="muted">Choose a module from the navigation to view the data your administrator has shared with you.</p></section>`;return}content.innerHTML="<p class='empty-state'>Loading dashboard…</p>";const [bookings,enquiries,reviews,events,bookCount,pendingBook,enquiryCount,reviewCount,pendingReview,galleryCount,blogsCount,subscriberCount,logins]=await Promise.all([getPage("bookings",null,6),getPage("enquiries",null,6),getPage("reviews",null,6),getPage("analytics",null,8),getCount("bookings"),getCount("bookings",where("status","==","pending")),getCount("enquiries"),getCount("reviews"),getCount("reviews",where("status","==","pending")),Promise.resolve(0),getCount("blogs",where("published","==",true)),getCount("subscriptions",where("status","==","active")),getPage("login_activity",null,5)]);records=[...bookings.items.map(x=>({...x,__view:"bookings"})),...enquiries.items.map(x=>({...x,__view:"enquiries"}))];content.innerHTML=`<div class="stats-grid">${stat("Total bookings",bookCount)}${stat("Pending requests",pendingBook)}${stat("Contact enquiries",enquiryCount)}${stat("Total reviews",reviewCount)}${stat("Pending reviews",pendingReview)}${stat("Published blog posts",blogsCount)}${stat("Newsletter subscribers",subscriberCount)}</div><div class="dashboard-columns"><section class="panel"><div class="panel-header"><h2>Recent booking requests</h2><button class="button button-outline" data-view="bookings">View all</button></div>${table(bookings.items,"bookings",[{label:"Guest",key:"name"},{label:"Stay",key:"accommodationName"},{label:"Dates",value:x=>`${esc(x.checkIn||"—")} → ${esc(x.checkOut||"—")}`},{label:"Status",value:x=>badge(x.status)}])}</section><section class="panel"><div class="panel-header"><h2>Recent contact enquiries</h2><button class="button button-outline" data-view="enquiries">View all</button></div>${table(enquiries.items,"enquiries",[{label:"Name",key:"name"},{label:"Subject",key:"subject"},{label:"Submitted",value:x=>stamp(x.createdAt)}])}</section><section class="panel"><div class="panel-header"><h2>Recent activity</h2><button class="button button-outline" data-view="analytics">View analytics</button></div>${table(events.items,"analytics",[{label:"Event",key:"eventType"},{label:"Page",key:"pageName"},{label:"When",value:x=>stamp(x.createdAt)}])}</section><section class="panel"><div class="panel-header"><h2>Admin sign-ins</h2></div>${table(logins.items,"login_activity",[{label:"Account",key:"email"},{label:"Time",value:x=>stamp(x.createdAt)}])}</section></div>`}
function columnsFor(view){return{
 bookings:[{label:"Guest",key:"name"},{label:"Email",key:"email"},{label:"Stay",key:"accommodationName"},{label:"Dates",value:x=>`${esc(x.checkIn||"—")} → ${esc(x.checkOut||"—")}`},{label:"Guests",key:"guests"},{label:"Rooms",key:"rooms"},{label:"Status",value:x=>badge(x.status)},{label:"Submitted",value:x=>stamp(x.createdAt)}],
 enquiries:[{label:"Name",key:"name"},{label:"Subject",key:"subject"},{label:"Phone",key:"phone"},{label:"Status",value:x=>badge(x.status)},{label:"Submitted",value:x=>stamp(x.createdAt)}],
 reviews:[{label:"Guest",key:"name"},{label:"Rating",key:"rating"},{label:"Review",value:x=>esc((x.message||"").slice(0,75))},{label:"Status",value:x=>badge(x.status)},{label:"Submitted",value:x=>stamp(x.createdAt)}],
 accommodations:[{label:"Name",key:"name"},{label:"Category",key:"roomCategory"},{label:"Price",value:x=>x.price?`₹${esc(x.price)}`:"—"},{label:"Published",value:x=>x.enabled?"Yes":"No"}],
 legacyProperties:[{label:"Name",key:"name"},{label:"Category",key:"roomCategory"},{label:"Price",value:x=>x.price?`₹${esc(x.price)}`:"—"},{label:"Published",value:x=>x.enabled?"Yes":"No"}],
 activities:[{label:"Activity",key:"name"},{label:"Category",key:"category"},{label:"Published",value:x=>x.published?"Yes":"No"}],
 gallery:[{label:"Title",key:"title"},{label:"Category",key:"category"},{label:"Image",value:x=>safeWebUrl(x.imageUrl)?`<a href="${esc(safeWebUrl(x.imageUrl))}" target="_blank" rel="noopener">Preview ↗</a>`:"—"},{label:"Published",value:x=>x.enabled?"Yes":"No"}],
 heroImages:[{label:"Heading",key:"heading"},{label:"Image",value:x=>safeWebUrl(x.imageUrl)?`<a href="${esc(safeWebUrl(x.imageUrl))}" target="_blank" rel="noopener">Preview ↗</a>`:"—"},{label:"Order",key:"order"},{label:"Enabled",value:x=>x.enabled?"Yes":"No"}],
 banners:[{label:"Page",key:"page"},{label:"Heading",key:"heading"},{label:"Enabled",value:x=>x.enabled?"Yes":"No"}],
 blogs:[{label:"Title",key:"title"},{label:"Category",key:"category"},{label:"Published",value:x=>x.published?"Yes":"No"},{label:"Date",value:x=>stamp(x.publishedAt)}],
 faqs:[{label:"Question",key:"question"},{label:"Published",value:x=>x.published?"Yes":"No"},{label:"Order",key:"order"}],
 subscribers:[{label:"Email",key:"email"},{label:"Source",key:"sourcePage"},{label:"Subscribed",value:x=>stamp(x.createdAt)}],
 unsubscribeRequests:[{label:"Email",key:"email"},{label:"Requested",value:x=>stamp(x.createdAt)},{label:"Status",value:x=>badge(x.status||"new")}],
 managers:[{label:"Email",key:"email"},{label:"UID",key:"id"},{label:"Active",value:x=>x.active?"Yes":"No"},{label:"Permissions",value:x=>Object.keys(x.permissions||{}).filter(k=>x.permissions[k]).join(", ")}],
 analytics:[{label:"Event",key:"eventType"},{label:"Page",key:"page"},{label:"Visitor",key:"visitorId"},{label:"Category",value:x=>x.metadata?.category||"—"},{label:"Time",value:x=>stamp(x.createdAt)}]
}[view]||[]}
async function listView(view){if(view==="gallery"){content.innerHTML='<section class="panel"><h2>Google Photos album</h2><p>Publish gallery photos through the connected Google Photos app.</p><a href="/pages/gallery.html">Open gallery</a></section>';return}if(!allowed(view)){content.innerHTML="<section class='panel'><h2>Access not granted</h2><p class='muted'>Your manager account doesn’t have permission to view this module.</p></section>";return}const col=collections[view];if(!col)return;content.innerHTML="<p class='empty-state'>Loading records…</p>";const first=await getPage(col);records=first.items;pageCursor=first.cursor;pageHasMore=first.more;currentCollection=col;currentColumns=columnsFor(view);search="";let html=`<section class="panel"><div class="panel-header"><div><h2>${labels[view]}</h2><p class="muted">25 records per page. Search filters the loaded pages.</p></div>${view==="subscribers"?'<button class="button button-outline" data-action="export">Export all subscribers</button>':""}</div>${searchBar(view)}<div id="record-table">${table(records,view,currentColumns)}</div><div class="toolbar"><button id="load-next" class="button button-outline" ${pageHasMore?"":"hidden"}>Load next 25</button></div>${filtersMarkup(view)}</section>`;content.innerHTML=html;bindList(view)}
function filtersMarkup(view){if(view==="bookings")return`<div class="toolbar"><select id="status-filter"><option value="">All statuses</option>${["pending","contacted","waitlist","confirmed","rejected","cancelled"].map(x=>`<option>${x}</option>`).join("")}</select><input id="date-from" type="date" aria-label="From"><input id="date-to" type="date" aria-label="To"></div>`;if(view==="enquiries"||view==="reviews")return`<div class="toolbar"><select id="status-filter"><option value="">All statuses</option>${(view==="reviews"?["pending","approved","rejected"]:["new","contacted","resolved"]).map(x=>`<option>${x}</option>`).join("")}</select><input id="date-from" type="date" aria-label="From"><input id="date-to" type="date" aria-label="To"></div>`;if(view==="analytics")return`<div class="toolbar"><select id="event-filter"><option value="">All event types</option>${["page_view","navigation_click","button_click","property_view","banner_click","whatsapp_click","gallery_open","booking_submit","enquiry_submit","feedback_submit","subscription_submit"].map(x=>`<option value="${x}">${x.replaceAll("_"," ")}</option>`).join("")}</select><select id="category-filter"><option value="">All categories</option>${["navigation","conversion","property","contact","engagement"].map(x=>`<option>${x}</option>`).join("")}</select><input id="date-from" type="date" aria-label="From"><input id="date-to" type="date" aria-label="To"></div>`;return""}
function applyFilters(view){let rows=records.slice();if(search)rows=rows.filter(x=>JSON.stringify(x).toLowerCase().includes(search));const status=document.querySelector("#status-filter")?.value,event=document.querySelector("#event-filter")?.value,category=document.querySelector("#category-filter")?.value,from=document.querySelector("#date-from")?.value,to=document.querySelector("#date-to")?.value;if(status)rows=rows.filter(x=>x.status===status);if(event)rows=rows.filter(x=>x.eventType===event);if(category)rows=rows.filter(x=>x.metadata?.category===category);if(from||to)rows=rows.filter(x=>{const d=x.createdAt?.toDate?.()||new Date(x.createdAt||0);return(!from||d>=new Date(from))&&(!to||d<new Date(`${to}T23:59:59`))});document.querySelector("#record-table").innerHTML=table(rows,view,currentColumns)}
function bindList(view){document.querySelector("#search-records")?.addEventListener("input",e=>{search=e.target.value.toLowerCase();applyFilters(view)});["#status-filter","#event-filter","#category-filter","#date-from","#date-to"].forEach(s=>document.querySelector(s)?.addEventListener("change",()=>applyFilters(view)));document.querySelector("#load-next")?.addEventListener("click",async e=>{e.currentTarget.disabled=true;try{const next=await getPage(currentCollection,pageCursor);records.push(...next.items);pageCursor=next.cursor;pageHasMore=next.more;applyFilters(view);e.currentTarget.hidden=!pageHasMore}catch(err){alert(err.message)}finally{e.currentTarget.disabled=false}})}
function normalizeImageUrl(v){const url=String(v||"").trim(),match=url.match(/drive\.google\.com\/file\/d\/([^/]+)/);return safeWebUrl(match?`https://drive.google.com/uc?export=view&id=${match[1]}`:url)}
function showDetails(view,item){
  document.querySelector("#dialog-title").textContent=view==="bookings"?"Booking request details":"Contact enquiry details";
  const pairs=view==="bookings"
    ?[["Guest",item.name],["Email",item.email],["Phone",item.phone],["Accommodation",item.accommodationName],["Check-in",item.checkIn],["Check-out",item.checkOut],["Guests",item.guests],["Rooms",item.rooms||1],["Status",item.status],["WhatsApp updates consent",item.whatsappConsent?"Yes":"No"],["Reference",item.referenceId||item.id],["Submitted",stamp(item.createdAt)],["Message",item.message],["Internal notes",item.internalNotes]]
    :[["Name",item.name],["Email",item.email],["Phone",item.phone],["Subject",item.subject],["Source page",item.sourcePage],["Status",item.status],["Submitted",stamp(item.createdAt)],["Message",item.message],["Internal notes",item.notes]];
  fields.innerHTML=`<dl class="detail-list">${pairs.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v||"—")}</dd></div>`).join("")}</dl>${view==="bookings"?'<section class="booking-history"><h3>Status history</h3><div data-booking-history>Loading history…</div></section><section class="booking-history"><h3>WhatsApp delivery</h3><div data-whatsapp-history>Loading message status…</div></section>':""}`;
  document.querySelector("#save-record").hidden=true;dialog.showModal();
  dialog.addEventListener("close",()=>document.querySelector("#save-record").hidden=false,{once:true});
  if(view==="bookings"){
    const history=fields.querySelector("[data-booking-history]");
    getDocs(query(collection(db,"bookings",item.id,"statusHistory"),orderBy("createdAt","desc"),limit(20))).then(snap=>{
      history.innerHTML=snap.empty?"No status changes recorded.":`<ol>${snap.docs.map(row=>{const h=row.data();return`<li><strong>${esc(h.status)}</strong><span>${esc(stamp(h.createdAt))}</span><small>${esc(h.actorEmail||h.actorUid||"Admin")}</small></li>`}).join("")}</ol>`;
    }).catch(error=>{console.error("Could not load booking status history.",error);history.textContent="Status history is unavailable."});
    const whatsappHistory=fields.querySelector("[data-whatsapp-history]");
    getDocs(query(collection(db,"whatsapp_messages"),where("bookingId","==",item.id),limit(10))).then(snap=>{
      whatsappHistory.innerHTML=snap.empty?"No WhatsApp messages have been requested.":`<ol>${snap.docs.map(row=>{const message=row.data();return`<li><strong>${esc(message.status||"unknown")}</strong><span>${esc(stamp(message.updatedAt||message.createdAt))}</span><small>${esc(message.type||"WhatsApp")} · ${esc(message.error||"")}</small></li>`}).join("")}</ol>`;
    }).catch(error=>{console.error("Could not load WhatsApp delivery status.",error);whatsappHistory.textContent="WhatsApp delivery status is unavailable."});
  }
}
function openEditor(view,item={}){if(!allowed(view,"write")){alert("Your role cannot edit this module.");return}form.dataset.view=view;form.dataset.id=item.id||"";form.dataset.oldStoragePath=item.storagePath||"";document.querySelector("#dialog-title").textContent=item.id?`Edit ${labels[view].replace(/s$/i,"")}`:`Add ${labels[view].replace(/s$/i,"")}`;if(view==="managers"){fields.innerHTML=`<label class="dialog-field">Firebase Auth UID<input name="uid" value="${esc(item.id||"")}" ${item.id?"readonly":"required"}></label><label class="dialog-field">Manager email<input type="email" name="email" value="${esc(item.email||"")}" required></label><label class="dialog-field"><span><input type="checkbox" name="active" ${item.active===false?"":"checked"}> Access active</span></label><p class="muted">Create the manager’s sign-in user in Firebase Authentication first. Permissions are enforced by Firestore Rules.</p>${Object.entries(permissions).flatMap(([module,perms])=>perms.map(p=>`<label class="dialog-field"><span><input type="checkbox" name="perm:${p}" ${(item.permissions||{})[p]?"checked":""}> ${esc(labels[module])} · ${p.endsWith(".update")?"Update":"Manage / read"}</span></label>`)).join("")}`;dialog.showModal();return}fields.innerHTML=(schemas[view]||[]).map(x=>fieldHtml(x,item)).join("");if(view==="bookings"||view==="enquiries"||view==="reviews"){fields.insertAdjacentHTML("afterbegin",`<div class="detail-summary">${view==="bookings"?`<p><strong>Guest:</strong> ${esc(item.name)} · ${esc(item.email)} · ${esc(item.phone)}</p><p><strong>Stay:</strong> ${esc(item.accommodationName||item.propertyId)} · ${esc(item.checkIn)} → ${esc(item.checkOut)} · ${esc(item.guests)} guests</p><p>${esc(item.message)}</p>`:view==="enquiries"?`<p><strong>From:</strong> ${esc(item.name)} · ${esc(item.email)} · ${esc(item.phone)}</p><p><strong>Subject:</strong> ${esc(item.subject)}</p><p>${esc(item.message)}</p>`:`<p>${esc(item.message)} · ${esc(item.name)} · ${esc(item.rating)} / 5</p>`}</div>`)}
  fields.querySelectorAll('input[type="url"]').forEach(input=>attachImageControls(input,item));dialog.showModal()}
function normalizeWhatsAppNumber(value,countryCode=""){
  const raw=String(value||"").trim(),digits=raw.replace(/\D/g,"");
  if(raw.startsWith("+"))return digits;
  const country=String(countryCode||"").replace(/\D/g,"");
  if(!digits||!country)return"";
  const local=digits.replace(/^0+/,"");
  return local.startsWith(country)?local:`${country}${local}`;
}
async function saveBookingStatus(item,status,internalNotes){
  if(!allowed("bookings","write"))throw new Error("Access denied.");
  if(!["pending","contacted","waitlist","confirmed","rejected","cancelled"].includes(status))throw new Error("Invalid booking status.");
  const previousStatus=item.status||"pending";
  if(previousStatus===status){
    if(internalNotes!==undefined&&internalNotes!==item.internalNotes)await updateDoc(doc(db,"bookings",item.id),{internalNotes,updatedAt:serverTimestamp()});
    return;
  }
  const bookingRef=doc(db,"bookings",item.id),historyRef=doc(collection(db,"bookings",item.id,"statusHistory"));
  const changes={status,statusEventId:historyRef.id,updatedAt:serverTimestamp()};
  if(internalNotes!==undefined)changes.internalNotes=internalNotes;
  const batch=writeBatch(db);
  batch.update(bookingRef,changes);
  batch.set(historyRef,{status,previousStatus,actorUid:user.uid,actorEmail:user.email||"",createdAt:serverTimestamp()});
  await batch.commit();
}
async function openBookingConfirmation(item,internalNotes){
  if(!allowed("bookings","write"))throw new Error("Access denied.");
  pendingBooking={...item,...(internalNotes===undefined?{}:{internalNotes})};
  let settingsWarning="";
  try{const snapshot=await getDoc(doc(db,"settings","public"));publicSettings=snapshot.data()||{}}
  catch(error){console.error("Could not load WhatsApp settings.",error);publicSettings={};settingsWarning=" WhatsApp settings could not be loaded."}
  const result=document.querySelector("#booking-confirm-result"),checkbox=document.querySelector("#share-confirmation-whatsapp"),consent=document.querySelector("#booking-confirm-consent");
  document.querySelector("#booking-confirm-details").innerHTML=`<dl class="detail-list"><div><dt>Guest</dt><dd>${esc(item.name)}</dd></div><div><dt>Accommodation</dt><dd>${esc(item.accommodationName||item.propertyId)}</dd></div><div><dt>Dates</dt><dd>${esc(item.checkIn)} → ${esc(item.checkOut)}</dd></div><div><dt>Guests and rooms</dt><dd>${esc(item.guests)} guests · ${esc(item.rooms||1)} rooms</dd></div><div><dt>Reference</dt><dd>${esc(item.referenceId||item.id)}</dd></div></dl>`;
  checkbox.checked=false;checkbox.disabled=item.whatsappConsent!==true;
  consent.textContent=item.whatsappConsent===true?`${publicSettings.whatsapp?.apiEnabled?"The customer opted in to WhatsApp updates. Selecting the checkbox will send via the configured Cloud API.":"The customer opted in to WhatsApp booking updates. Select the checkbox to prepare a manual confirmation. No message is sent automatically."}${settingsWarning}`:`The customer did not opt in to WhatsApp updates. The confirmation will be saved without a WhatsApp message.${settingsWarning}`;
  result.textContent="";
  confirmDialog.showModal();
}
confirmForm.addEventListener("submit",async event=>{
  event.preventDefault();
  const button=document.querySelector("#confirm-booking-button"),result=document.querySelector("#booking-confirm-result"),checkbox=document.querySelector("#share-confirmation-whatsapp");
  if(!pendingBooking||button.disabled)return;
  button.disabled=true;button.textContent="Saving…";
  try{
    await saveBookingStatus(pendingBooking,"confirmed",pendingBooking.internalNotes);
    result.textContent="Booking confirmed. No WhatsApp message has been sent.";
    if(pendingBooking.whatsappConsent===true&&checkbox.checked){
      const wa=publicSettings.whatsapp||{},number=normalizeWhatsAppNumber(pendingBooking.phone,wa.countryCode);
      if(number){
        const values={customerName:pendingBooking.name||"",customerPhone:pendingBooking.phone||"",customerEmail:pendingBooking.email||"",accommodationName:pendingBooking.accommodationName||pendingBooking.propertyId||"",checkIn:pendingBooking.checkIn||"",checkOut:pendingBooking.checkOut||"",guests:pendingBooking.guests||"",rooms:pendingBooking.rooms||1,message:pendingBooking.message||"",bookingReference:pendingBooking.referenceId||pendingBooking.id,resortName:publicSettings.branding?.name||"Jungle Valley"};
        const templates=wa.templates||{},template=templates.bookingConfirmation||"Hello {customerName}, your booking at {resortName} is confirmed. Accommodation: {accommodationName}. Dates: {checkIn} to {checkOut}. Guests: {guests}, rooms: {rooms}. Reference: {bookingReference}.";
        const message=String(template).replace(/\{(\w+)\}/g,(_,key)=>String(values[key]??""));
        const href=`https://wa.me/${number}?text=${encodeURIComponent(message)}`;
        if(wa.apiEnabled){
          try{
            if(!functions)throw new Error("Firebase Functions is not configured.");
            const sendBookingWhatsApp=httpsCallable(functions,"sendBookingWhatsApp");
            const response=await sendBookingWhatsApp({bookingId:pendingBooking.id,type:"confirmation"});
            result.textContent=response.data?.status!=="accepted"?"Booking confirmed, but the WhatsApp API did not confirm acceptance.":response.data?.trackingStatus==="unavailable"?"Booking confirmed. Meta accepted the WhatsApp message, but its delivery tracking could not be saved.":"Booking confirmed. WhatsApp API accepted the request; delivery is not confirmed yet.";
          }catch(error){
            console.error("WhatsApp Cloud API request failed.",error);
            result.innerHTML=`Booking confirmed. WhatsApp API request failed (${esc(error.message||"unknown error")}); delivery may be unconfirmed. Verify message status before retrying. <a class="button button-outline" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Prepare a manual WhatsApp message</a>`;
          }
        }else result.innerHTML=`Booking confirmed. No message was sent. <a class="button button-outline" href="${esc(href)}" target="_blank" rel="noopener noreferrer">Open WhatsApp to send confirmation</a>`;
      }else result.textContent="Booking confirmed, but a manual WhatsApp link could not be prepared. Add a country calling code in Business & location settings or use an international phone number.";
    }
    try{await render("bookings")}catch(error){console.error("Booking was confirmed, but the list could not be refreshed.",error);result.textContent+=" Please refresh the bookings list."}
  }catch(error){result.textContent=`Could not confirm the booking: ${error.message}`;}
  finally{button.disabled=false;button.textContent="Confirm booking";}
});
confirmDialog.addEventListener("click",event=>{if(event.target.closest("[data-close-confirm]"))confirmDialog.close()});
function attachImageControls(input,item){input.dataset.storagePath=item.storagePath||"";const wrap=document.createElement("div");wrap.className="image-preview-wrap";wrap.innerHTML='<img class="field-image-preview" alt="Image preview" hidden><small class="muted">Paste a public image URL or upload an image.</small><label class="upload-label">Upload image<input type="file" accept="image/*"></label>';input.closest("label").append(wrap);const img=wrap.querySelector("img"),note=wrap.querySelector("small"),file=wrap.querySelector("input[type=file]");const preview=()=>{const url=normalizeImageUrl(input.value);if(!url){img.hidden=true;note.textContent="Paste a public image URL or upload an image.";return}img.hidden=false;img.onload=()=>note.textContent="Image preview ready.";img.onerror=()=>{img.hidden=true;note.textContent="The link is not a direct public image. Try a direct URL."};img.src=url};input.addEventListener("input",()=>{if(!input.dataset.fromUpload)input.dataset.storagePath="";preview()});if(input.value)preview();file.addEventListener("change",()=>uploadImage(file,input,note))}
async function uploadImage(fileInput,urlInput,note){const file=fileInput.files?.[0];if(!file)return;if(!storageConfigured){note.textContent="Storage is not configured. Add the bucket and use a Blaze project to upload.";return}if(!file.type.startsWith("image/")||file.size>10*1024*1024){note.textContent="Select an image under 10 MB.";return}try{note.textContent="Uploading…";const type=form.dataset.view,path=`site-images/${type}/${user.uid}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;await uploadBytes(storageRef(storage,path),file,{contentType:file.type,cacheControl:"public,max-age=31536000"});urlInput.value=await getDownloadURL(storageRef(storage,path));urlInput.dataset.storagePath=path;urlInput.dataset.fromUpload="1";urlInput.dispatchEvent(new Event("input"));delete urlInput.dataset.fromUpload;note.textContent="Uploaded. Save the record to publish this image."}catch(e){note.textContent=e.code==="storage/unauthorized"?"Upload permission denied for this role.":e.message}}
async function saveRecord(e){if(e.submitter?.id!=="save-record")return;e.preventDefault();const view=form.dataset.view,id=form.dataset.id;try{if(view==="managers"){if(!isAdmin)throw new Error("Only admins can assign manager access.");const uid=form.elements.uid.value.trim();if(!uid)throw new Error("Enter the manager’s Firebase Auth UID.");const perms={};Object.keys(permissions).flatMap(k=>permissions[k]).forEach(p=>perms[p]=form.elements[`perm:${p}`].checked);await setDoc(doc(db,"managerAccess",uid),{email:form.elements.email.value.trim(),active:form.elements.active.checked,permissions:perms,updatedAt:serverTimestamp(),...(id?{}:{createdAt:serverTimestamp()})},{merge:true});dialog.close();await render("managers");return}
 const payload={};for(const fld of schemas[view]){const input=form.elements[fld.key],v=input?.value;if(fld.type==="checkbox")payload[fld.key]=input.checked;else if(fld.type==="number")payload[fld.key]=v?Number(v):0;else if(fld.type==="date")payload[fld.key]=v?new Date(`${v}T12:00:00`):null;else if(fld.key==="amenities"||fld.key==="images")payload[fld.key]=String(v||"").split(/[\n,]+/).map(x=>x.trim()).filter(Boolean).map(x=>fld.key==="images"?normalizeImageUrl(x):x).filter(Boolean);else if(fld.type==="url")payload[fld.key]=normalizeImageUrl(v);else payload[fld.key]=v||"";if(fld.required&&!payload[fld.key])throw new Error(`${fld.label} is required and must be a public HTTP(S) value.`);if(fld.type==="url"&&v&&!payload[fld.key])throw new Error(`${fld.label} must be a public HTTP(S) URL.`)}
  const imageInput=fields.querySelector('input[name="imageUrl"]');if(view==="blogs"&&payload.published&&!payload.publishedAt)payload.publishedAt=serverTimestamp();payload.updatedAt=serverTimestamp();const col=collections[view];
  if(view==="banners"){const pageKey=payload.page;if(!/^[a-z0-9-]+$/i.test(pageKey))throw new Error("Use a simple page key such as about or contact.");const snap=await getDoc(doc(db,"settings","public")),old=snap.data()||{},bannerRecord={...payload};if(!id)bannerRecord.createdAt=serverTimestamp();await setDoc(doc(db,"settings","public"),{...old,banners:{...(old.banners||{}),[pageKey]:payload},updatedAt:serverTimestamp()},{merge:true});await setDoc(doc(db,"banners",pageKey),bannerRecord,{merge:true})}
  else if(view==="bookings"&&id){
    const existing=records.find(record=>record.id===id)||{id,status:"pending"};
    if(payload.status==="confirmed"&&existing.status!=="confirmed"){dialog.close();await openBookingConfirmation({...existing,...payload},payload.internalNotes);return}
    await saveBookingStatus(existing,payload.status,payload.internalNotes);
  }
  else if(id)await updateDoc(doc(db,col,id),payload);else await addDoc(collection(db,col),{...payload,createdAt:serverTimestamp()});
  dialog.close();await render(view)
 }catch(err){form.querySelector(".form-message").textContent=err.message}}
async function uploadAdditionalImages(fileInput,urlInput,note){const files=[...fileInput.files||[]];if(!files.length)return;if(!storageConfigured){note.textContent="Storage is not configured. Add the bucket and use a Blaze project to upload.";return}if(files.some(file=>!file.type.startsWith("image/")||file.size>=10*1024*1024)){note.textContent="Select image files under 10 MB each.";fileInput.value="";return}const existing=urlInput.value.split(/[\n,]+/).map(x=>x.trim()).filter(Boolean),uploaded=[];try{note.textContent=`Uploading ${files.length} image(s)…`;for(const file of files){const type=form.dataset.view,path=`site-images/${type}/${user.uid}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`,imageRef=storageRef(storage,path);await uploadBytes(imageRef,file,{contentType:file.type,cacheControl:"public,max-age=31536000"});uploaded.push(await getDownloadURL(imageRef));urlInput.value=[...existing,...uploaded].join("\n")}note.textContent=`Uploaded ${uploaded.length} additional image(s). Save the record to publish them.`}catch(e){urlInput.value=[...existing,...uploaded].join("\n");note.textContent=e.code==="storage/unauthorized"?"Upload permission denied for this role.":e.message}finally{fileInput.value=""}}
form.addEventListener("submit",saveRecord);
dialog.addEventListener("click",e=>{const closeButton=e.target.closest('button[value="cancel"]');if(!closeButton)return;e.preventDefault();dialog.close()});
fields.addEventListener("change",e=>{const input=e.target.closest("input[data-upload-additional-images]");if(!input)return;const container=input.closest(".dialog-field");uploadAdditionalImages(input,container.querySelector('textarea[name="images"]'),container.querySelector("[data-upload-note]"))});
async function deleteRecord(view,item){if(!allowed(view,"write"))throw new Error("Access denied.");const col=collections[view];if(!confirm("Delete this record? This cannot be undone."))return;if(view==="banners"){const snap=await getDoc(doc(db,"settings","public")),settings=snap.data()||{},banners={...(settings.banners||{})};delete banners[item.page||item.id];await updateDoc(doc(db,"settings","public"),{banners,updatedAt:serverTimestamp()});await deleteDoc(doc(db,"banners",item.id))}else await deleteDoc(doc(db,col,item.id));await render(view)}
async function exportSubscribers(){let cursor=null,all=[],page;do{page=await getPage("subscriptions",cursor,250);cursor=page.cursor;all.push(...page.items)}while(page.more);const rows=[["Email","Source page","Status","Subscribed"],...all.filter(x=>x.status==="active").map(x=>[x.email,x.sourcePage,x.status,stamp(x.createdAt)])];const csv=rows.map(r=>r.map(x=>`"${String(x??"").replace(/"/g,'""')}"`).join(",")).join("\r\n"),a=document.createElement("a"),url=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.href=url;a.download="jungle-valley-subscribers.csv";a.click();URL.revokeObjectURL(url)}
async function processUnsubscribe(item){const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(item.email.trim().toLowerCase())).then(b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join(""));await deleteDoc(doc(db,"subscriptions",hash));await updateDoc(doc(db,"unsubscribe_requests",item.id),{status:"processed",processedAt:serverTimestamp()})}
content.addEventListener("click",async e=>{
  const nav=e.target.closest("[data-view]");
  if(nav){await render(nav.dataset.view);return}
  const b=e.target.closest("[data-action]");if(!b)return;
  const act=b.dataset.action,id=b.dataset.id,recordView=b.dataset.recordView||active,item=records.find(x=>x.id===id&&(!x.__view||x.__view===recordView));
  try{
    if(act==="refresh"){await render(active);return}
    if(act==="add"){openEditor(active);return}
    if(act==="export"){await exportSubscribers();return}
    if(act==="details"){showDetails(recordView,item||{});return}
    if(act==="edit"){openEditor(active,item||{});return}
    if(act==="confirm-booking"){if(!item)throw new Error("Booking not found.");await openBookingConfirmation(item);return}
    if(act==="set-booking-status"){
      if(!item||!allowed("bookings","write"))throw new Error("Access denied.");
      const status=b.dataset.status;
      if(!confirm(`Change this booking to ${status}?`))return;
      await saveBookingStatus(item,status);await render(active);return;
    }
    if(act==="approve"||act==="reject"){if(!allowed("reviews","write"))throw new Error("Access denied.");await updateDoc(doc(db,"reviews",id),{status:act==="approve"?"approved":"rejected",moderatedAt:serverTimestamp(),moderatedBy:user.uid});await render(active);return}
    if(act==="process-unsubscribe"){await processUnsubscribe(item);await render(active);return}
    if(act==="delete"){await deleteRecord(active,item);return}
  }catch(err){alert(err.message)}
});
document.querySelector("#admin-nav").addEventListener("click",async e=>{const b=e.target.closest("[data-view]");if(!b)return;await render(b.dataset.view)});
async function render(view){active=view;title.textContent=labels[view]||labels.overview;document.querySelectorAll("#admin-nav [data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===view));if(view==="overview"){await dashboard();return}if(view==="settings"){await renderSettings();return}if(view==="whatsappTemplates"){await renderWhatsAppTemplates();return}await listView(view)}
async function renderSettings(){
  if(!allowed("settings")){content.innerHTML="<section class='panel'><h2>Access not granted</h2></section>";return}
  const snap=await getDoc(doc(db,"settings","public")),s=snap.data()||{},w=s.whatsapp||{},c=s.contact||{},locationSettings=s.location||{},branding=s.branding||{},social=s.socials||{},socialEnabled=s.socialEnabled||{},footer=s.footer||{};
  const platforms=[["instagram","Instagram"],["facebook","Facebook"],["youtube","YouTube"],["tiktok","TikTok"],["tripadvisor","Tripadvisor"],["other","Other social link"]];
  const socialFields=platforms.map(([key,label])=>`<div class="social-setting"><label>${label} URL<input name="social:${key}" type="url" value="${esc(social[key]||"")}"></label><label class="inline-check"><input name="socialEnabled:${key}" type="checkbox" ${(socialEnabled[key]??Boolean(social[key]))?"checked":""}> Show in header/footer</label></div>`).join("");
  content.innerHTML=`<section class="panel"><div class="panel-header"><div><h2>Business, location and communications</h2><p class="muted">Changes apply to the public website immediately. Do not enter coordinates or a full address unless verified by the resort.</p></div></div><form id="settings-form" class="form-grid">
    <h3 class="span-two">Business identity</h3>
    <label>Resort name<input name="brandName" maxlength="100" value="${esc(branding.name||"Jungle Valley")}"></label>
    <label>Subtitle<input name="brandSubtitle" maxlength="120" value="${esc(branding.subtitle||"Camp & Resort")}"></label>
    <h3 class="span-two">Contact and location</h3>
    <label>Public phone<input name="phone" value="${esc(c.phone||"")}"></label>
    <label>Public email<input name="email" type="email" value="${esc(c.email||"")}"></label>
    <label class="span-two">Resort address / location<input name="address" maxlength="300" value="${esc(locationSettings.address||c.address||"Bagar Malla")}"></label>
    <label class="span-two">Directions and travel notes<textarea name="directions" maxlength="2000">${esc(locationSettings.directions||c.directions||"")}</textarea></label>
    <label>Google Maps embed URL<input name="mapEmbedUrl" type="url" value="${esc(locationSettings.mapEmbedUrl||"")}"><small>Optional. Use a Google Maps embed URL; no map or coordinates are invented.</small></label>
    <label>Directions link<input name="directionsUrl" type="url" value="${esc(locationSettings.directionsUrl||"")}"><small>Optional. If empty, a directions link is built from the address above.</small></label>
    <label>Check-in information<input name="checkIn" maxlength="200" value="${esc(c.checkIn||"")}"></label>
    <label>Check-out information<input name="checkOut" maxlength="200" value="${esc(c.checkOut||"")}"></label>
    <h3 class="span-two">WhatsApp</h3>
    <label>WhatsApp number<input name="waPhone" type="tel" value="${esc(w.phone||"")}"></label>
    <label>Country calling code (for numbers without +)<input name="waCountryCode" placeholder="+91" value="${esc(w.countryCode||"")}"></label>
    <label class="span-two">Default contact message<textarea name="waMessage" maxlength="1000">${esc(w.message||"")}</textarea></label>
    <label class="inline-check"><input type="checkbox" name="waEnabled" ${w.enabled?"checked":""}> Enable WhatsApp contact button</label>
    <label class="inline-check"><input type="checkbox" name="waApiEnabled" ${w.apiEnabled?"checked":""}> Enable optional WhatsApp Cloud API sending</label>
    <p class="muted span-two">Cloud API credentials are stored as Firebase Functions secrets, never in this panel. Without server setup, confirmations use a manual WhatsApp link.</p>
    <h3 class="span-two">Social links</h3>${socialFields}
    <h3 class="span-two">Footer credit</h3>
    <label class="inline-check"><input type="checkbox" name="creditEnabled" ${footer.creditEnabled===false?"":"checked"}> Show footer credit</label>
    <label>Credit text<input name="creditText" maxlength="120" value="${esc(footer.creditText||"Website by Buddyinhills")}"></label>
    <label class="span-two">Credit URL (optional)<input name="creditUrl" type="url" value="${esc(footer.creditUrl||"")}"></label>
    <div class="span-two"><button class="button">Save settings</button><p class="form-message" role="status" aria-live="polite"></p></div>
  </form></section>`;
  document.querySelector("#settings-form").addEventListener("submit",async e=>{
    e.preventDefault();const settingsForm=e.currentTarget,d=new FormData(settingsForm),msg=settingsForm.querySelector(".form-message");
    try{
      const mapEmbedUrl=String(d.get("mapEmbedUrl")||"").trim(),directionsUrl=String(d.get("directionsUrl")||"").trim(),creditUrl=String(d.get("creditUrl")||"").trim();
      if(mapEmbedUrl){const parsed=new URL(mapEmbedUrl);if(!/(^|\.)google\.com$/.test(parsed.hostname)||!parsed.pathname.startsWith("/maps/embed"))throw new Error("Use a Google Maps embed URL without adding coordinates or address details here.");}
      if(directionsUrl&&!safeWebUrl(directionsUrl))throw new Error("Directions link must be a public HTTP(S) URL.");
      if(creditUrl&&!safeWebUrl(creditUrl))throw new Error("Footer credit URL must be a public HTTP(S) URL.");
      const socials={...social},enabled={...socialEnabled};
      for(const [key] of platforms){socials[key]=String(d.get(`social:${key}`)||"").trim();enabled[key]=settingsForm.elements[`socialEnabled:${key}`].checked;if(socials[key]&&!safeWebUrl(socials[key]))throw new Error(`${key} URL must be a public HTTP(S) URL.`);}
      const address=String(d.get("address")||"").trim(),directions=String(d.get("directions")||"").trim();
      await setDoc(doc(db,"settings","public"),{
        ...s,
        branding:{...branding,name:String(d.get("brandName")||"").trim(),subtitle:String(d.get("brandSubtitle")||"").trim()},
        contact:{...c,phone:String(d.get("phone")||"").trim(),email:String(d.get("email")||"").trim(),address,directions,checkIn:String(d.get("checkIn")||"").trim(),checkOut:String(d.get("checkOut")||"").trim()},
        location:{...locationSettings,address,directions,mapEmbedUrl,directionsUrl},
        whatsapp:{...w,phone:String(d.get("waPhone")||"").trim(),countryCode:String(d.get("waCountryCode")||"").trim(),message:String(d.get("waMessage")||"").trim(),enabled:settingsForm.elements.waEnabled.checked,apiEnabled:settingsForm.elements.waApiEnabled.checked},
        socials,socialEnabled:enabled,
        footer:{...footer,creditEnabled:settingsForm.elements.creditEnabled.checked,creditText:String(d.get("creditText")||"").trim(),creditUrl},
        updatedAt:serverTimestamp()
      },{merge:true});
      msg.className="form-message form-message-success";msg.textContent="Settings saved. Refresh the public site to see the changes.";
    }catch(error){msg.className="form-message form-message-error";msg.textContent=error.message}
  });
}
const defaultWhatsAppTemplates={
  newBooking:"New booking enquiry for {resortName}\nReference: {bookingReference}\nCustomer: {customerName}\nPhone: {customerPhone}\nEmail: {customerEmail}\nAccommodation: {accommodationName}\nCheck-in: {checkIn}\nCheck-out: {checkOut}\nGuests: {guests}\nRooms: {rooms}\nMessage: {message}",
  bookingConfirmation:"Hello {customerName},\n\nGreat news! Your booking at {resortName} has been confirmed.\n\nAccommodation: {accommodationName}\nCheck-in: {checkIn}\nCheck-out: {checkOut}\nGuests: {guests}\nRooms: {rooms}\nBooking Reference: {bookingReference}\n\nWe look forward to welcoming you!\n\nThank you,\n{resortName}",
  bookingRejection:"Hello {customerName},\n\nWe’re sorry, but we are unable to confirm your enquiry for {accommodationName} from {checkIn} to {checkOut}. Please contact us if you would like to discuss other dates.\n\n{resortName}",
  bookingCancellation:"Hello {customerName},\n\nYour booking enquiry {bookingReference} for {accommodationName} has been cancelled.\n\n{resortName}",
  generalResponse:"Hello {customerName},\n\nThank you for contacting {resortName}. {message}"
};
async function renderWhatsAppTemplates(){
  if(!allowed("whatsappTemplates")){content.innerHTML="<section class='panel'><h2>Access not granted</h2></section>";return}
  const snap=await getDoc(doc(db,"settings","public")),s=snap.data()||{},w=s.whatsapp||{},templates={...defaultWhatsAppTemplates,...(w.templates||{})};
  content.innerHTML=`<section class="panel"><div class="panel-header"><div><h2>WhatsApp message templates</h2><p class="muted">Templates only prefill a WhatsApp message. A staff member must review and send it; this page does not send messages automatically.</p></div></div><form id="whatsapp-template-form" class="form-grid">${Object.entries(defaultWhatsAppTemplates).map(([key])=>`<label class="span-two">${key.replace(/[A-Z]/g," $&").replace(/^./,c=>c.toUpperCase())}<textarea name="${key}" rows="5" maxlength="3000">${esc(templates[key])}</textarea></label>`).join("")}<p class="muted span-two">Available placeholders: {customerName}, {customerPhone}, {customerEmail}, {accommodationName}, {checkIn}, {checkOut}, {guests}, {rooms}, {message}, {bookingReference}, {resortName}.</p><div class="span-two"><button class="button">Save templates</button><p class="form-message" role="status" aria-live="polite"></p></div></form></section>`;
  document.querySelector("#whatsapp-template-form").addEventListener("submit",async event=>{
    event.preventDefault();const f=event.currentTarget,msg=f.querySelector(".form-message"),data=new FormData(f),next={};
    try{
      for(const key of Object.keys(defaultWhatsAppTemplates)){const value=String(data.get(key)||"");if(value.length>3000)throw new Error("Templates must be no longer than 3,000 characters.");next[key]=value.trim()||defaultWhatsAppTemplates[key]}
      await setDoc(doc(db,"settings","public"),{...s,whatsapp:{...w,templates:{...(w.templates||{}),...next}},updatedAt:serverTimestamp()},{merge:true});
      msg.className="form-message form-message-success";msg.textContent="Templates saved.";
    }catch(error){msg.className="form-message form-message-error";msg.textContent=error.message}
  });
}
async function checkRole(u){user=u;const token=await u.getIdTokenResult(true);isAdmin=token.claims.admin===true;managerPermissions={};if(!isAdmin){const snap=await getDoc(doc(db,"managerAccess",u.uid));if(!snap.exists()||snap.data().active!==true){await signOut(auth);location.replace("/pages/admin-login.html");return false}managerPermissions=snap.data().permissions||{}}document.querySelector("#admin-user").textContent=`${u.email||"User"} · ${isAdmin?"Admin":"Manager"}`;document.querySelectorAll("#admin-nav [data-view]").forEach(b=>{const v=b.dataset.view;b.hidden=!(v==="overview"?isAdmin:allowed(v))});const firstAllowed=[...document.querySelectorAll("#admin-nav [data-view]")].find(b=>!b.hidden);await render(isAdmin?"overview":firstAllowed?.dataset.view||"overview");return true}
if(!configured){content.innerHTML="<section class='panel'><h2>Firebase setup required</h2><p class='muted'>Set the Firebase web configuration, assign the Admin custom claim, then deploy Firestore and Storage rules. Storage uploads require a Blaze-billed Firebase project.</p></section>";document.querySelector("#logout-button").disabled=true}else onAuthStateChanged(auth,async u=>{if(!u){location.replace("/pages/admin-login.html");return}try{await checkRole(u)}catch(err){content.innerHTML=`<section class="panel"><h2>Could not open admin data</h2><p class="muted">${esc(err.message)}</p></section>`}});
document.querySelector("#logout-button").addEventListener("click",async()=>{await signOut(auth);location.href="/pages/admin-login.html"});
