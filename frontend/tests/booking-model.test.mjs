import {test} from "node:test";
import assert from "node:assert/strict";
import {studioMonth,monthKey,shiftMonth,monthCells,availabilityKey,currentAvailability,selectableDate} from "../app/components/booking-model.mjs";

test("studio month follows Berlin rather than the browser's time zone",()=>{
 assert.deepEqual(studioMonth(new Date("2026-12-31T22:30:00Z")),{year:2026,month:12});
 assert.deepEqual(studioMonth(new Date("2026-12-31T23:30:00Z")),{year:2027,month:1});
});
test("month navigation wraps the year",()=>{
 assert.deepEqual(shiftMonth({year:2026,month:12},1),{year:2027,month:1});
 assert.deepEqual(shiftMonth({year:2027,month:1},-1),{year:2026,month:12});
 assert.equal(monthKey({year:2026,month:2}),"2026-02");
});
test("calendar includes leap days and Monday-aligned cells",()=>{
 const cells=monthCells({year:2028,month:2});
 assert.equal(cells.filter(c=>c.day).length,29);
 assert.equal(cells[0].day,undefined);
 assert.equal(cells[1].day,1);
 assert.equal(cells.at(-1).key,"2028-02-29");
 const ordinary=monthCells({year:2026,month:2});
 assert.equal(ordinary.filter(c=>c.day).length,28);
});
test("no photographer selected means no request or selectable date",()=>{
 const m={year:2026,month:12},key=availabilityKey("",m);
 assert.equal(key,"");assert.equal(currentAvailability(null,key),null);
 assert.equal(selectableDate(null,key,"2026-12-25"),false);
});
test("only available dates from the exact photographer and month can be chosen",()=>{
 const m={year:2026,month:12};
 const a=availabilityKey("person-1",m),b=availabilityKey("person-2",m);
 const snapshot={key:a,status:"ready",dates:{"2026-12-15":"available","2026-12-16":"booked","2026-12-17":"pending","2026-12-18":"unavailable"}};
 assert.equal(selectableDate(snapshot,a,"2026-12-15"),true);
 for(const d of ["2026-12-16","2026-12-17","2026-12-18",""])assert.equal(selectableDate(snapshot,a,d),false);
 assert.equal(selectableDate(snapshot,b,"2026-12-15"),false);
 assert.equal(selectableDate(snapshot,availabilityKey("person-1",{year:2027,month:1}),"2026-12-15"),false);
 assert.equal(selectableDate({...snapshot,status:"loading"},a,"2026-12-15"),false);
 assert.equal(selectableDate({...snapshot,status:"error"},a,"2026-12-15"),false);
});
