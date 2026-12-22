"use client";
import {useEffect,useRef} from "react";
import * as THREE from "three";

export default function HeroScene({photos, label}){
  const mount=useRef(null), fallback=useRef(null);
  useEffect(()=>{
    const host=mount.current;if(!host||!photos.length)return;
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    let renderer, loop, observer, disposed=false; const textures=[];
    const scene=new THREE.Scene();const camera=new THREE.PerspectiveCamera(35,1,.1,100);camera.position.set(0,0,8.4);
    try{renderer=new THREE.WebGLRenderer({alpha:true,antialias:true});}catch{return;}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.7));renderer.outputColorSpace=THREE.SRGBColorSpace;host.appendChild(renderer.domElement);
    fallback.current.style.opacity="0";
    const main=new THREE.Group();scene.add(main);
    const gold=new THREE.MeshStandardMaterial({color:0xbfa98b,metalness:.68,roughness:.26});
    const ring=new THREE.Mesh(new THREE.TorusGeometry(1.45,.018,10,100),gold);ring.rotation.set(.15,.32,.1);main.add(ring);
    const ring2=new THREE.Mesh(new THREE.TorusGeometry(1.62,.009,8,96),gold);ring2.rotation.set(-.18,-.35,.2);main.add(ring2);
    scene.add(new THREE.AmbientLight(0xffffff,2.2));const light=new THREE.DirectionalLight(0xffdfb0,2.8);light.position.set(4,5,5);scene.add(light);
    const loader=new THREE.TextureLoader();const cards=[];
    photos.slice(0,3).forEach((url,i)=>{
      const g=new THREE.Group();const frame=new THREE.Mesh(new THREE.BoxGeometry(1.65,2.0,.045),new THREE.MeshStandardMaterial({color:0xf8f2e9,roughness:.85}));g.add(frame);
      const photo=new THREE.Mesh(new THREE.PlaneGeometry(1.48,1.68),new THREE.MeshBasicMaterial({color:0xb99e80}));photo.position.set(0,.08,.029);g.add(photo);
      loader.load(url,t=>{if(disposed){t.dispose();return;}t.colorSpace=THREE.SRGBColorSpace;photo.material.map=t;photo.material.color.set(0xffffff);photo.material.needsUpdate=true;textures.push(t)});
      const angle=(i-1)*.57;g.position.set((i-1)*1.28,Math.abs(i-1)*.13,i===1?.35:-.24);g.rotation.set(.025,(i-1)*-.29,(i-1)*-.14);
      main.add(g);cards.push({g,angle,y:g.position.y});
    });
    const pointer={x:0,y:0};const onMove=e=>{const r=host.getBoundingClientRect();pointer.x=(e.clientX-r.left)/r.width-.5;pointer.y=(e.clientY-r.top)/r.height-.5;};const onLeave=()=>{pointer.x=0;pointer.y=0};
    host.addEventListener("pointermove",onMove);host.addEventListener("pointerleave",onLeave);
    function resize(){let w=host.clientWidth,h=host.clientHeight;if(w&&h){renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}}
    observer=new ResizeObserver(resize);observer.observe(host);resize();
    const clock=new THREE.Clock();let visible=true;const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting});io.observe(host);
    const draw=()=>{if(disposed)return;const t=clock.getElapsedTime();if(visible){main.rotation.y+=(pointer.x*.38+Math.sin(t*.46)*.08-main.rotation.y)*.035;main.rotation.x+=(-pointer.y*.25-main.rotation.x)*.035;cards.forEach(({g,y},i)=>g.position.y=y+Math.sin(t*.85+i*1.1)*.065);ring.rotation.z=t*.045;ring2.rotation.z=-t*.04;renderer.render(scene,camera);}loop=requestAnimationFrame(draw)};draw();
    return()=>{disposed=true;cancelAnimationFrame(loop);observer?.disconnect();io.disconnect();host.removeEventListener("pointermove",onMove);host.removeEventListener("pointerleave",onLeave);textures.forEach(t=>t.dispose());scene.traverse(o=>{o.geometry?.dispose();if(o.material)o.material.dispose()});renderer.dispose();renderer.domElement.remove();if(fallback.current)fallback.current.style.opacity="1"};
  },[photos.join("|")]);
  return <div className="hero-scene" role="img" aria-label={label}><div ref={fallback} className="scene-fallback">{photos.slice(0,3).map((p,i)=><img key={p+i} src={p} alt=""/>)}</div><div className="scene-canvas" ref={mount}/></div>
}
