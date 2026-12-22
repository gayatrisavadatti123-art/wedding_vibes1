import copy, os, json, secrets, hashlib, hmac, smtplib, re, io, calendar, time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone, timedelta
from datetime import date as DateOnly
from email.message import EmailMessage
from pathlib import Path
from threading import Lock
from zoneinfo import ZoneInfo
from fastapi import FastAPI, HTTPException, Depends, Request, Response, UploadFile, File, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, EmailStr
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from PIL import Image, ImageOps, UnidentifiedImageError
from .db import Base, engine, SessionLocal, get_db, Setting, Admin, AuthSession, Photo, Booking, Review, Enquiry

SEED = json.loads((Path(__file__).parent / "seed.json").read_text(encoding="utf-8"))
UPLOADS = Path(os.getenv("UPLOAD_DIRECTORY","uploads")).resolve()
UPLOADS.mkdir(parents=True, exist_ok=True)
ORIGINS = [s.strip().rstrip("/") for s in os.getenv("FRONTEND_ORIGIN","http://localhost:3000").split(",")]
SECURE_COOKIE = os.getenv("COOKIE_SECURE","false").lower()=="true"
COOKIE = "wv_session"
Image.MAX_IMAGE_PIXELS = 50_000_000

def berlin_today():
    return datetime.now(ZoneInfo("Europe/Berlin")).date()

def hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256",password.encode(),salt.encode(),600_000).hex()
    return salt+":"+digest

def verify_password(password, hashed):
    return hmac.compare_digest(hash_password(password,hashed.split(":")[0]),hashed)

def config(db, key="content"):
    row = db.get(Setting,key)
    return row.value

def seed_photo_urls(cat):
    if cat["slug"] == "weddings":
        # Existing demonstration images; studio owners can replace them.
        return ["/photos/hero.jpg", "/photos/pre-wedding-2.jpg", "/photos/pre-wedding-3.jpg"]
    return [f'/photos/{cat["slug"]}-{i}.jpg' for i in range(1,4)]

def seed_category_photos(db, cat):
    for i, url in enumerate(seed_photo_urls(cat),1):
        db.add(Photo(category=cat["slug"],url=url,alt_de=cat["title"]["de"],alt_en=cat["title"]["en"],position=i,placeholder=True))

def init_database():
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        row=db.get(Setting,"content")
        if not row:
            db.add(Setting(key="content",value=copy.deepcopy(SEED)))
            db.add(Setting(key="rules",value={"capacity":1,"working_days":[0,1,2,3,4,5,6],"blocked_dates":[]}))
            for cat in SEED["categories"]:
                seed_category_photos(db,cat)
        elif not db.get(Setting,"website-v3"):
            # Non-destructive, one-time layout/content migration. Existing users,
            # custom profile information, uploaded media and bookings stay intact.
            c=copy.deepcopy(row.value)
            c["intro"]=copy.deepcopy(SEED["intro"])
            c["headline"]=copy.deepcopy(SEED["headline"])
            for person in c["photographers"]:
                person.setdefault("phone","")
            if not any(cat["slug"]=="weddings" for cat in c["categories"]):
                wedding=next(cat for cat in SEED["categories"] if cat["slug"]=="weddings")
                c["categories"].insert(0,copy.deepcopy(wedding))
                if not db.scalar(select(Photo.id).where(Photo.category=="weddings").limit(1)):
                    seed_category_photos(db,wedding)
            # The legacy standalone Gallery could contain separately published
            # images. Keep unique non-placeholder work visible in Photography.
            legacy=db.get(Setting,"gallery:gallery")
            if legacy:
                existing_urls=set(db.scalars(select(Photo.url)).all())
                unique=[]
                for item in legacy.value.get("photos",[]):
                    url=item.get("url")
                    if url and not item.get("placeholder") and url not in existing_urls:
                        existing_urls.add(url);unique.append(item)
                if unique:
                    slug="studio-collection"
                    if not any(cat["slug"]==slug for cat in c["categories"]):
                        c["categories"].append({"slug":slug,"title":{"de":"Studio-Kollektion","en":"Studio Collection"},"description":{"de":"Weitere Studioaufnahmen.","en":"Additional photographs from our studio."},"background":""})
                    for position,item in enumerate(unique,1):
                        db.add(Photo(category=slug,url=item["url"],alt_de=item.get("alt_de","Studio-Kollektion"),alt_en=item.get("alt_en","Studio Collection"),position=position,placeholder=False))
            row.value=c
        if not db.get(Setting,"website-v3"):
            db.add(Setting(key="website-v3",value={"installed":True}))
        if not db.get(Setting,"website-v4"):
            # One-time owner-requested identity update; never overwrite uploaded
            # photos, existing logo, custom categories, booking data or later edits.
            existing=db.get(Setting,"content")
            if existing:
                upgraded=copy.deepcopy(existing.value)
                seed_people={person["id"]:person for person in SEED["photographers"]}
                for person in upgraded["photographers"]:
                    supplied=seed_people.get(person["id"])
                    if supplied:
                        for field in ("name","phone","email"):
                            person[field]=supplied[field]
                for language in ("en","de"):
                    if isinstance(upgraded.get("intro",{}).get(language),str):
                        upgraded["intro"][language]=upgraded["intro"][language].replace("Marriage Vibes Photography","Wedding Vibes Photography")
                existing.value=upgraded
            db.add(Setting(key="website-v4",value={"installed":True}))
        if not db.get(Setting,"website-v4-logo"):
            # The owner supplied the exact floral camera logo. Set it once
            # for both new and upgraded installations; preserve later edits.
            existing=db.get(Setting,"content")
            if existing:
                branded=copy.deepcopy(existing.value)
                branded["logo"]=SEED["logo"]
                existing.value=branded
            db.add(Setting(key="website-v4-logo",value={"installed":True}))
        if not db.get(Setting,"website-v7-logo"):
            # Restore the exact owner-approved logo once. Do not modify photos,
            # photographer information, enquiries, galleries or bookings.
            existing=db.get(Setting,"content")
            if existing:
                branded=copy.deepcopy(existing.value)
                branded["logo"]=SEED["logo"]
                existing.value=branded
            db.add(Setting(key="website-v7-logo",value={"installed":True}))
        email, password = os.getenv("ADMIN_EMAIL",""), os.getenv("ADMIN_PASSWORD","")
        if email and password and len(password)>=12 and not db.scalar(select(Admin).where(Admin.email==email.lower())):
            db.add(Admin(email=email.lower(),password_hash=hash_password(password),role="admin"))
        db.commit()

@asynccontextmanager
async def lifespan(app):
    init_database()
    yield

app=FastAPI(title="Wedding Vibes Photography API",version="1.0.0",lifespan=lifespan)
app.add_middleware(CORSMiddleware,allow_origins=ORIGINS,allow_credentials=True,allow_methods=["GET","POST","PUT","DELETE"],allow_headers=["Content-Type"])
app.mount("/uploads",StaticFiles(directory=UPLOADS),name="uploads")

@app.middleware("http")
async def security(request,call_next):
    if request.method not in ("GET","HEAD","OPTIONS"):
        origin=request.headers.get("origin")
        if origin and origin.rstrip("/") not in ORIGINS:
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail":"ORIGIN_NOT_ALLOWED"},status_code=403)
    response=await call_next(request)
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Referrer-Policy"]="strict-origin-when-cross-origin"
    if request.url.path.startswith("/api/admin"):
        response.headers["Cache-Control"]="no-store"
    return response

attempts=defaultdict(deque)
rate_lock=Lock()
def limit(request:Request, bucket:str, count:int, window:int=600):
    key=(bucket,request.client.host if request.client else "unknown")
    with rate_lock:
        q=attempts[key]; now=time.monotonic()
        while q and q[0] < now-window: q.popleft()
        if len(q)>=count: raise HTTPException(429,"TOO_MANY_REQUESTS")
        q.append(now)

def session_hash(token): return hashlib.sha256(token.encode()).hexdigest()
def admin_only(request:Request,db:Session=Depends(get_db)):
    token=request.cookies.get(COOKIE)
    row=db.get(AuthSession,session_hash(token)) if token else None
    if not row: raise HTTPException(401,"LOGIN_REQUIRED")
    expiry=row.expires
    if expiry.tzinfo is None: expiry=expiry.replace(tzinfo=timezone.utc)
    user=db.get(Admin,row.admin_id)
    if expiry<=datetime.now(timezone.utc) or not user or user.role!="admin":
        raise HTTPException(401,"LOGIN_REQUIRED")
    return user

def record(row, exclude=()):
    return {c.name:getattr(row,c.name) for c in row.__table__.columns if c.name not in exclude}

def notify(subject,body):
    host, recipient, sender = os.getenv("SMTP_HOST"), os.getenv("NOTIFY_EMAIL"), os.getenv("SMTP_FROM")
    if not (host and recipient and sender): return
    message=EmailMessage(); message["From"]=sender; message["To"]=recipient; message["Subject"]=subject; message.set_content(body)
    try:
        with smtplib.SMTP(host,int(os.getenv("SMTP_PORT","587")),timeout=15) as smtp:
            smtp.starttls()
            if os.getenv("SMTP_USER"): smtp.login(os.environ["SMTP_USER"],os.environ["SMTP_PASSWORD"])
            smtp.send_message(message)
    except Exception:
        import logging
        logging.exception("SMTP notification failed; enquiry remains in database.")

class Login(BaseModel):
    email: str
    password: str=Field(min_length=1,max_length=1024)

class EnquiryInput(BaseModel):
    name:str=Field(min_length=2,max_length=120)
    email:EmailStr
    phone:str=Field(min_length=5,max_length=60)
    category:str
    photographer:str
    date:DateOnly|None=None
    message:str=Field(default="",max_length=3000)
    consent:bool
    website:str=Field(default="",max_length=200)

class ReviewInput(BaseModel):
    name:str=Field(min_length=2,max_length=120)
    email:EmailStr
    rating:int=Field(ge=1,le=5)
    text:str=Field(min_length=10,max_length=2000)
    consent:bool
    website:str=""

class Rules(BaseModel):
    capacity:int=Field(ge=1,le=10)
    working_days:list[int]
    blocked_dates:list[date]

def check_submission(value, db):
    if not value.consent or value.website: raise HTTPException(400,"INVALID_CONSENT_OR_SPAM")
    c=config(db)
    if value.photographer not in [p["id"] for p in c["photographers"]] or value.category not in [x["slug"] for x in c["categories"]]:
        raise HTTPException(422,"INVALID_SELECTION")

def lock_calendar(db):
    # Serializes capacity/booking changes in both supported database engines.
    if engine.dialect.name=="sqlite":
        db.execute(text("BEGIN IMMEDIATE"))
    else:
        db.execute(select(Setting).where(Setting.key=="rules").with_for_update()).scalar_one()

def eligible(day,rules):
    return day>=berlin_today() and day.weekday() in rules["working_days"] and day.isoformat() not in rules["blocked_dates"]

def active_slots(db, photographer, day):
    return db.scalars(select(Booking.slot).where(Booking.photographer==photographer,Booking.date==day,Booking.slot.is_not(None))).all()

def find_slot(db, photographer, day, rules):
    if not eligible(day,rules): raise HTTPException(409,"DATE_UNAVAILABLE")
    slots=active_slots(db,photographer,day)
    for slot in range(1,rules["capacity"]+1):
        if slot not in slots: return slot
    raise HTTPException(409,"DATE_UNAVAILABLE")

@app.get("/api/health")
def health(): return {"status":"ok"}

@app.get("/api/content")
def content(db:Session=Depends(get_db)):
    photos=db.scalars(select(Photo).where(Photo.visible==True).order_by(Photo.category,Photo.position,Photo.id)).all()
    sections=db.scalars(select(Setting).where(Setting.key.startswith("gallery:"))).all()
    return {**config(db),"photos":[record(p) for p in photos],"sectionGalleries":{row.key[8:]:row.value["photos"] for row in sections}}

@app.get("/api/availability")
def availability(photographer:str,year:int,month:int,db:Session=Depends(get_db)):
    if not 2020<=year<=2100 or not 1<=month<=12: raise HTTPException(422,"INVALID_MONTH")
    if photographer not in [p["id"] for p in config(db)["photographers"]]: raise HTTPException(422,"INVALID_PHOTOGRAPHER")
    rules=config(db,"rules")
    result={}
    for i in range(1,calendar.monthrange(year,month)[1]+1):
        day=date(year,month,i); state="unavailable"
        if eligible(day,rules):
            rows=db.scalars(select(Booking).where(Booking.photographer==photographer,Booking.date==day,Booking.slot.is_not(None))).all()
            if len(rows)<rules["capacity"]: state="available"
            else: state="booked" if all(b.status=="approved" for b in rows) else "pending"
        result[day.isoformat()]=state
    return {"dates":result}

def create_booking(data, db, status="pending"):
    lock_calendar(db)
    check_submission(data,db)
    if not data.date: raise HTTPException(422,"DATE_REQUIRED")
    slot=find_slot(db,data.photographer,data.date,config(db,"rules"))
    booking=Booking(**data.model_dump(exclude={"consent","website"}),slot=slot,status=status)
    db.add(booking)
    try: db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409,"DATE_UNAVAILABLE")
    return booking

@app.post("/api/bookings",status_code=201)
def book(data:EnquiryInput,request:Request,bg:BackgroundTasks,db:Session=Depends(get_db)):
    limit(request,"booking",6)
    b=create_booking(data,db)
    bg.add_task(notify,"New photography booking request",f"Booking #{b.id} from {b.name} ({b.email}) for {b.date}. View admin dashboard.")
    return {"id":b.id,"status":"pending"}

@app.post("/api/enquiries",status_code=201)
def enquiry(data:EnquiryInput,request:Request,bg:BackgroundTasks,db:Session=Depends(get_db)):
    limit(request,"enquiry",6); check_submission(data,db)
    row=Enquiry(**data.model_dump(exclude={"consent","website"}))
    db.add(row);db.commit()
    bg.add_task(notify,"New photography enquiry",f"Enquiry #{row.id} from {row.name} ({row.email}). View admin dashboard.")
    return {"id":row.id}

@app.get("/api/reviews")
def reviews(db:Session=Depends(get_db)):
    return [record(r,("email","status")) for r in db.scalars(select(Review).where(Review.status=="approved").order_by(Review.created.desc())).all()]

@app.post("/api/reviews",status_code=201)
def review(data:ReviewInput,request:Request,db:Session=Depends(get_db)):
    limit(request,"review",5)
    if not data.consent or data.website: raise HTTPException(400,"INVALID_CONSENT_OR_SPAM")
    db.add(Review(**data.model_dump(exclude={"consent","website"}))); db.commit()
    return {"status":"pending"}

@app.post("/api/admin/login")
def login(data:Login,request:Request,response:Response,db:Session=Depends(get_db)):
    limit(request,"login",8,900)
    admin=db.scalar(select(Admin).where(Admin.email==data.email.lower()))
    if not admin or not verify_password(data.password,admin.password_hash): raise HTTPException(401,"INVALID_LOGIN")
    token=secrets.token_urlsafe(48)
    db.add(AuthSession(token_hash=session_hash(token),admin_id=admin.id,expires=datetime.now(timezone.utc)+timedelta(hours=12)));db.commit()
    response.set_cookie(COOKIE,token,max_age=43200,httponly=True,secure=SECURE_COOKIE,samesite="strict",path="/")
    return {"email":admin.email,"role":admin.role}

@app.post("/api/admin/logout")
def logout(request:Request,response:Response,db:Session=Depends(get_db)):
    token=request.cookies.get(COOKIE)
    row=db.get(AuthSession,session_hash(token)) if token else None
    if row: db.delete(row);db.commit()
    response.delete_cookie(COOKIE,path="/",secure=SECURE_COOKIE,samesite="strict")
    return {"ok":True}

@app.get("/api/admin/data")
def dashboard(_=Depends(admin_only),db:Session=Depends(get_db)):
    return {"content":config(db),"rules":config(db,"rules"),"photos":[record(p) for p in db.scalars(select(Photo).order_by(Photo.category,Photo.position)).all()],"bookings":[record(b) for b in db.scalars(select(Booking).order_by(Booking.date.desc())).all()],"reviews":[record(r) for r in db.scalars(select(Review).order_by(Review.created.desc())).all()],"enquiries":[record(e) for e in db.scalars(select(Enquiry).order_by(Enquiry.created.desc())).all()]}

@app.get("/api/admin/session")
def admin_session(_=Depends(admin_only)):
    return {"authenticated":True}

def safe_media(url):
    return isinstance(url,str) and (url=="" or bool(re.fullmatch(r"/(?:photos|uploads)/[a-zA-Z0-9_.-]+\.(?:webp|png|jpg|jpeg|ico)",url)))

class SectionPicture(BaseModel):
    url:str=Field(min_length=1,max_length=500)
    alt_de:str=Field(default="",max_length=250)
    alt_en:str=Field(default="",max_length=250)
    placeholder:bool=False

class SectionGalleryInput(BaseModel):
    photos:list[SectionPicture]=Field(max_length=40)

@app.put("/api/admin/section-galleries/{section_id}")
def save_section_gallery(section_id:str,data:SectionGalleryInput,_=Depends(admin_only),db:Session=Depends(get_db)):
    categories={c["slug"] for c in config(db)["categories"]}
    themes={"hero","portfolio","about","about-approach","about-services","team","cta","gallery","booking","contact","reviews","impressum","privacy"}
    valid=themes|{"intro-"+x for x in themes|categories|{"services"}}|{"category-"+x for x in categories}
    if section_id not in valid:
        raise HTTPException(404,"UNKNOWN_SECTION")
    for item in data.photos:
        if not safe_media(item.url):
            raise HTTPException(422,"INVALID_PHOTO")
        if item.url.startswith("/uploads/") and not (UPLOADS/Path(item.url).name).is_file():
            raise HTTPException(422,"IMAGE_NOT_FOUND")
    if section_id.startswith("category-"):
        # Category edits use the existing photo table, so the admin gallery and public
        # category routes stay in sync. Removed images are hidden, not destroyed.
        category=section_id[9:]
        existing=db.scalars(select(Photo).where(Photo.category==category)).all()
        remaining=list(existing)
        for i,item in enumerate(data.photos,1):
            match=next((p for p in remaining if p.url==item.url),None)
            if match is None:
                match=Photo(category=category,url=item.url)
                db.add(match)
            else:
                remaining.remove(match)
            match.alt_de=item.alt_de;match.alt_en=item.alt_en
            match.position=i;match.featured=i<=4;match.visible=True
            match.placeholder=item.placeholder
        for p in remaining:
            p.visible=False
    else:
        key="gallery:"+section_id
        value={"photos":[p.model_dump() for p in data.photos]}
        row=db.get(Setting,key)
        if row:row.value=value
        else:db.add(Setting(key=key,value=value))
    db.commit()
    return {"ok":True}

def validate_content(data, existing=None):
    if not isinstance(data,dict) or not isinstance(data.get("brand"),str) or not data["brand"].strip(): raise ValueError()
    for k in ("headline","intro","about","seoTitle","seoDescription","legal","privacy"):
        if not all(isinstance(data[k][lang],str) and len(data[k][lang])<=15000 for lang in ("de","en")): raise ValueError()
    for k in ("logo","favicon","hero"):
        if not safe_media(data[k]): raise ValueError()
    if [p["id"] for p in data["photographers"]]!=[p["id"] for p in SEED["photographers"]]: raise ValueError()
    cats=data["categories"]
    if not isinstance(cats,list) or not 1<=len(cats)<=60: raise ValueError()
    slugs=[cat["slug"] for cat in cats]
    reserved={"home","about","services","gallery","booking","contact","reviews","impressum","privacy","admin","api","photos","uploads","hero","portfolio","team","cta","about-approach","about-services"}
    if len(set(slugs))!=len(slugs) or any(not isinstance(x,str) or not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*",x) or len(x)>45 or x in reserved for x in slugs): raise ValueError()
    if existing and not {cat["slug"] for cat in existing["categories"]}.issubset(slugs): raise ValueError()
    for p in data["photographers"]:
        if not p["name"].strip() or not safe_media(p["image"]): raise ValueError()
        if p["email"] and not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+",p["email"]): raise ValueError()
        if p.get("phone") and not re.fullmatch(r"\+?[0-9 ()-]{7,25}",p["phone"]): raise ValueError()
        if p["whatsapp"] and not re.fullmatch(r"\+?\d{7,15}",p["whatsapp"]): raise ValueError()
        if p["instagram"] and not re.fullmatch(r"https://(?:www\.)?instagram\.com/[a-zA-Z0-9_.]+/?",p["instagram"]): raise ValueError()
        if not all(isinstance(p["description"][x],str) for x in ("de","en")): raise ValueError()
    for cat in data["categories"]:
        if not safe_media(cat["background"]) or not all(isinstance(cat[k][x],str) and len(cat[k][x])<=3000 for k in ("title","description") for x in ("de","en")) or not all(cat["title"][lang].strip() for lang in ("de","en")): raise ValueError()
    if data.get("siteUrl") and not re.fullmatch(r"https?://[a-zA-Z0-9.-]+(?::\d+)?/?",data["siteUrl"]): raise ValueError()

@app.put("/api/admin/content")
def save_content(data:dict,_=Depends(admin_only),db:Session=Depends(get_db)):
    try: validate_content(data,config(db))
    except (KeyError,TypeError,ValueError,AttributeError): raise HTTPException(422,"INVALID_CONTENT")
    row=db.get(Setting,"content");row.value=data;db.commit();return {"ok":True}

@app.put("/api/admin/rules")
def save_rules(data:Rules,_=Depends(admin_only),db:Session=Depends(get_db)):
    # Auth has its own dependency session; rollback read transaction before SQLite writer lock.
    db.rollback();lock_calendar(db)
    if not data.working_days or any(d<0 or d>6 for d in data.working_days): raise HTTPException(422,"INVALID_WORKING_DAYS")
    row=db.get(Setting,"rules");row.value=data.model_dump(mode="json");db.commit();return {"ok":True}

@app.post("/api/admin/upload")
def upload(files:list[UploadFile]=File(...),_=Depends(admin_only)):
    if not 1<=len(files)<=20: raise HTTPException(422,"INVALID_FILE_COUNT")
    result=[]
    for f in files:
        raw=f.file.read(12*1024*1024+1)
        if len(raw)>12*1024*1024: raise HTTPException(413,"FILE_TOO_LARGE")
        try:
            with Image.open(io.BytesIO(raw)) as im:
                if im.format not in ("JPEG","PNG","WEBP","AVIF"): raise ValueError()
                im=ImageOps.exif_transpose(im).convert("RGB");im.thumbnail((2200,2200))
                name=secrets.token_hex(16)+".webp";im.save(UPLOADS/name,"WEBP",quality=88)
        except (ValueError,UnidentifiedImageError,OSError,Image.DecompressionBombError):
            raise HTTPException(422,"INVALID_IMAGE")
        result.append("/uploads/"+name)
    return {"urls":result}

@app.post("/api/admin/photos")
def add_photo(data:dict,_=Depends(admin_only),db:Session=Depends(get_db)):
    if data.get("category") not in [c["slug"] for c in config(db)["categories"]] or not safe_media(data.get("url")): raise HTTPException(422,"INVALID_PHOTO")
    p=Photo(category=data["category"],url=data["url"],alt_de=str(data.get("alt_de",""))[:250],alt_en=str(data.get("alt_en",""))[:250],position=int(data.get("position",999)),featured=bool(data.get("featured",False)),placeholder=False)
    db.add(p);db.commit();return record(p)

@app.put("/api/admin/photos/{photo_id}")
def update_photo(photo_id:int,data:dict,_=Depends(admin_only),db:Session=Depends(get_db)):
    p=db.get(Photo,photo_id)
    if not p: raise HTTPException(404,"NOT_FOUND")
    if "url" in data:
        if not safe_media(data["url"]): raise HTTPException(422,"INVALID_PHOTO")
        p.url=data["url"];p.placeholder=False
    for k in ("alt_de","alt_en"):
        if k in data:setattr(p,k,str(data[k])[:250])
    for k in ("featured","visible"):
        if k in data:setattr(p,k,bool(data[k]))
    if "position" in data:p.position=int(data["position"])
    db.commit();return record(p)

@app.delete("/api/admin/photos/{photo_id}")
def delete_photo(photo_id:int,_=Depends(admin_only),db:Session=Depends(get_db)):
    p=db.get(Photo,photo_id)
    if not p: raise HTTPException(404,"NOT_FOUND")
    db.delete(p);db.commit();return {"ok":True}

@app.post("/api/admin/bookings")
def manual_booking(data:EnquiryInput,_=Depends(admin_only),db:Session=Depends(get_db)):
    db.rollback();return record(create_booking(data,db,"approved"))

@app.put("/api/admin/bookings/{booking_id}")
def update_booking(booking_id:int,data:dict,_=Depends(admin_only),db:Session=Depends(get_db)):
    db.rollback();lock_calendar(db)
    b=db.get(Booking,booking_id)
    if not b: raise HTTPException(404,"NOT_FOUND")
    status=data.get("status")
    if status not in ("approved","pending","rejected","cancelled"): raise HTTPException(422,"INVALID_STATUS")
    if status in ("approved","pending") and b.slot is None:
        b.slot=find_slot(db,b.photographer,b.date,config(db,"rules"))
    elif status in ("rejected","cancelled"): b.slot=None
    b.status=status;db.commit();return record(b)

@app.put("/api/admin/reviews/{review_id}")
def update_review(review_id:int,data:dict,_=Depends(admin_only),db:Session=Depends(get_db)):
    r=db.get(Review,review_id)
    if not r: raise HTTPException(404,"NOT_FOUND")
    if "status" in data:
        if data["status"] not in ("approved","rejected","pending"): raise HTTPException(422,"INVALID_STATUS")
        r.status=data["status"]
    if "text" in data:r.text=str(data["text"])[:2000]
    if "name" in data:r.name=str(data["name"])[:120]
    db.commit();return record(r)

@app.delete("/api/admin/reviews/{review_id}")
def delete_review(review_id:int,_=Depends(admin_only),db:Session=Depends(get_db)):
    r=db.get(Review,review_id)
    if not r: raise HTTPException(404,"NOT_FOUND")
    db.delete(r);db.commit();return {"ok":True}
