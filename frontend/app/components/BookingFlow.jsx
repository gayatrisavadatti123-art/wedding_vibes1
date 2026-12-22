"use client";
import {useEffect,useState,useRef} from "react";
import Link from "next/link";
import {api,json} from "./api";
import {studioMonth,monthKey,shiftMonth,monthCells,availabilityKey,currentAvailability,selectableDate} from "./booking-model.mjs";

export default function BookingFlow({content,lang,t}){
 const en=lang==="en";
 const [photographer,setPhotographer]=useState("");
 const [month,setMonth]=useState(()=>studioMonth());
 const [snapshot,setSnapshot]=useState(null),[refreshTick,setRefreshTick]=useState(0);
 const [day,setDay]=useState(""),[category,setCategory]=useState("");
 const [status,setStatus]=useState(null),[busy,setBusy]=useState(false);
 const submitLock=useRef(false);
 const firstMonth=studioMonth(),key=availabilityKey(photographer,month);
 const current=currentAvailability(snapshot,key);
 const ready=current?.status==="ready";
 const available=selectableDate(snapshot,key,day);
 const person=content.photographers.find(p=>p.id===photographer);
 const local=(obj)=>obj?.[lang]||obj?.en||obj?.de||"";
 useEffect(()=>{
  const params=new URLSearchParams(location.search);
  const named=params.get("photographer"),event=params.get("category");
  if(content.photographers.some(p=>p.id===named))setPhotographer(named);
  if(content.categories.some(c=>c.slug===event))setCategory(event);
 },[content.photographers,content.categories]);
 useEffect(()=>{
  if(!key){setSnapshot(null);return}
  const controller=new AbortController();let active=true;
  setSnapshot({key,status:"loading",dates:{}});
  api("/availability?photographer="+encodeURIComponent(photographer)+"&year="+month.year+"&month="+month.month,{signal:controller.signal})
  .then(r=>{if(active)setSnapshot({key,status:"ready",dates:r.dates||{}})})
  .catch(()=>{if(active)setSnapshot({key,status:"error",dates:{}})});
  return()=>{active=false;controller.abort()};
 },[key,photographer,month.year,month.month,refreshTick]);
 function choosePerson(value){setPhotographer(value);setDay("");setStatus(null)}
 function changeMonth(step){setDay("");setStatus(null);setMonth(old=>shiftMonth(old,step))}
 function retry(){setSnapshot(null);setRefreshTick(v=>v+1)}
 async function submit(e){
  e.preventDefault();if(submitLock.current)return;
  if(!photographer||!available||!category){setStatus({type:"error",message:en?"Select a photographer, an available date and your event type.":"Bitte wählen Sie Fotograf, verfügbaren Termin und Veranstaltungsart."});return}
  const form=e.currentTarget,fd=new FormData(form);
  submitLock.current=true;setBusy(true);setStatus(null);
  try{
   await api("/bookings",json("POST",{name:String(fd.get("name")||"").trim(),email:String(fd.get("email")||"").trim(),phone:String(fd.get("phone")||"").trim(),photographer,category,date:day,message:String(fd.get("message")||"").trim(),consent:fd.get("consent")==="on",website:fd.get("website")||""}));
   setStatus({type:"success",message:t.bookingSent});setDay("");form.reset();setCategory("");retry();
  }catch(err){
   setStatus({type:"error",message:err.status===409?t.dateError:t.formError});
   if(err.status===409){setDay("");retry()}
  }finally{setBusy(false);submitLock.current=false}
 }
 const monthTitle=new Date(Date.UTC(month.year,month.month-1,1)).toLocaleDateString(en?"en-GB":"de-DE",{month:"long",year:"numeric",timeZone:"UTC"});
 return <form className="wv-booking-flow" onSubmit={submit}>
  <div className="wv-booking-layout">
   <section className="calendar-card wv-calendar-card" aria-labelledby="availability-heading">
    <h2 id="availability-heading">{en?"Choose your photographer":"Fotograf auswählen"}</h2>
    <label className="wv-book-field">{t.photographer}<select name="photographer" value={photographer} onChange={e=>choosePerson(e.target.value)} required disabled={busy}><option value="">{en?"Select a photographer":"Fotograf auswählen"}</option>{content.photographers.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
    <div className="wv-calendar-heading"><div><h3>{en?"Select an available date":"Verfügbaren Termin auswählen"}</h3><p>{person?(en?"Availability for "+person.name:"Verfügbarkeit für "+person.name):(en?"Choose Allwin or Marc first.":"Wählen Sie zuerst einen Fotografen.")}</p></div></div>
    <div className="calendar-nav"><button type="button" onClick={()=>changeMonth(-1)} aria-label={t.back} disabled={busy||!person||monthKey(month)<=monthKey(firstMonth)}>‹</button><strong>{monthTitle}</strong><button type="button" onClick={()=>changeMonth(1)} aria-label={t.next} disabled={busy||!person||monthKey(month)>="2100-12"}>›</button></div>
    <div className={"calendar-grid"+(!ready?" wv-calendar-inactive":"")} aria-label={monthTitle} aria-busy={current?.status==="loading"}>
     {t.week.map(w=><span className="weekday" key={w}>{w}</span>)}
     {monthCells(month).map(cell=>{if(!cell.day)return <span key={cell.key}/>;const state=ready?current.dates[cell.key]||"unavailable":"unknown";return <button key={cell.key} type="button" className={"calendar-day "+state+(cell.key===day&&available?" chosen":"")} aria-label={cell.key+" "+(t[state]||t.choose)} aria-pressed={cell.key===day&&available} disabled={busy||state!=="available"} onClick={()=>{setDay(cell.key);setStatus(null)}}>{cell.day}</button>})}
    </div>
    <div className="calendar-legend">{["available","booked","pending","unavailable"].map(s=><span key={s}><i className={s}/>{t[s]}</span>)}</div>
    {!person?<p className="wv-calendar-notice" role="status">{en?"Select a photographer to load live availability.":"Wähle einen Fotografen, um freie Termine zu laden."}</p>:current?.status==="error"?<div className="wv-calendar-notice" role="alert"><span>{t.loadError}</span><button type="button" className="wv-retry" onClick={retry}>{en?"Try again":"Erneut versuchen"}</button></div>:!ready?<p className="wv-calendar-notice" role="status">{t.loading}</p>:<p className="wv-calendar-notice" role="status">{available?(en?"Selected: ":"Ausgewählt: ")+day:(en?"Choose a green date.":"Wählen Sie einen grünen Termin.")}</p>}
   </section>
   <section className="form-card wv-booking-details" aria-labelledby="details-heading">
    <h2 id="details-heading">{en?"Your event details":"Ihre Veranstaltungsdetails"}</h2>
    <div className="wv-booking-summary"><div><small>{t.photographer}</small><strong>{person?.name||(en?"Not selected":"Nicht ausgewählt")}</strong></div><div><small>{t.date}</small><strong>{available?day:(en?"Select a date":"Termin auswählen")}</strong></div></div>
    <div className="form-grid">
     <label className="full">{en?"Event / photography type":"Veranstaltungsart / Fotografie"}<select name="category" value={category} onChange={e=>setCategory(e.target.value)} required disabled={busy}><option value="">{en?"Select event type":"Veranstaltungsart auswählen"}</option>{content.categories.map(c=><option key={c.slug} value={c.slug}>{local(c.title)}</option>)}</select></label>
     <label className="full">{t.name}<input name="name" required minLength={2} maxLength={120} autoComplete="name" placeholder={en?"Full name":"Vollständiger Name"}/></label>
     <label>{t.email}<input name="email" type="email" required autoComplete="email" placeholder={en?"Email address":"E-Mail-Adresse"}/></label>
     <label>{en?"Phone / WhatsApp":"Telefon / WhatsApp"}<input name="phone" type="tel" required minLength={5} maxLength={60} autoComplete="tel" placeholder={en?"Contact number":"Telefonnummer"}/></label>
     <label className="full">{en?"Event information (optional)":"Veranstaltungsdetails (optional)"}<textarea name="message" rows={4} maxLength={3000} placeholder={en?"Location, preferred time and any special requests…":"Veranstaltungsort, Uhrzeit und besondere Wünsche…"}/></label>
     <label className="honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off"/></label>
     <label className="check full"><input name="consent" type="checkbox" required/><span>{t.consent} <Link href="/privacy">{t.privacy}</Link></span></label>
     <button className="button full wv-booking-submit" type="submit" disabled={busy||!available||!photographer||!category}>{busy?t.loading:(en?"Submit booking request":"Terminanfrage absenden")} ↗</button>
     {status&&<p role={status.type==="error"?"alert":"status"} className={"form-status full wv-book-status "+status.type}>{status.message}</p>}
    </div>
   </section>
  </div>
 </form>
}
