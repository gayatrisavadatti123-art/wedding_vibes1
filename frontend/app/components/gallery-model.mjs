export const MAX_SECTION_PHOTOS=40;
const FORMATS=new Set(["image/jpeg","image/png","image/webp","image/avif"]);
export const validPhotoFile=file=>FORMATS.has(file.type)&&file.size>0&&file.size<=12*1024*1024;
export function applyGallerySelection(existing,incoming,replacement=null){
 if(!incoming.length)return existing;
 const next=existing.slice();
 if(replacement===null){
  if(next.length+incoming.length>MAX_SECTION_PHOTOS)throw new RangeError("GALLERY_LIMIT");
  next.push(...incoming);
 }else if(Number.isInteger(replacement)&&replacement>=0&&replacement<next.length){
  next.splice(replacement,1,incoming[0]);
 }
 return next;
}
export const removeGalleryPhoto=(items,index)=>items.filter((_,i)=>i!==index);
export const visibleGalleryPhotos=(items,expanded)=>expanded?items:items.slice(0,4);
export const galleryColumns=items=>items.length===3?3:4;
