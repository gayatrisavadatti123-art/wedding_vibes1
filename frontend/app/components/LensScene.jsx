"use client";
import {useEffect,useRef} from "react";
import * as THREE from "three";

// A small photographic lens/aperture sculpture. The foreground photographs are
// HTML cards with CSS perspective so they remain accessible without WebGL.
export default function LensScene(){
 const hostRef=useRef(null);
 useEffect(()=>{
  const host=hostRef.current;if(!host||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  let renderer,frame=0,visible=false,disposed=false;
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(36,1,.1,50);
  camera.position.set(0,0,6.8);
  try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:"low-power"})}catch{return}
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.35));renderer.setClearColor(0,0);
  host.appendChild(renderer.domElement);
  const group=new THREE.Group();scene.add(group);
  const gold=new THREE.MeshStandardMaterial({color:0xd7b88a,metalness:.68,roughness:.31,transparent:true,opacity:.82});
  [1.18,1.43,1.7].forEach((radius,i)=>{const ring=new THREE.Mesh(new THREE.TorusGeometry(radius,.012+i*.004,8,72),gold);ring.rotation.set(i*.22-.14,i*.21,.2);ring.position.z=i*.09;group.add(ring)});
  const shutter=new THREE.Group();const bladeMat=new THREE.MeshStandardMaterial({color:0xbda17a,metalness:.6,roughness:.4,transparent:true,opacity:.4,side:THREE.DoubleSide});
  for(let i=0;i<6;i++){
    const shape=new THREE.Shape();shape.moveTo(.32,.09);shape.lineTo(1.13,-.22);shape.lineTo(.99,.47);shape.lineTo(.42,.81);shape.closePath();
    const blade=new THREE.Mesh(new THREE.ShapeGeometry(shape),bladeMat);blade.rotation.z=i*Math.PI/3;blade.position.z=.23+i*.006;shutter.add(blade)
  }
  group.add(shutter);scene.add(new THREE.AmbientLight(0xffffff,1.6));const light=new THREE.DirectionalLight(0xffdbac,3);light.position.set(1,3,5);scene.add(light);
  const resize=()=>{if(disposed)return;const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()};
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  const draw=t=>{if(disposed||!visible)return;group.rotation.y=Math.sin(t*.00075)*.32;group.rotation.x=.18+Math.sin(t*.00055)*.14;shutter.rotation.z=t*.00023;renderer.render(scene,camera);frame=requestAnimationFrame(draw)};
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;cancelAnimationFrame(frame);if(visible&&!disposed)frame=requestAnimationFrame(draw)});io.observe(host);
  return()=>{disposed=true;cancelAnimationFrame(frame);io.disconnect();observer.disconnect();scene.traverse(o=>o.geometry?.dispose());gold.dispose();bladeMat.dispose();renderer.dispose();renderer.domElement.remove()};
 },[]);
 return <div className="wv-lens-3d" aria-hidden="true"><div className="wv-lens-fallback"><i/><i/><i/></div><div className="wv-lens-canvas" ref={hostRef}/></div>
}
