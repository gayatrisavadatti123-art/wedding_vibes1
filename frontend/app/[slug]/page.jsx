import {notFound,redirect} from "next/navigation";
import Studio from "../components/Studio";
import seed from "../content.json";

const pages=["about","services","booking","contact","reviews","impressum","privacy"];
const titles={about:"About us",services:"Photography",booking:"Booking",contact:"Contact",reviews:"Reviews",impressum:"Legal notice",privacy:"Privacy policy"};
async function categories(){try{const r=await fetch((process.env.API_INTERNAL_URL||"http://127.0.0.1:8000")+"/api/content",{cache:"no-store"});if(r.ok)return (await r.json()).categories}catch{}return seed.categories}
export async function generateMetadata({params}){
 const {slug}=await params;const category=(await categories()).find(c=>c.slug===slug);
 return {title:category?.title.en||titles[slug]||"Photography",description:category?.description.en||seed.seoDescription.en};
}
export default async function Page({params}){const {slug}=await params;if(slug==="gallery")redirect("/services");if(!pages.includes(slug)){if((await categories()).some(c=>c.slug===slug))redirect("/services#"+slug);notFound()}return <Studio page={slug}/>}
