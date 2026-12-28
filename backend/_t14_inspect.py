from sqlalchemy import create_engine, text

from app.db.base import Base
import app.db.models  # noqa: F401  register tables

e = create_engine("sqlite://")
Base.metadata.create_all(e)
with e.connect() as c:
    row = c.execute(text("select sql from sqlite_master where name='quotations'")).fetchone()
    print(row[0])
    print("--- indexes ---")
    for r in c.execute(
        text("select name, sql from sqlite_master where type='index' and tbl_name='quotations'")
    ).fetchall():
        print(r)
