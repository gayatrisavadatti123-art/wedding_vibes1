/* Static renderer for the actual JSX component tree. No production code is
   replaced by this harness; it is a structural check and generates a preview. */
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const ts=require(process.env.TYPESCRIPT_PATH||"typescript");
const root=path.resolve(__dirname,".."),cache=new Map();
const providerSymbol=Symbol("provider"),fragmentSymbol=Symbol("fragment");
const jsx=(type,props,key)=>({type,props:props||{},key});
let renderLanguage="de",actualPhoto=false,testAdmin=false,studioIndex=-1,bookingIndex=-1,bookingFixture=null,calendarIndex=-1,calendarFixture=null,adminPageIndex=-1,adminPageFixture=null;
const React={
 useState:value=>{
  if(calendarIndex>=0){const j=calendarIndex++;if(calendarFixture&&j<calendarFixture.length)return [calendarFixture[j],()=>{}]}
  if(adminPageIndex>=0){const j=adminPageIndex++;if(adminPageFixture&&j<adminPageFixture.length)return [adminPageFixture[j],()=>{}]}
  const isStudio=studioIndex>=0;const i=isStudio?studioIndex++:-1;
  if(bookingIndex>=0){const j=bookingIndex++;if(bookingFixture&&j<bookingFixture.length)return [bookingFixture[j],()=>{}]}
  if(isStudio&&i===0&&actualPhoto)return [{...value,photos:[...value.photos,{id:"real-1",category:"weddings",url:"/uploads/actual.jpg",alt_en:"Real uploaded photograph",alt_de:"Echte Aufnahme",featured:true,placeholder:false}]},()=>{}];
  if(isStudio&&i===3)return [testAdmin,()=>{}];
  return [value==="en"?renderLanguage:typeof value==="function"?value():value,()=>{}]
 },
 useRef:value=>({current:value}),
 useEffect:()=>{},useContext:ctx=>ctx.current,
 createContext:initial=>{const c={current:initial};c.Provider={kind:providerSymbol,context:c};return c}
};
const runtime={jsx,jsxs:jsx,Fragment:fragmentSymbol};
function runModule(file){
 file=path.resolve(file);
 if(cache.has(file))return cache.get(file).exports;
 if(file.endsWith(".json"))return JSON.parse(fs.readFileSync(file,"utf8"));
 const text=fs.readFileSync(file,"utf8");
 if(file.endsWith(".jsx")){
  const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JSX);
  assert.equal(source.parseDiagnostics.length,0,file+" JSX syntax");
 }
 const output=ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true},fileName:file.replace(/\.mjs$/,".js"),reportDiagnostics:true});
 assert(!output.diagnostics?.some(x=>x.category===ts.DiagnosticCategory.Error),file+" transpilation");
 const mod={exports:{}};cache.set(file,mod);
 function req(name){
  if(name==="react")return React;
  if(name==="react/jsx-runtime")return runtime;
  if(name==="next/link")return props=>jsx("a",props);
  if(name==="three")return {};
  if(name.startsWith(".")){
   const base=path.resolve(path.dirname(file),name);
   const target=[base,base+".jsx",base+".js",base+".mjs",base+".json"].find(x=>fs.existsSync(x)&&fs.statSync(x).isFile());
   if(!target)throw Error("Cannot resolve "+name);
   return runModule(target);
  }
  throw Error("Unexpected dependency "+name);
 }
 new Function("require","module","exports",output.outputText)(req,mod,mod.exports);
 return mod.exports;
}
function resolve(node){
 if(node===undefined||node===null||typeof node==="boolean")return [];
 if(Array.isArray(node))return node.flatMap(resolve);
 if(typeof node==="string"||typeof node==="number")return [String(node)];
 if(node.type===fragmentSymbol)return resolve(node.props.children);
 if(node.type?.kind===providerSymbol){
  const c=node.type.context,old=c.current;c.current=node.props.value;
  try{return resolve(node.props.children)}finally{c.current=old}
 }
 if(typeof node.type==="function"){if(node.type.name==="AdminAvailabilityCalendar"){calendarIndex=0;const result=node.type(node.props);calendarIndex=-1;return resolve(result)}if(node.type.name==="Admin"){adminPageIndex=0;const result=node.type(node.props);adminPageIndex=-1;return resolve(result)}if(node.type.name==="BookingFlow"){bookingIndex=0;const result=node.type(node.props);bookingIndex=-1;return resolve(result)}if(node.type.name==="Studio"){studioIndex=0;const result=node.type(node.props);studioIndex=-1;return resolve(result)}return resolve(node.type(node.props))}
 return [{tag:node.type,props:node.props,children:resolve(node.props.children)}];
}
function find(nodes,predicate){
 return nodes.flatMap(n=>typeof n==="string"?[]:[...(predicate(n)?[n]:[]),...find(n.children,predicate)]);
}
const hasClass=(node,c)=>String(node.props.className||"").split(/\s+/).includes(c);
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const attrMap={className:"class",htmlFor:"for",tabIndex:"tabindex",autoComplete:"autocomplete",fetchPriority:"fetchpriority",maxLength:"maxlength",minLength:"minlength",readOnly:"readonly",autoFocus:"autofocus"};
const voidTags=new Set(["img","input","br","hr","meta","link","wbr","source"]);
function html(nodes){
 return nodes.map(n=>{
  if(typeof n==="string")return esc(n);
  const attrs=Object.entries(n.props).filter(([k,v])=>k!=="children"&&k!=="ref"&&!k.startsWith("on")&&v!==undefined&&v!==null&&typeof v!=="function").map(([k,v])=>{
   if(k==="style")v=Object.entries(v).map(([a,b])=>a.replace(/[A-Z]/g,x=>"-"+x.toLowerCase())+":"+b).join(";");
   if(k==="dangerouslySetInnerHTML")return "";
   if(typeof v==="boolean"&&!k.startsWith("aria-")&&!k.startsWith("data-"))return v?" "+(attrMap[k]||k):"";
   return " "+(attrMap[k]||k)+'="'+esc(v)+'"';
  }).join("");
  return "<"+n.tag+attrs+">"+(voidTags.has(n.tag)?"":html(n.children)+"</"+n.tag+">");
 }).join("");
}
const Studio=runModule(path.join(root,"app/components/Studio.jsx")).default;
const content=JSON.parse(fs.readFileSync(path.join(root,"app/content.json"),"utf8"));
const routes=["home","services","about","contact","booking","reviews","impressum","privacy"];
const design=fs.readFileSync(path.join(root,"app/brand-v8.css"),"utf8");
assert.match(design,/\.wv-home-hero \.wv-theme-content\s*\{[^}]*z-index:auto;[^}]*isolation:auto;/);
assert.match(design,/\.wv-home-emblem\.wv-floating-emblem\s*\{[^}]*z-index:auto;[^}]*isolation:auto;/);
assert.match(design,/\.wv-home-emblem\.wv-floating-emblem \.wv-reference-logo--hero\s*\{[^}]*mix-blend-mode:multiply/);
assert.match(design,/mask-composite:intersect/);
const output={};let count=0;
for(const page of routes){
 output[page]={};
 for(const language of ["de","en"]){
  renderLanguage=language;
  const tree=resolve(jsx(Studio,{page})),sections=find(tree,n=>n.tag==="section"&&hasClass(n,"wv-theme"));
  assert(sections.length>0,page);
  assert.equal(find(tree,n=>hasClass(n,"header-book")).length,0);
  const nav=find(tree,n=>n.tag==="nav"&&hasClass(n,"nav"))[0];
  assert.deepEqual(find(nav.children,n=>n.tag==="a").map(n=>n.props.href),["/","/services","/about","/booking","/contact"]);
  assert.equal(find(tree,n=>n.tag==="a"&&n.props.href==="/gallery").length,0);
  for(const section of sections){
   const k=section.props["data-theme-section"];
   assert.equal(find(section.children,n=>hasClass(n,"wv-theme-background")).length,1,page+"/"+k+" background");
   const cards=find(section.children,n=>hasClass(n,"wv-photo-card"));
   for(const card of cards){assert.equal(find(card.children,n=>n.tag==="img").length,1);assert.equal(typeof card.props.onPointerMove,"function")}
   count++;
  }
  const header=find(tree,n=>hasClass(n,"site-header"))[0];
  const headerLogo=find(header.children,n=>hasClass(n,"wv-reference-logo"))[0];
  assert(headerLogo,"Every page header must display the reference mark");
  assert.equal(find(headerLogo.children,n=>n.tag==="img"&&n.props.src==="/photos/wedding-vibes-logo.png"&&n.props.loading==="eager").length,1);
  if(page==="home"){
   assert.equal(sections.length,1);
   assert.equal(find(tree,n=>hasClass(n,"wv-person-card")).length,0);
   assert.equal(find(tree,n=>hasClass(n,"wv-reference-logo--hero")).length,1);
   const emblem=find(tree,n=>hasClass(n,"wv-floating-emblem"))[0];assert(emblem);
   const ring=find(emblem.children,n=>hasClass(n,"wv-gold-orbits"))[0];assert(ring);
   assert.equal(find(ring.children,n=>n.tag==="i").length,3);
   assert.equal(find(emblem.children,n=>hasClass(n,"wv-hero-glint")).length,1);
   assert.equal(find(emblem.children,n=>n.tag==="img"&&n.props.src==="/photos/wedding-vibes-logo.png").length,1);
   if(language==="en")assert(html(tree).includes("At Wedding Vibes Photography"));
  }
  if(page==="services"){
   assert.equal(find(tree,n=>hasClass(n,"wv-collection")).length,content.categories.length);
   assert.equal(find(tree,n=>hasClass(n,"wv-photo-card")).length,0,"No sample photos as genuine public work");
   assert.equal(find(tree,n=>hasClass(n,"wv-add")).length,0);
  }
  if(page==="about"){
   assert.equal(find(tree,n=>hasClass(n,"wv-service-card")).length,content.categories.length);
   assert.equal(find(tree,n=>hasClass(n,"wv-person-card")).length,0)
  }
  if(page==="contact"){
   assert.equal(find(tree,n=>hasClass(n,"calendar-grid")).length,0);
   assert.equal(find(tree,n=>hasClass(n,"wv-person-card")).length,2);
   assert.equal(find(tree,n=>hasClass(n,"form-card")).length,0);
   assert(html(tree).includes("Allwin")&&html(tree).includes("Marc"));
   assert(html(tree).includes("tel:017656982785")&&html(tree).includes("tel:015164101426"));
   assert(html(tree).includes("mailto:weddingvibes.kontakt@gmail.com"));
  }
  if(page==="booking"){
   assert.equal(find(tree,n=>hasClass(n,"calendar-grid")).length,1);
   const select=find(tree,n=>n.tag==="select"&&n.props.name==="photographer")[0];assert.equal(select.props.value,"");
   assert.equal(find(select.children,n=>n.tag==="option").length,3);
   assert(find(tree,n=>hasClass(n,"calendar-day")).every(n=>n.props.disabled));
   assert.equal(find(tree,n=>hasClass(n,"wv-booking-submit"))[0].props.disabled,true);
   for(const field of ["name","phone","email","category","consent"])assert(find(tree,n=>n.props.name===field).length>=1);
  }
  output[page][language]=html(tree);
  console.log(page+"/"+language+": "+sections.length+" themed sections checked");
 }
}
renderLanguage="en";actualPhoto=true;
let tree=resolve(jsx(Studio,{page:"services"}));
assert.equal(find(tree,n=>hasClass(n,"wv-photo-card")).length,1);
assert.equal(find(tree,n=>n.tag==="img"&&n.props.src==="/uploads/actual.jpg").length,2); // gallery plus blurred theme background
assert.equal(find(tree,n=>hasClass(n,"wv-add")).length,0);
testAdmin=true;tree=resolve(jsx(Studio,{page:"services"}));
assert.equal(find(tree,n=>hasClass(n,"wv-add")).length,content.categories.length);
assert.equal(find(tree,n=>hasClass(n,"wv-photo-sample-tag")).length,content.categories.length*3);
assert.equal(find(tree,n=>hasClass(n,"wv-photo-card")).length,content.categories.length*3+1);
testAdmin=false;actualPhoto=false;
const mockMonth={year:2026,month:12},snapshot={key:"person-1|2026-12",status:"ready",dates:{"2026-12-25":"available","2026-12-26":"booked","2026-12-27":"pending","2026-12-28":"unavailable"}};
bookingFixture=["person-1",mockMonth,snapshot,0,"2026-12-25","weddings",null,false];
tree=resolve(jsx(Studio,{page:"booking"}));
assert.equal(find(tree,n=>hasClass(n,"calendar-day")&&hasClass(n,"chosen")).length,1);
assert.equal(find(tree,n=>hasClass(n,"calendar-day")&&hasClass(n,"booked")).length,1);
assert.equal(find(tree,n=>hasClass(n,"calendar-day")&&hasClass(n,"pending")).length,1);
assert.equal(find(tree,n=>hasClass(n,"wv-booking-submit"))[0].props.disabled,false);
bookingFixture=["person-2",mockMonth,snapshot,0,"2026-12-25","weddings",null,false];
tree=resolve(jsx(Studio,{page:"booking"}));
assert(find(tree,n=>hasClass(n,"calendar-day")).every(n=>n.props.disabled),"Stale Allwin response must not become Marc availability");
assert.equal(find(tree,n=>hasClass(n,"wv-booking-submit"))[0].props.disabled,true);
console.log("PASS: Booking flow initial photographer gate, required form fields, calendar statuses, chosen date, and stale photographer response protection");
console.log("PASS: "+count+" themed sections across "+routes.length+" bilingual routes; uploaded portfolio visible to visitors, samples hidden, admin upload and sample controls retained, Contact profile contact links and no form/calendar");
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(output),"utf8");


/* Render the actual private admin calendar with a deterministic fixture. */
const Admin=runModule(path.join(root,"app/admin/page.jsx")).default;
const testRules={capacity:1,working_days:[0,1,2,3,4,5,6],blocked_dates:[]};
const adminFixtures=[
 {id:101,photographer:"person-1",date:"2026-12-24",status:"approved",name:"Example Client A",category:"weddings",slot:1},
 {id:102,photographer:"person-2",date:"2026-12-24",status:"approved",name:"Example Client B",category:"corporate",slot:1},
 {id:103,photographer:"person-1",date:"2026-12-25",status:"pending",name:"Example Client C",category:"family",slot:1},
 {id:104,photographer:"person-1",date:"2026-12-26",status:"cancelled",name:"Cancelled Client",category:"weddings",slot:null}
];
const adminData={content,rules:testRules,bookings:adminFixtures,photos:[],enquiries:[],reviews:[]};
adminPageFixture=["en",adminData,true,"rules","","weddings","",null,false,"",testRules];
calendarFixture=["person-1",{year:2026,month:12},"2026-12-24"];
let calendarTree=resolve(jsx(Admin,{}));
assert.equal(find(calendarTree,n=>hasClass(n,"ac-calendar")).length,1);
assert.equal(find(calendarTree,n=>hasClass(n,"ac-day")).length,31);
assert.equal(find(calendarTree,n=>hasClass(n,"ac-shared-rules")).length,1);
const personButtons=find(calendarTree,n=>n.tag==="button"&&(hasClass(n,"active")||n.props["aria-pressed"]===false)&&find(n.children,x=>hasClass(x,"ac-avatar")).length);
assert.equal(personButtons.length,2);
let calendarHTML=html(calendarTree);
assert(calendarHTML.includes("Example Client A")&&calendarHTML.includes("Allwin")&&calendarHTML.includes("Wedding Photography"));
assert(calendarHTML.includes("Example Client C")&&calendarHTML.includes("Pending"));
assert(!calendarHTML.includes("Example Client B")&&!calendarHTML.includes("Cancelled Client"));
assert.equal(find(calendarTree,n=>hasClass(n,"ac-day")&&hasClass(n,"ac-state-booked")).length,1);
assert.equal(find(calendarTree,n=>hasClass(n,"ac-day")&&hasClass(n,"ac-state-pending")).length,1);
calendarFixture=["person-2",{year:2026,month:12},"2026-12-24"];
calendarTree=resolve(jsx(Admin,{}));calendarHTML=html(calendarTree);
assert(calendarHTML.includes("Example Client B")&&calendarHTML.includes("Marc")&&calendarHTML.includes("Corporate Events"));
assert(!calendarHTML.includes("Example Client A")&&!calendarHTML.includes("Example Client C"));
assert.equal(find(calendarTree,n=>hasClass(n,"ac-day")&&hasClass(n,"ac-state-booked")).length,1);
adminPageFixture[0]="de";
calendarTree=resolve(jsx(Admin,{}));
assert(html(calendarTree).includes("Gebucht")&&html(calendarTree).includes("Example Client B"));
if(process.argv[3])fs.writeFileSync(process.argv[3],html(calendarTree),"utf8");
console.log("PASS: Admin tab calendar displays the correct person-specific customer, photographer, photography type, confirmed/pending status, date details and shared rules in both languages.");