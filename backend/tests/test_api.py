import os
import tempfile
from pathlib import Path
from datetime import timedelta
from concurrent.futures import ThreadPoolExecutor
import io
import pytest
from PIL import Image

ROOT=Path(tempfile.mkdtemp(prefix="wv-test-"))
os.environ["DATABASE_URL"]="sqlite:///"+str(ROOT/"test.db")
os.environ["UPLOAD_DIRECTORY"]=str(ROOT/"uploads")
os.environ["ADMIN_EMAIL"]="test@example.com"
os.environ["ADMIN_PASSWORD"]="a-long-test-password"
from fastapi.testclient import TestClient
from app.main import app, berlin_today

@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c

def booking(day,person="person-1"):
    return {"name":"Test Client","email":"client@example.com","phone":"+49123456789","category":"couples","photographer":person,"date":day.isoformat(),"message":"Test","consent":True,"website":""}

def test_content(client):
    r=client.get("/api/content")
    assert r.status_code==200
    assert len(r.json()["photos"])==21
    assert len(r.json()["categories"])==6
    assert len(r.json()["photographers"])==2

def test_auth_and_origin(client):
    assert client.get("/api/admin/data").status_code==401
    assert client.post("/api/admin/login",json={"email":"test@example.com","password":"no"}).status_code==401
    assert client.post("/api/admin/login",json={"email":"test@example.com","password":"a-long-test-password"},headers={"Origin":"https://evil.example"}).status_code==403
    assert client.post("/api/admin/login",json={"email":"test@example.com","password":"a-long-test-password"}).status_code==200
    assert client.get("/api/admin/data").status_code==200

def test_booking_lifecycle(client):
    d=berlin_today()+timedelta(days=14)
    q=f"/api/availability?photographer=person-1&year={d.year}&month={d.month}"
    assert client.get(q).json()["dates"][d.isoformat()]=="available"
    r=client.post("/api/bookings",json=booking(d));assert r.status_code==201
    identifier=r.json()["id"]
    assert client.get(q).json()["dates"][d.isoformat()]=="pending"
    assert client.post("/api/bookings",json=booking(d)).status_code==409
    assert client.put(f"/api/admin/bookings/{identifier}",json={"status":"approved"}).status_code==200
    assert client.get(q).json()["dates"][d.isoformat()]=="booked"
    assert client.put(f"/api/admin/bookings/{identifier}",json={"status":"cancelled"}).status_code==200
    assert client.get(q).json()["dates"][d.isoformat()]=="available"
    assert client.post("/api/bookings",json=booking(d,"person-2")).status_code==201

def test_race(client):
    d=berlin_today()+timedelta(days=20)
    def submit(_):
        return client.post("/api/bookings",json=booking(d)).status_code
    with ThreadPoolExecutor(max_workers=2) as pool:
        results=list(pool.map(submit,range(2)))
    assert sorted(results)==[201,409]

def test_rules(client):
    d=berlin_today()+timedelta(days=30)
    assert client.put("/api/admin/rules",json={"capacity":2,"working_days":[0,1,2,3,4,5,6],"blocked_dates":[d.isoformat()]}).status_code==200
    q=f"/api/availability?photographer=person-1&year={d.year}&month={d.month}"
    assert client.get(q).json()["dates"][d.isoformat()]=="unavailable"

def test_review_moderation(client):
    r=client.post("/api/reviews",json={"name":"Client","email":"client@example.com","rating":5,"text":"This is an API test only.","consent":True,"website":""})
    assert r.status_code==201
    assert client.get("/api/reviews").json()==[]
    rev=client.get("/api/admin/data").json()["reviews"][0]
    assert client.put(f"/api/admin/reviews/{rev['id']}",json={"status":"approved"}).status_code==200
    assert "email" not in client.get("/api/reviews").json()[0]

def test_gallery_upload(client):
    b=io.BytesIO();Image.new("RGB",(32,32),"red").save(b,format="JPEG")
    r=client.post("/api/admin/upload",files=[("files",("example.jpg",b.getvalue(),"image/jpeg"))])
    assert r.status_code==200
    url=r.json()["urls"][0]
    assert client.get(url).status_code==200
    r=client.post("/api/admin/photos",json={"category":"couples","url":url,"featured":False})
    assert r.status_code==200
    pid=r.json()["id"]
    assert client.put(f"/api/admin/photos/{pid}",json={"visible":False}).status_code==200
    assert pid not in [p["id"] for p in client.get("/api/content").json()["photos"]]
    assert client.delete(f"/api/admin/photos/{pid}").status_code==200
    assert client.post("/api/admin/upload",files=[("files",("fake.jpg",b"bad data","image/jpeg"))]).status_code==422

def test_content_update_and_enquiries(client):
    d=client.get("/api/admin/data").json()
    c=d["content"];c["headline"]["en"]="Test headline"
    assert client.put("/api/admin/content",json=c).status_code==200
    assert client.get("/api/content").json()["headline"]["en"]=="Test headline"
    assert client.post("/api/enquiries",json=booking(berlin_today()+timedelta(days=35))).status_code==201
    assert len(client.get("/api/admin/data").json()["enquiries"])>0
    assert client.post("/api/admin/logout").status_code==200
    assert client.get("/api/admin/data").status_code==401
