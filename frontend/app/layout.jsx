import "./styles.css";
import "./section-gallery.css";
import "./brand-v3.css";
import "./brand-v4.css";
import "./brand-v5.css";
import "./brand-v6.css";
import "./brand-v7.css";
import "./brand-v8.css";
import "./admin-calendar.css";
import seed from "./content.json";

export async function generateMetadata(){
  let c=seed;
  try {const r=await fetch((process.env.API_INTERNAL_URL||"http://127.0.0.1:8000")+"/api/content",{cache:"no-store"});if(r.ok)c=await r.json()}catch{}
  const base=c.siteUrl||process.env.NEXT_PUBLIC_SITE_URL;
  return {
    title:{default:c.seoTitle.en,template:"%s | Wedding Vibes Photography"},
    description:c.seoDescription.en,
    metadataBase:base?new URL(base):undefined,
    openGraph:{title:c.seoTitle.en,description:c.seoDescription.en,type:"website",locale:"en_GB",alternateLocale:"de_DE",images:[c.hero]},
    twitter:{card:"summary_large_image",title:c.seoTitle.en,description:c.seoDescription.en,images:[c.hero]},
    icons:{icon:c.favicon||c.logo||"/photos/wv-favicon.png"}
  }
}

export default function RootLayout({children}) {
  const base=process.env.NEXT_PUBLIC_SITE_URL;
  const schema={"@context":"https://schema.org","@type":"ProfessionalService","name":"Wedding Vibes Photography","description":seed.seoDescription.en,"areaServed":{"@type":"Country","name":"Germany"},...(base?{url:base,image:new URL(seed.hero,base).href}:{})};
  return <html lang="en"><body><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,"\\u003c")}}/>{children}</body></html>
}

