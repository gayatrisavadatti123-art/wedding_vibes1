export function studioMonth(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit"}).formatToParts(now);
 const y=Number(parts.find(p=>p.type==="year").value),m=Number(parts.find(p=>p.type==="month").value);
 return {year:y,month:m};
}
export function monthKey(month){return month.year+"-"+String(month.month).padStart(2,"0")}
export function shiftMonth(month,step){
 const d=new Date(Date.UTC(month.year,month.month-1+step,1));
 return {year:d.getUTCFullYear(),month:d.getUTCMonth()+1}
}
export function monthCells(month){
 const y=month.year,m=month.month;
 const leading=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7;
 const count=new Date(Date.UTC(y,m,0)).getUTCDate();
 return [...Array.from({length:leading},(_,i)=>({key:"blank-"+i})),...Array.from({length:count},(_,i)=>({key:monthKey(month)+"-"+String(i+1).padStart(2,"0"),day:i+1}))];
}
export function availabilityKey(photographer,month){return photographer?photographer+"|"+monthKey(month):""}
export function currentAvailability(snapshot,key){return key&&snapshot?.key===key?snapshot:null}
export function selectableDate(snapshot,key,date){return Boolean(date&&currentAvailability(snapshot,key)?.status==="ready"&&snapshot.dates[date]==="available")}
