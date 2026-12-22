import test from "node:test";
import assert from "node:assert/strict";
import {calendarMonth,studioDateKey,categoryName} from "../app/components/admin-calendar-model.mjs";

const month={year:2026,month:12};
const today="2026-12-10";
const rules={capacity:1,working_days:[0,1,2,3,4,5,6],blocked_dates:[]};
const entry=(id,date,photographer,status,slot=1)=>({id,name:"Client "+id,date,photographer,category:"weddings",status,slot});
const bookings=[
 entry(1,"2026-12-12","person-1","approved"),
 entry(2,"2026-12-13","person-1","pending"),
 entry(3,"2026-12-12","person-2","approved"),
 entry(4,"2026-12-14","person-1","cancelled",null),
 entry(5,"2026-12-15","person-1","rejected",null),
 entry(6,"2026-12-04","person-1","approved"),
 entry(7,"2027-01-01","person-1","approved"),
];
const get=(model,date)=>model.cells.find(c=>c.key===date);

test("Berlin date rolls over at the correct time",()=>{
 assert.equal(studioDateKey(new Date("2026-12-10T23:30:00Z")),"2026-12-11");
});
test("all days in a Monday-aligned grid, with complete weeks",()=>{
 const result=calendarMonth({bookings,photographer:"person-1",month,rules,today});
 assert.equal(result.cells.length%7,0);
 assert.equal(result.cells.filter(c=>c.day).length,31);
 assert.equal(result.cells[0].day,undefined);
 assert.equal(result.cells[1].key,"2026-12-01");
});
test("filters each photographer and each month, retains booked history",()=>{
 const allwin=calendarMonth({bookings,photographer:"person-1",month,rules,today});
 const marc=calendarMonth({bookings,photographer:"person-2",month,rules,today});
 assert.deepEqual(get(allwin,"2026-12-12").bookings.map(b=>b.id),[1]);
 assert.deepEqual(get(marc,"2026-12-12").bookings.map(b=>b.id),[3]);
 assert.equal(get(allwin,"2026-12-13").state,"pending");
 assert.equal(get(marc,"2026-12-13").state,"available");
 assert.equal(get(allwin,"2026-12-04").state,"booked");
 assert.equal(get(allwin,"2026-12-04").free,0);
 assert.equal(get(allwin,"2026-12-05").state,"past");
 assert.equal(allwin.stats.confirmed,2);
 assert.equal(allwin.stats.pending,1);
 assert.equal(marc.stats.confirmed,1);
 assert.equal(marc.stats.pending,0);
});
test("cancelled and rejected reservations release the day",()=>{
 const result=calendarMonth({bookings,photographer:"person-1",month,rules,today});
 for(const date of ["2026-12-14","2026-12-15"]){
  assert.equal(get(result,date).state,"available");
  assert.equal(get(result,date).bookings.length,0);
  assert.equal(get(result,date).free,1);
 }
});
test("shared closed dates and non-working weekdays do not hide historical bookings",()=>{
 const result=calendarMonth({bookings,photographer:"person-1",month,rules:{...rules,working_days:[0,1,2,3,4],blocked_dates:["2026-12-12","2026-12-14"]},today});
 assert.equal(get(result,"2026-12-12").state,"booked");
 assert.equal(get(result,"2026-12-12").free,0);
 assert.equal(get(result,"2026-12-14").state,"closed");
 assert.equal(get(result,"2026-12-19").state,"closed");
});
test("multiple reservations on a date retain customer details and show remaining capacity",()=>{
 const three={...rules,capacity:3};
 const result=calendarMonth({bookings:[...bookings,entry(8,"2026-12-12","person-1","pending",2)],photographer:"person-1",month,rules:three,today});
 const date=get(result,"2026-12-12");
 assert.equal(date.state,"booked");
 assert.deepEqual(date.bookings.map(b=>b.id),[1,8]);
 assert.equal(date.free,1);assert.equal(date.approved,1);assert.equal(date.pending,1);
});
test("no selected photographer never reveals bookings",()=>{
 const result=calendarMonth({bookings,photographer:"",month,rules,today});
 assert.equal(result.stats.confirmed,0);assert.equal(result.stats.pending,0);
});
test("localized category title and fallback if a historical category is missing",()=>{
 const categories=[{slug:"weddings",title:{en:"Wedding Photography",de:"Hochzeitsfotografie"}}];
 assert.equal(categoryName(categories,"weddings","de"),"Hochzeitsfotografie");
 assert.equal(categoryName(categories,"family-portraits","en"),"Family Portraits");
});