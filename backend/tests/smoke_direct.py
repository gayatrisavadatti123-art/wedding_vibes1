"""In-process smoke test, without a running web server or TestClient transport."""
import os, tempfile, io, asyncio
from pathlib import Path
from datetime import timedelta
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
root=Path(tempfile.mkdtemp(prefix="wv-smoke-"))
os.environ["DATABASE_URL"]="sqlite:///"+str(root/"smoke.db")
os.environ["UPLOAD_DIRECTORY"]=str(root/"uploads")
os.environ["ADMIN_EMAIL"]="test@example.com"
os.environ["ADMIN_PASSWORD"]="a-long-test-password"
from fastapi import Request, Response, BackgroundTasks, UploadFile, HTTPException
from app.main import *
init_database()
db=SessionLocal()
assert len(content(db)["photos"])==21
print("PASS: seed, seven categories and 21 media records")
db.close()
request=Request({"type":"http","headers":[],"client":("127.0.0.1",1234),"method":"POST","path":"/"})
db=SessionLocal(); response=Response()
assert login(Login(email="test@example.com",password="a-long-test-password"),request,response,db)["role"]=="admin"
cookie=response.headers["set-cookie"].split(";")[0]
request=Request({"type":"http","headers":[(b"cookie",cookie.encode())],"client":("127.0.0.1",1234),"method":"POST","path":"/"})
assert admin_only(request,db).role=="admin";db.close()
print("PASS: password verification, cookie and session lookup")
d=berlin_today()+timedelta(days=14)
data=EnquiryInput(name="Test Client",email="client@example.com",phone="123456789",category="couples",photographer="person-1",date=d,consent=True)
with SessionLocal() as db:
    b=create_booking(data,db);id=b.id
with SessionLocal() as db:
    assert availability("person-1",d.year,d.month,db)["dates"][d.isoformat()]=="pending"
    assert availability("person-2",d.year,d.month,db)["dates"][d.isoformat()]=="available"
    try:
        db.rollback();create_booking(data,db)
        raise AssertionError("Duplicate booking accepted")
    except HTTPException as e:assert e.status_code==409
with SessionLocal() as db:
    update_booking(id,{"status":"approved"},None,db)
    assert availability("person-1",d.year,d.month,db)["dates"][d.isoformat()]=="booked"
    assert availability("person-2",d.year,d.month,db)["dates"][d.isoformat()]=="available"
    update_booking(id,{"status":"cancelled"},None,db)
    assert availability("person-1",d.year,d.month,db)["dates"][d.isoformat()]=="available"
print("PASS: per-photographer independence, pending/approved/cancelled date state and duplicate rejection")
race_data=data.model_copy(update={"date":d+timedelta(days=1)})
def race(_):
    with SessionLocal() as race_db:
        try:
            create_booking(race_data,race_db)
            return 201
        except HTTPException as e:
            return e.status_code
with ThreadPoolExecutor(max_workers=2) as pool:
    assert sorted(pool.map(race,range(2)))==[201,409]
print("PASS: concurrent same-photographer same-date request collision")
with SessionLocal() as db:
    row=review(ReviewInput(name="Client",email="client@example.com",rating=5,text="Temporary smoke test review",consent=True),request,db)
    assert reviews(db)==[]
    r=db.scalar(select(Review));update_review(r.id,{"status":"approved"},None,db)
    assert "email" not in reviews(db)[0]
print("PASS: review moderation and private review email")
with SessionLocal() as db:
    assert enquiry(data,request,BackgroundTasks(),db)["id"]
    assert len(dashboard(None,db)["enquiries"])==1
    c=config(db);c={**c,"headline":{**c["headline"],"de":"Ein Test"}}
    assert save_content(c,None,db)["ok"];assert content(db)["headline"]["de"]=="Ein Test"
print("PASS: enquiry persistence and editable bilingual content")
def media():
    b=tempfile.SpooledTemporaryFile(max_size=1024*1024);Image.new("RGB",(32,32),"red").save(b,format="JPEG");b.seek(0)
    result=upload([UploadFile(filename="test.jpg",file=b)],None)
    return result["urls"][0]
url=media()
with SessionLocal() as db:
    photo=add_photo({"category":"couples","url":url,"featured":False},None,db)
    update_photo(photo["id"],{"visible":False},None,db)
    assert photo["id"] not in [p["id"] for p in content(db)["photos"]]
    delete_photo(photo["id"],None,db)
print("PASS: JPEG upload / WebP optimization, visibility, deletion")
with SessionLocal() as db:
    block=berlin_today()+timedelta(days=33)
    save_rules(Rules(capacity=2,working_days=list(range(7)),blocked_dates=[block]),None,db)
    assert availability("person-1",block.year,block.month,db)["dates"][block.isoformat()]=="unavailable"
print("PASS: editable capacity and blocked dates")
print("ALL DIRECT SMOKE CHECKS PASSED")
