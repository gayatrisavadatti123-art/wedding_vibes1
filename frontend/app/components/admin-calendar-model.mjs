import {monthCells,monthKey} from "./booking-model.mjs";

export function studioDateKey(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const get=type=>parts.find(p=>p.type===type).value;
 return get("year")+"-"+get("month")+"-"+get("day");
}
export function calendarMonth({bookings=[],photographer,month,rules={},today=studioDateKey()}){
 const cap=Math.max(1,Math.min(10,Math.trunc(Number(rules.capacity)||1)));
 const weekdays=new Set(rules.working_days||[0,1,2,3,4,5,6]);
 const blocked=new Set(rules.blocked_dates||[]);
 const byDay=new Map();
 for(const booking of bookings){
  // Only actual reservations are shown. Released reservations do not consume slots.
  if(!photographer||booking.photographer!==photographer||!["approved","pending"].includes(booking.status)||!String(booking.date).startsWith(monthKey(month)+"-"))continue;
  if(!byDay.has(booking.date))byDay.set(booking.date,[]);
  byDay.get(booking.date).push(booking);
 }
 const stats={confirmed:0,pending:0,availableDays:0,bookedDays:0};
 const cells=monthCells(month).map(cell=>{
  if(!cell.day)return cell;
  const dayBookings=(byDay.get(cell.key)||[]).slice().sort((a,b)=>(a.status==="approved"?0:1)-(b.status==="approved"?0:1)||Number(a.id)-Number(b.id));
  const approved=dayBookings.filter(b=>b.status==="approved").length;
  const pending=dayBookings.length-approved;
  const weekday=(new Date(Date.UTC(month.year,month.month-1,cell.day)).getUTCDay()+6)%7;
  const past=cell.key<today;
  const closed=blocked.has(cell.key)||!weekdays.has(weekday);
  const eligible=!past&&!closed;
  // The public calendar uses reservation count versus daily capacity. Count
  // active bookings conservatively even if an older row has no numbered slot.
  const free=eligible?Math.max(0,cap-dayBookings.length):0;
  const state=approved>0?"booked":pending>0?"pending":past?"past":closed?"closed":"available";
  stats.confirmed+=approved;stats.pending+=pending;if(free>0)stats.availableDays++;if(dayBookings.length)stats.bookedDays++;
  return {...cell,state,bookings:dayBookings,approved,pending,free,capacity:cap,past,closed};
 });
 while(cells.length%7!==0)cells.push({key:"tail-"+cells.length});
 return {cells,stats};
}
export function categoryName(categories,slug,lang){
 const category=categories.find(c=>c.slug===slug);
 return category?.title?.[lang]||category?.title?.en||category?.title?.de||String(slug||"").split("-").map(s=>s.charAt(0).toUpperCase()+s.slice(1)).join(" ");
}