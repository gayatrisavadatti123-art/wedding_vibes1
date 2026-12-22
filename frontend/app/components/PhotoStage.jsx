"use client";
import {createContext,useContext,useEffect,useRef,useState} from "react";
import {api,json} from "./api";
import {MAX_SECTION_PHOTOS as MAX,validPhotoFile,applyGallerySelection,removeGalleryPhoto,visibleGalleryPhotos,galleryColumns} from "./gallery-model.mjs";

export const GalleryAccess=createContext({admin:false,refresh:async()=>{},sectionGalleries:{}});
const labels={
 en:{add:"Add photos",edit:"Edit photos",done:"Done",replace:"Replace",remove:"Remove",more:"Show all photos",less:"Show fewer",preview:"Private preview on this device",publish:"Publish to website",publishing:"Publishing…",published:"Photos published.",reset:"Discard local changes",empty:"Add a photo to this section.",invalid:"Select JPEG, PNG, WebP or AVIF images, up to 12 MB each.",limit:"Maximum 40 photos per section.",failed:"Saving failed. Your preview is still here.",saved:"Saved on this device.",storage:"Browser storage is unavailable; keep this page open.",close:"Close",prev:"Previous photograph",next:"Next photograph",confirm:"Publish these photos to everyone who visits the website?",photo:"Photo",open:"Open photograph"},
 de:{add:"Fotos hinzufügen",edit:"Fotos bearbeiten",done:"Fertig",replace:"Ersetzen",remove:"Entfernen",more:"Alle Fotos anzeigen",less:"Weniger anzeigen",preview:"Private Vorschau auf diesem Gerät",publish:"Auf Website veröffentlichen",publishing:"Wird veröffentlicht…",published:"Fotos veröffentlicht.",reset:"Lokale Änderungen verwerfen",empty:"Fügen Sie diesem Bereich ein Foto hinzu.",invalid:"Bitte JPEG-, PNG-, WebP- oder AVIF-Bilder bis 12 MB auswählen.",limit:"Maximal 40 Fotos pro Bereich.",failed:"Speichern fehlgeschlagen. Ihre Vorschau bleibt erhalten.",saved:"Auf diesem Gerät gespeichert.",storage:"Browserspeicher nicht verfügbar; lassen Sie diese Seite geöffnet.",close:"Schließen",prev:"Vorheriges Foto",next:"Nächstes Foto",confirm:"Diese Fotos für alle Website-Besucher veröffentlichen?",photo:"Foto",open:"Foto öffnen"}
};
let database;
function draftDB(){
 if(!database)database=new Promise((resolve,reject)=>{
   if(!window.indexedDB){reject(new Error("NO_STORAGE"));return}
   const request=indexedDB.open("wedding-vibes-section-photos",1);
   request.onupgradeneeded=()=>request.result.createObjectStore("drafts");
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
 });
 return database;
}
async function readDraft(key){
 const db=await draftDB();
 return new Promise((resolve,reject)=>{const r=db.transaction("drafts","readonly").objectStore("drafts").get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
}
async function writeDraft(key,value){
 const db=await draftDB();
 return new Promise((resolve,reject)=>{const tx=db.transaction("drafts","readwrite");const store=tx.objectStore("drafts");if(value===null)store.delete(key);else store.put(value,key);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)});
}
function canDecode(file){
 return new Promise(resolve=>{const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);resolve(true)};img.onerror=()=>{URL.revokeObjectURL(url);resolve(false)};img.src=url});
}
function photoFromFile(file,label){
 return {id:crypto.randomUUID?.()||("local-"+Date.now()+"-"+Math.random()),file,alt_de:label,alt_en:label,placeholder:false};
}
function usePhotoUrl(photo){
 const [blobUrl,setBlobUrl]=useState("");
 useEffect(()=>{if(!photo?.file)return;const url=URL.createObjectURL(photo.file);setBlobUrl(url);return()=>URL.revokeObjectURL(url)},[photo?.file]);
 return photo?.file?blobUrl:photo?.url;
}
function PhotoImage({photo,lang,eager=false}){
 const src=usePhotoUrl(photo);
 return src?<img src={src} alt={photo[lang==="de"?"alt_de":"alt_en"]||"Photograph"} loading={eager?"eager":"lazy"} decoding="async" draggable={false}/>:null;
}
function tilt(e){
 if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const el=e.currentTarget,r=el.getBoundingClientRect();
 if(!r.width||!r.height)return;
 const x=Math.max(-.5,Math.min(.5,(e.clientX-r.left)/r.width-.5));
 const y=Math.max(-.5,Math.min(.5,(e.clientY-r.top)/r.height-.5));
 el.style.setProperty("--rx",(-y*20).toFixed(2)+"deg");
 el.style.setProperty("--ry",(x*23).toFixed(2)+"deg");
 el.dataset.tilting="true";
}
function resetTilt(e){
 const el=e.currentTarget;el.style.setProperty("--rx","0deg");el.style.setProperty("--ry","0deg");delete el.dataset.tilting;
}
function Viewer({photos,index,setIndex,close,lang,t}){
 const ref=useRef(null),start=useRef(0);
 useEffect(()=>{const d=ref.current;d.showModal();const old=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=old;d.close()}},[]);
 const step=n=>setIndex(i=>(i+n+photos.length)%photos.length);
 return <dialog ref={ref} className="wv-photo-dialog" aria-label={t.open} onCancel={e=>{e.preventDefault();close()}} onKeyDown={e=>{if(e.key==="ArrowRight")step(1);if(e.key==="ArrowLeft")step(-1)}} onClick={e=>{if(e.target===ref.current)close()}}>
   <div className="wv-viewer"><button type="button" className="wv-viewer-close" onClick={close} aria-label={t.close}>×</button><button type="button" className="wv-viewer-arrow" onClick={()=>step(-1)} aria-label={t.prev}>‹</button>
    <div className="wv-viewer-image" onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>45)step(dx<0?1:-1)}}><PhotoImage photo={photos[index]} lang={lang} eager/></div>
    <button type="button" className="wv-viewer-arrow" onClick={()=>step(1)} aria-label={t.next}>›</button><span className="wv-viewer-counter">{index+1} / {photos.length}</span>
   </div>
 </dialog>
}

export default function PhotoStage({sectionId,photos=[],lang,label,eager=false,compact=false,showAll=false,readOnly=false,portfolio=false}){
 const t=labels[lang]||labels.en,{admin,refresh,sectionGalleries}=useContext(GalleryAccess);
 const saved=sectionGalleries?.[sectionId],base=readOnly?photos:(Array.isArray(saved)?saved:photos);
 const [draft,setDraft]=useState(null),[ready,setReady]=useState(false),[edit,setEdit]=useState(false),[expanded,setExpanded]=useState(showAll),[notice,setNotice]=useState(""),[publishing,setPublishing]=useState(false),[viewer,setViewer]=useState(null);
 const fileInput=useRef(null),replaceIndex=useRef(null),current=useRef(null),busyRef=useRef(false);
 const items=readOnly?base:(draft??base);
 current.current=items;
 useEffect(()=>{if(readOnly){setReady(true);return}let active=true;setReady(false);readDraft(sectionId).then(value=>{if(active){setDraft(Array.isArray(value)?value:null);setExpanded(showAll||(Array.isArray(value)&&value.length>4))}}).catch(()=>{}).finally(()=>{if(active)setReady(true)});return()=>{active=false}},[sectionId,showAll,readOnly]);
 const save=(next)=>{setDraft(next);setNotice(t.saved);writeDraft(sectionId,next).catch(()=>setNotice(t.storage))};
 function choose(index=null){
   if(!ready||busyRef.current)return;replaceIndex.current=index;const input=fileInput.current;input.multiple=index===null;input.value="";input.click();
 }
 async function selectedFiles(e){
   const files=Array.from(e.target.files||[]);e.target.value="";
   if(!files.length)return;
   const replacement=replaceIndex.current,existing=current.current;
   if((replacement===null&&existing.length+files.length>MAX)||files.length>MAX){setNotice(t.limit);return}
   if(files.some(f=>!validPhotoFile(f))){setNotice(t.invalid);return}
   busyRef.current=true;
   try{
     for(const file of files){if(!(await canDecode(file))){setNotice(t.invalid);return}}
     const incoming=files.map((f,i)=>photoFromFile(f,label+" — "+(existing.length+i+1)));
     const next=applyGallerySelection(current.current,incoming,replacement);
     save(next);setEdit(true);if(next.length>4)setExpanded(true);
   }finally{busyRef.current=false}
 }
 function remove(index){if(busyRef.current)return;save(removeGalleryPhoto(items,index));setEdit(true)}
 async function discard(){setDraft(null);setExpanded(showAll);setEdit(false);setNotice("");try{await writeDraft(sectionId,null)}catch{setNotice(t.storage)}}
 async function publish(){
   if(!admin||!draft||publishing||!window.confirm(t.confirm))return;
   setPublishing(true);busyRef.current=true;setNotice("");
   try{
     const payload=[];
     // Work in small batches to avoid exceeding proxy request limits on mobile.
     for(const photo of draft){
       let url=photo.url;
       if(photo.file){const fd=new FormData();fd.append("files",photo.file,photo.file.name||"photo.jpg");url=(await api("/admin/upload",{method:"POST",body:fd})).urls[0]}
       payload.push({url,alt_de:photo.alt_de||label,alt_en:photo.alt_en||label,placeholder:!!photo.placeholder})
     }
     await api("/admin/section-galleries/"+sectionId,json("PUT",{photos:payload}));
     // Display published URLs immediately, then refresh from the public source.
     setDraft(payload);await writeDraft(sectionId,payload).catch(()=>{});
     await refresh();setDraft(null);await writeDraft(sectionId,null).catch(()=>{});setEdit(false);setNotice(t.published);
   }catch{setNotice(t.failed)}finally{setPublishing(false);busyRef.current=false}
 }
 const visible=visibleGalleryPhotos(items,expanded),columns=galleryColumns(items);
 return <div className={"wv-stage"+(compact?" wv-stage-compact":"")} data-gallery-section={sectionId}>
   {!readOnly&&<><div className="wv-gallery-toolbar"><div className="wv-gallery-actions"><button type="button" className="wv-add" onClick={()=>choose()} disabled={!ready||publishing} aria-label={t.add+" — "+label}><span aria-hidden="true">+</span><span>{t.add}</span></button>
    <button type="button" className="wv-edit" onClick={()=>setEdit(v=>!v)} disabled={publishing} aria-pressed={edit}>{edit?t.done:t.edit}</button></div>
    {draft!==null&&<div className="wv-gallery-actions wv-draft-actions"><small>{t.preview}</small>{admin?<button type="button" className="wv-publish" onClick={publish} disabled={publishing}>{publishing?t.publishing:t.publish}</button>:<a className="wv-edit" href="/admin">{lang==="de"?"Anmelden zum Veröffentlichen":"Sign in to publish"}</a>}<button type="button" className="wv-edit" onClick={discard} disabled={publishing}>{t.reset}</button></div>}
   </div>
   <input ref={fileInput} className="wv-file-input" type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={selectedFiles} aria-label={t.add+" — "+label}/>
   </>}
   <div className="wv-photo-grid" data-columns={columns}>
    {visible.map((p,i)=><article className="wv-card-slot" key={p.id||p.url+"-"+i} style={{"--card-index":i%4}}>
      <button className="wv-photo-card" type="button" onPointerMove={tilt} onPointerDown={tilt} onPointerLeave={resetTilt} onPointerUp={resetTilt} onPointerCancel={resetTilt} onClick={()=>setViewer(i)} aria-label={t.open+" "+(i+1)+" — "+label}><PhotoImage photo={p} lang={lang} eager={eager}/><span className="wv-frame-line" aria-hidden="true"/></button>
      {portfolio&&p.placeholder&&!readOnly&&<span className="wv-sample-tag wv-photo-sample-tag">{lang==="en"?"Sample – not published":"Beispiel – nicht veröffentlicht"}</span>}{edit&&!readOnly&&<div className="wv-photo-controls"><button type="button" disabled={publishing} onClick={()=>choose(i)}>{t.replace}</button><button type="button" disabled={publishing} onClick={()=>remove(i)}>{t.remove}</button></div>}
    </article>)}
   </div>
   {!items.length&&<p className="wv-empty">{readOnly?(lang==="en"?"Our photographs for this collection will be added soon.":"Unsere Aufnahmen für diese Kollektion folgen in Kürze."):t.empty}</p>}
   {items.length>4&&<button type="button" className="wv-more" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?t.less:t.more+" ("+items.length+")"}</button>}
   {notice&&<p className="wv-gallery-notice" aria-live="polite">{notice}</p>}
   {viewer!==null&&items[viewer]&&<Viewer photos={items} index={viewer} setIndex={setViewer} close={()=>setViewer(null)} lang={lang} t={t}/>}
 </div>
}

export function ThemeSection({id,background,children,className="",eager=false,sectionId}){
 return <section id={id} className={"wv-theme "+className} data-theme-section={sectionId||id}>
   <div className="wv-theme-background" aria-hidden="true">{background&&<img src={background} alt="" loading={eager?"eager":"lazy"} decoding="async" fetchPriority={eager?"high":"low"}/>}</div><div className="wv-theme-overlay" aria-hidden="true"/>
   <div className="wv-theme-content wrap">{children}</div>
 </section>
}

export function SectionMotion({page}){
 useEffect(()=>{
   if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
   const sections=new Set();
   const active=new Set();let frame=0;
   function move(){frame=0;const h=window.innerHeight;for(const section of active){const r=section.getBoundingClientRect();const p=(r.top+r.height/2-h/2)/Math.max(h,r.height);section.style.setProperty("--parallax",Math.max(-36,Math.min(36,-p*55))+"px")}}
   const queue=()=>{if(!frame)frame=requestAnimationFrame(move)};
   const io=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting){active.add(entry.target);entry.target.classList.add("wv-entered","wv-active")}else{active.delete(entry.target);entry.target.classList.remove("wv-active")}}queue()},{threshold:.05,rootMargin:"60px 0px"});
   function syncSections(){
    const next=new Set(document.querySelectorAll(".wv-theme"));
    for(const old of sections)if(!next.has(old)){io.unobserve(old);active.delete(old);sections.delete(old)}
    for(const el of next)if(!sections.has(el)){sections.add(el);io.observe(el)}
   }
   syncSections();const observer=new MutationObserver(syncSections);observer.observe(document.querySelector("main")||document.body,{childList:true,subtree:true});window.addEventListener("scroll",queue,{passive:true});window.addEventListener("resize",queue);queue();
   return()=>{observer.disconnect();io.disconnect();window.removeEventListener("scroll",queue);window.removeEventListener("resize",queue);cancelAnimationFrame(frame);sections.forEach(s=>s.style.removeProperty("--parallax"))};
 },[page]);
 return null;
}

