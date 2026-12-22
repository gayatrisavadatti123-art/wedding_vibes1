"use client";
import {useState} from "react";
import {studioMonth,monthKey,shiftMonth} from "./booking-model.mjs";
import {calendarMonth,categoryName,studioDateKey} from "./admin-calendar-model.mjs";

const copy={
 en:{choose:"Photographer",today:"Today",prev:"Previous month",next:"Next month",refresh:"Refresh",available:"Available",booked:"Booked",pending:"Pending",closed:"Blocked / closed",past:"Past",confirmed:"Confirmed shoots",requests:"Pending requests",availableDays:"Available dates",selectDay:"Select a date to view its bookings.",noBookings:"No active bookings on this date.",noMonthBookings:"No active bookings this month.",dayDetails:"Date details",monthAgenda:"Month schedule",manage:"Manage bookings",customer:"Customer",photographer:"Photographer",photoshoot:"Photoshoot",slot:"slot available",slots:"slots available",week:["Mon","Tue","Wed","Thu","Fri","Sat","Sun"],none:"No photographers have been configured."},
 de:{choose:"Fotograf",today:"Heute",prev:"Vorheriger Monat",next:"Nächster Monat",refresh:"Aktualisieren",available:"Verfügbar",booked:"Gebucht",pending:"Ausstehend",closed:"Gesperrt / geschlossen",past:"Vergangen",confirmed:"Bestätigte Shootings",requests:"Offene Anfragen",availableDays:"Verfügbare Tage",selectDay:"Wählen Sie ein Datum, um die Buchungen zu sehen.",noBookings:"Keine aktiven Buchungen an diesem Datum.",noMonthBookings:"Keine aktiven Buchungen in diesem Monat.",dayDetails:"Tagesdetails",monthAgenda:"Monatsübersicht",manage:"Buchungen verwalten",customer:"Kunde",photographer:"Fotograf",photoshoot:"Fotoshooting",slot:"freier Termin",slots:"freie Termine",week:["Mo","Di","Mi","Do","Fr","Sa","So"],none:"Keine Fotografen konfiguriert."}
};

export default function AdminAvailabilityCalendar({content,bookings,rules,lang,busy,onRefresh,onOpenBookings}){
 const t=copy[lang]||copy.en;
 const locale=lang==="de"?"de-DE":"en-GB";
 const people=content.photographers||[];
 const [selectedPerson,setSelectedPerson]=useState(()=>people[0]?.id||"");
 const [month,setMonth]=useState(()=>studioMonth());
 const [selectedDay,setSelectedDay]=useState(()=>studioDateKey());
 const photographer=people.find(p=>p.id===selectedPerson)||people[0];
 const today=studioDateKey();
 const {cells,stats}=calendarMonth({bookings,photographer:photographer?.id,month,rules,today});
 const chosen=cells.find(cell=>cell.day&&cell.key===selectedDay);
 const monthTitle=new Intl.DateTimeFormat(locale,{month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(month.year,month.month-1,1)));
 const nameOf=id=>people.find(p=>p.id===id)?.name||id;
 const typeOf=slug=>categoryName(content.categories||[],slug,lang);
 const dayTitle=key=>new Date(key+"T12:00:00Z").toLocaleDateString(locale,{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"UTC"});
 const slotText=cell=>cell.free>0?cell.free+" "+(cell.free===1?t.slot:t.slots):"";
 function changeMonth(step){
  setMonth(old=>shiftMonth(old,step));setSelectedDay("");
 }
 function chooseToday(){setMonth(studioMonth());setSelectedDay(studioDateKey())}
 function bookingCard(booking,detail=false){
  return <span className={"ac-event "+(booking.status==="approved"?"is-booked":"is-pending")+(detail?" ac-event-detail":"")} key={booking.id}>
   <span className="ac-event-status"><span className="ac-dot"/> {booking.status==="approved"?t.booked:t.pending}</span>
   <strong title={booking.name}>{booking.name}</strong>
   <span className="ac-event-meta" title={t.photographer+": "+nameOf(booking.photographer)}>{nameOf(booking.photographer)}</span>
   <span className="ac-event-meta" title={t.photoshoot+": "+typeOf(booking.category)}>{typeOf(booking.category)}</span>
  </span>;
 }
 return <section className="admin-panel ac-panel" aria-label={lang==="de"?"Buchungskalender":"Booking calendar"} aria-busy={busy}>
  <div className="ac-top">
   <div className="ac-person-control">
    <span id="ac-person-label" className="ac-label">{t.choose}</span>
    <div className="ac-person-picker" role="group" aria-labelledby="ac-person-label">{people.map(person=><button type="button" key={person.id} className={photographer?.id===person.id?"active":""} aria-pressed={photographer?.id===person.id} onClick={()=>setSelectedPerson(person.id)}><span className="ac-avatar">{person.name.trim().charAt(0).toUpperCase()}</span>{person.name}</button>)}</div>
   </div>
   <button type="button" className="ac-secondary" disabled={busy} onClick={onRefresh}><span aria-hidden="true">↻</span> {t.refresh}</button>
  </div>
  {!photographer?<p role="status">{t.none}</p>:<>
   <div className="ac-summary">
    <div className="ac-metric ac-metric-booked"><i/><div><strong>{stats.confirmed}</strong><span>{t.confirmed}</span></div></div>
    <div className="ac-metric ac-metric-pending"><i/><div><strong>{stats.pending}</strong><span>{t.requests}</span></div></div>
    <div className="ac-metric ac-metric-available"><i/><div><strong>{stats.availableDays}</strong><span>{t.availableDays}</span></div></div>
   </div>
   <div className="ac-calendar-toolbar">
    <div className="ac-month-control">
     <button type="button" className="ac-arrow" aria-label={t.prev} onClick={()=>changeMonth(-1)} disabled={monthKey(month)<="2020-01"}>‹</button>
     <h2>{monthTitle}</h2>
     <button type="button" className="ac-arrow" aria-label={t.next} onClick={()=>changeMonth(1)} disabled={monthKey(month)>="2100-12"}>›</button>
    </div>
    <button type="button" className="ac-secondary" onClick={chooseToday}>{t.today}</button>
   </div>
   <div className="ac-legend">{["available","booked","pending","closed","past"].map(state=><span key={state}><i className={"ac-state-"+state}/>{t[state]}</span>)}</div>
   <div className="ac-calendar" aria-label={monthTitle+" — "+photographer.name}>
    {t.week.map(day=><div className="ac-weekday" key={day}>{day}</div>)}
    {cells.map(cell=>!cell.day?<div key={cell.key} aria-hidden="true" className="ac-blank"/>:<button type="button" key={cell.key} className={"ac-day ac-state-"+cell.state+(cell.key===selectedDay?" selected":"")+(cell.key===today?" is-today":"")} aria-pressed={cell.key===selectedDay} aria-current={cell.key===today?"date":undefined} aria-label={dayTitle(cell.key)+", "+t[cell.state]+(cell.bookings.length?", "+cell.bookings.map(b=>b.name+", "+nameOf(b.photographer)+", "+typeOf(b.category)+", "+(b.status==="approved"?t.booked:t.pending)).join("; "):"")+(slotText(cell)?", "+slotText(cell):"")} onClick={()=>setSelectedDay(cell.key)}>
      <span className="ac-day-head"><span className="ac-day-number">{cell.day}</span><span className="ac-mobile-count">{cell.bookings.length||""}</span></span>
      <span className="ac-day-status"><i/>{t[cell.state]}</span>
      {cell.bookings.length>0&&<span className="ac-events">{cell.bookings.map(b=>bookingCard(b))}</span>}
      {cell.bookings.length>0&&cell.free>0&&<span className="ac-free-slots">{slotText(cell)}</span>}
     </button>)}
   </div>
   <div className="ac-detail" aria-live="polite">
    <div className="ac-detail-heading"><div><span className="ac-label">{t.dayDetails}</span><h3>{chosen?dayTitle(chosen.key):t.selectDay}</h3></div>{chosen&&<span className={"ac-state-badge ac-state-"+chosen.state}>{t[chosen.state]}</span>}</div>
    {chosen&&<>{chosen.bookings.length?<div className="ac-detail-events">{chosen.bookings.map(b=>bookingCard(b,true))}</div>:<p className="ac-empty">{t.noBookings}</p>}{chosen.free>0&&<p className="ac-remaining">{slotText(chosen)}</p>}</>}
    <button type="button" className="ac-secondary" onClick={onOpenBookings}>{t.manage} <span aria-hidden="true">↗</span></button>
   </div>
   <div className="ac-mobile-agenda"><h3>{t.monthAgenda}</h3>{stats.bookedDays===0?<p>{t.noMonthBookings}</p>:cells.filter(cell=>cell.bookings?.length).map(cell=><div className="ac-agenda-day" key={cell.key}><strong>{dayTitle(cell.key)}</strong><div className="ac-detail-events">{cell.bookings.map(b=>bookingCard(b,true))}</div></div>)}</div>
  </>}
 </section>
}