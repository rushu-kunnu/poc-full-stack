import os
from flask import Flask, jsonify
from flask_migrate import Migrate

import models
from models.resources import db
from settings import Config

app = Flask(__name__)
app.config.from_object(Config)

db.init_app(app)
migrate = Migrate(app, db)

SERVICE_NAME = os.getenv("SERVICE_NAME", "customer")



@app.get("/health")
def health():
    return jsonify({"service": SERVICE_NAME, "status": "ok"})


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5002"))
    app.run(host="0.0.0.0", port=port, debug=False)
