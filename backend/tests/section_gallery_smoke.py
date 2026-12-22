"""Non-destructive smoke tests against an isolated SQLite DB."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from fastapi import HTTPException

with TemporaryDirectory(prefix="wv-gallery-test-") as tmp:
    os.environ["DATABASE_URL"]="sqlite:///"+str(Path(tmp)/"gallery.db")
    os.environ["UPLOAD_DIRECTORY"]=str(Path(tmp)/"uploads")
    os.environ["ADMIN_EMAIL"]="test@example.com"
    os.environ["ADMIN_PASSWORD"]="long-test-password"
    from app.main import (init_database,content,save_section_gallery,SectionGalleryInput,SectionPicture,SessionLocal,Photo,Setting,select,app)
    init_database()
    db=SessionLocal()
    original=content(db)
    assert len(original["photos"])==21 and original["sectionGalleries"]=={}
    all_sections={"hero","portfolio","about","about-approach","about-services","team","cta","gallery","booking","contact","reviews","impressum","privacy"}
    categories={c["slug"] for c in original["categories"]}
    all_sections|={"intro-"+x for x in all_sections|categories|{"services"}}
    initial=[SectionPicture(url=x["url"],alt_en=x["alt_en"],alt_de=x["alt_de"],placeholder=x["placeholder"]) for x in original["photos"][:3]]
    for section in all_sections:
        assert save_section_gallery(section,SectionGalleryInput(photos=initial),None,db)["ok"]
        assert len(content(db)["sectionGalleries"][section])==3
    print("PASS: all "+str(len(all_sections))+" standalone section/intro galleries persist through the content API")
    for category in categories:
        original_photos=[x for x in original["photos"] if x["category"]==category]
        entries=[SectionPicture(url=x["url"],alt_en=x["alt_en"],alt_de=x["alt_de"],placeholder=x["placeholder"]) for x in original_photos]
        target="category-"+category
        save_section_gallery(target,SectionGalleryInput(photos=entries[1:]),None,db)
        current=[x for x in content(db)["photos"] if x["category"]==category]
        assert len(current)==2 and current[0]["url"]==entries[1].url
        hidden=db.scalars(select(Photo).where(Photo.category==category,Photo.visible==False)).all()
        assert len(hidden)==1
        save_section_gallery(target,SectionGalleryInput(photos=entries),None,db)
        assert len([x for x in content(db)["photos"] if x["category"]==category])==3
    print("PASS: every photography category supports non-destructive remove, reorder and restoration; public/admin media stays synchronized")
    for invalid_id,entry in [("bogus",initial[0]),("hero",SectionPicture(url="https://untrusted.example/face.jpg")),("hero",SectionPicture(url="/uploads/missing.webp"))]:
        try:
            save_section_gallery(invalid_id,SectionGalleryInput(photos=[entry]),None,db)
            raise AssertionError("Expected validation error")
        except HTTPException as exc:
            assert exc.status_code in (404,422)
    print("PASS: invalid gallery identifiers, external URLs and missing local uploads rejected")
    route=next(r for r in app.routes if getattr(r,"path","")=="/api/admin/section-galleries/{section_id}")
    assert any(dep.call.__name__=="admin_only" for dep in route.dependant.dependencies)
    print("PASS: gallery publication requires administrator session")
    db.close()
    from app.db import engine
    engine.dispose()
print("SECTION GALLERY SMOKE CHECKS PASSED")
