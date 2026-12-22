"""V3 migration and dynamic-theme integration test on a throwaway database."""
import os, tempfile, copy, io
from pathlib import Path
from datetime import timedelta
from PIL import Image
with tempfile.TemporaryDirectory(prefix="wv-v3-") as folder:
    os.environ["DATABASE_URL"]="sqlite:///"+str(Path(folder)/"migration.db")
    os.environ["UPLOAD_DIRECTORY"]=str(Path(folder)/"uploads")
    os.environ["ADMIN_EMAIL"]="test@example.com"
    os.environ["ADMIN_PASSWORD"]="test-password-long"
    from app.main import *
    Base.metadata.create_all(engine)
    old=copy.deepcopy(SEED); old["categories"]=[c for c in old["categories"] if c["slug"]!="weddings"]
    old["intro"]={"de":"old","en":"old"};old["photographers"][0].update(name="Existing Photographer",email="existing@example.com",image="/photos/couples-1.jpg",whatsapp="+919876543210")
    for person in old["photographers"]:person.pop("phone",None)
    rules={"capacity":1,"working_days":[0,1,2,3,4,5,6],"blocked_dates":[]}
    with SessionLocal() as db:
        db.add_all([Setting(key="content",value=old),Setting(key="rules",value=rules)])
        db.add(Photo(category="couples",url="/photos/couples-1.jpg",position=1,placeholder=False))
        db.add(Setting(key="gallery:about",value={"photos":[{"url":"/photos/couples-1.jpg","alt_de":"","alt_en":"","placeholder":False}]}))
        db.add(Setting(key="gallery:gallery",value={"photos":[{"url":"/photos/corporate-2.jpg","alt_de":"legacy","alt_en":"legacy","placeholder":False}]}))
        db.commit()
        day=berlin_today()+timedelta(days=5)
        b=create_booking(EnquiryInput(name="Existing Client",email="existing@example.com",phone="1234567",photographer="person-1",category="couples",date=day,consent=True),db,"approved")
        bid=b.id
    init_database()
    with SessionLocal() as db:
        c=content(db)
        assert c["logo"]=="/photos/wedding-vibes-logo.png"
        assert c["photographers"][0]["name"]=="Allwin"
        assert c["photographers"][0]["email"]=="weddingvibes.kontakt@gmail.com"
        assert c["photographers"][0]["image"]=="/photos/couples-1.jpg"
        assert c["photographers"][0]["phone"]=="017656982785"
        assert c["photographers"][1]["name"]=="Marc" and c["photographers"][1]["phone"]=="015164101426"
        assert c["intro"]==SEED["intro"] and any(x["slug"]=="weddings" for x in c["categories"])
        assert len([x for x in c["photos"] if x["category"]=="weddings"])==3
        assert c["sectionGalleries"]["about"] and db.get(Booking,bid).status=="approved"
        assert any(p["category"]=="studio-collection" and p["url"]=="/photos/corporate-2.jpg" for p in c["photos"])
        assert availability("person-1",day.year,day.month,db)["dates"][day.isoformat()]=="booked"
        fresh=copy.deepcopy(config(db)); fresh["photographers"][0]["phone"]="+91 98765 43210"
        fresh["intro"]["en"]="Owner edited intro after migration"
        fresh["logo"]="/photos/hero.jpg"
        fresh["categories"].append({"slug":"birthday-events","title":{"de":"Geburtstag","en":"Birthday Events"},"description":{"de":"","en":"Birthday parties."},"background":""})
        save_content(fresh,None,db)
        b=io.BytesIO();Image.new("RGB",(20,20),"blue").save(b,"JPEG")
        url=upload([UploadFile(file=io.BytesIO(b.getvalue()),filename="test.jpg")],None)["urls"][0]
        photo=add_photo({"category":"birthday-events","url":url},None,db)
        assert photo["category"]=="birthday-events"
        save_section_gallery("category-birthday-events",SectionGalleryInput(photos=[SectionPicture(url=url)]),None,db)
        save_section_gallery("about-approach",SectionGalleryInput(photos=[SectionPicture(url=url)]),None,db)
        assert len([p for p in content(db)["photos"] if p["category"]=="birthday-events"])==1
        invalid=copy.deepcopy(fresh);invalid["categories"].append({"slug":"admin","title":{"de":"X","en":"X"},"description":{"de":"","en":""},"background":""})
        try: save_content(invalid,None,db); raise AssertionError("Reserved slug accepted")
        except HTTPException as e: assert e.status_code==422
        newdate=day+timedelta(days=1); newbooking=create_booking(EnquiryInput(name="New Client",email="new@example.com",phone="1234567",photographer="person-2",category="birthday-events",date=newdate,consent=True),db)
        assert newbooking.status=="pending"
    init_database()
    with SessionLocal() as db:
        assert config(db)["intro"]["en"]=="Owner edited intro after migration"
        assert config(db)["logo"]=="/photos/hero.jpg"
        assert config(db)["photographers"][0]["phone"]=="+91 98765 43210"
        assert len([x for x in content(db)["photos"] if x["category"]=="weddings"])==3
        assert db.get(Booking,bid).status=="approved"
        # Mimic an already upgraded V6 database with a stale logo setting.
        before=copy.deepcopy(config(db))
        before_photos=copy.deepcopy(content(db)["photos"])
        db.delete(db.get(Setting,"website-v7-logo"))
        db.commit()
    init_database()
    with SessionLocal() as db:
        restored=copy.deepcopy(config(db))
        assert restored["logo"]=="/photos/wedding-vibes-logo.png"
        before["logo"]=restored["logo"]
        assert restored==before,"The V7 update must change only the saved logo"
        assert content(db)["photos"]==before_photos
        assert db.get(Booking,bid).status=="approved"
        assert db.get(Setting,"website-v7-logo")
    engine.dispose()
print("PASS: profile portrait, gallery and booked date persist; V4 contact data set; one-time intro migration and weddings; custom theme, phone, upload, publish, booking and reserved slug validation; idempotent restart.")
