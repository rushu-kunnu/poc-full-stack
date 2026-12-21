import os
from urllib.parse import quote_plus
from sqlalchemy.engine import URL


class Config:
    _db_url = os.getenv("DATABASE_URL")
    if _db_url:
        SQLALCHEMY_DATABASE_URI = _db_url
    else:
        SQLALCHEMY_DATABASE_URI = URL.create(
            drivername="mysql+pymysql",
            username=os.getenv("MYSQL_USER", "root"),
            password=os.getenv("MYSQL_PASSWORD", "kunal@123"),
            host=os.getenv("MYSQL_HOST", "127.0.0.1"),
            port=int(os.getenv("MYSQL_PORT", "3306")),
            database=os.getenv("MYSQL_DB", "ecommerce_customer"),
            query={"charset": "utf8mb4"},
        )
    SQLALCHEMY_TRACK_MODIFICATIONS = False

