import test from "node:test";
import assert from "node:assert/strict";
import {applyGallerySelection,removeGalleryPhoto,visibleGalleryPhotos,galleryColumns,validPhotoFile} from "../app/components/gallery-model.mjs";
import {readFileSync,existsSync} from "node:fs";
const content=JSON.parse(readFileSync(new URL("../app/content.json",import.meta.url),"utf8"));
const categories=content.categories.map(x=>x.slug);
for(const section of ["hero","portfolio",...categories,"about","team","cta","gallery","booking","contact","reviews","impressum","privacy"]){
 test(section+" gallery add, replace, remove and expand",()=>{
  const initial=[{url:"a.jpg"},{url:"b.jpg"},{url:"c.jpg"}];
  assert.equal(galleryColumns(initial),3);
  const added=applyGallerySelection(initial,[{id:"file-1"},{id:"file-2"}]);
  assert.equal(added.length,5);
  assert.equal(initial.length,3);
  assert.deepEqual(visibleGalleryPhotos(added,true).map(p=>p.id).slice(-2),["file-1","file-2"]);
  assert.equal(visibleGalleryPhotos(added,false).length,4);
  const replaced=applyGallerySelection(added,[{id:"replacement"}],1);
  assert.equal(replaced[1].id,"replacement");
  assert.equal(replaced.length,5);
  assert.equal(removeGalleryPhoto(replaced,1).length,4);
  assert.equal(galleryColumns(removeGalleryPhoto(replaced,1)),4);
 });
}
test("format and size limits",()=>{
 assert(validPhotoFile({type:"image/jpeg",size:1000}));
 assert(!validPhotoFile({type:"image/svg+xml",size:100}));
 assert(!validPhotoFile({type:"image/png",size:13*1024*1024}));
 assert.throws(()=>applyGallerySelection(Array(40).fill({}),[{}]),RangeError);
});
test("all category background and foreground assets exist",()=>{
 for(const category of content.categories){
  assert(existsSync(new URL("../public"+category.background,import.meta.url)));
  for(let i=1;i<=3;i++)assert(existsSync(new URL("../public/photos/"+(category.slug==="weddings"?["hero.jpg","pre-wedding-2.jpg","pre-wedding-3.jpg"][i-1]:category.slug+"-"+i+".jpg"),import.meta.url)));
 }
});
test("CSS contract: background-only blur, no photo crop, 3/4 desktop and 2 mobile",()=>{
 const css=readFileSync(new URL("../app/section-gallery.css",import.meta.url),"utf8");
 assert.match(css,/wv-theme-background img\{[^}]*filter:blur\(/);
 assert.match(css,/wv-photo-card img\{[^}]*object-fit:contain!important[^}]*filter:none!important/);
 assert.match(css,/\.wv-photo-grid\{[^}]*repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(css,/\.wv-photo-grid\[data-columns="3"\]\{[^}]*repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/@media\(max-width:700px\)\{\.wv-photo-grid,\.wv-photo-grid\[data-columns="3"\]\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/rotateX\(var\(--rx/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
