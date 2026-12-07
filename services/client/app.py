import mimetypes
import os
from pathlib import Path
from flask import Flask, jsonify, request, send_from_directory

mimetypes.add_type("application/javascript", ".js", strict=False)
mimetypes.add_type("application/javascript", ".mjs", strict=False)
mimetypes.add_type("text/css", ".css", strict=False)
mimetypes.add_type("application/json", ".json", strict=False)
mimetypes.add_type("image/svg+xml", ".svg", strict=False)

CLIENT_DIR = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=str(CLIENT_DIR), static_url_path="")

MIME_MAP = {
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".html": "text/html",
    ".wasm": "application/wasm",
}

@app.after_request
def fix_static_mime_types(response):
    path = request.path.lower()
    if path.endswith(".js") or path.endswith(".mjs"):
        response.headers["Content-Type"] = "application/javascript; charset=utf-8"
    elif path.endswith(".css"):
        response.headers["Content-Type"] = "text/css; charset=utf-8"
    return response

@app.get("/health")
def health():
    return jsonify({
        "service": "client",
        "status": "ok",
        "build_exists": (CLIENT_DIR / "index.html").is_file(),
    })


@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path: str):
    root_resolved = CLIENT_DIR.resolve()
    candidate = (CLIENT_DIR / path).resolve()
    if path and root_resolved in candidate.parents and candidate.is_file():
        mime = MIME_MAP.get(candidate.suffix.lower())
        return send_from_directory(str(CLIENT_DIR), path, mimetype=mime)

    index_file = CLIENT_DIR / "index.html"
    if index_file.is_file():
        return send_from_directory(str(CLIENT_DIR), "index.html", mimetype="text/html")

    return jsonify({"error": "Angular build not found", "expected": str(index_file)}), 404


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8080"))
    app.run(host="0.0.0.0", port=port, debug=False)
