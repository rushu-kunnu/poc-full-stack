import mimetypes
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from flask import Flask, Response, jsonify, request, send_from_directory

mimetypes.add_type("application/javascript", ".js", strict=False)
mimetypes.add_type("application/javascript", ".mjs", strict=False)
mimetypes.add_type("text/css", ".css", strict=False)
mimetypes.add_type("application/json", ".json", strict=False)
mimetypes.add_type("image/svg+xml", ".svg", strict=False)

CLIENT_DIR = Path(__file__).resolve().parent
app = Flask(__name__, static_folder=str(CLIENT_DIR), static_url_path="")

PRODUCT_URL = os.getenv("PRODUCT_SERVICE_URL", "http://127.0.0.1:5001")
CUSTOMER_URL = os.getenv("CUSTOMER_SERVICE_URL", "http://127.0.0.1:5002")

MIME_MAP = {
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".html": "text/html",
    ".wasm": "application/wasm",
}


def forward_to(base_url: str, subpath: str):
    clean_path = subpath.lstrip("/")
    url = f"{base_url.rstrip('/')}/{clean_path}" if clean_path else base_url.rstrip("/")
    if request.query_string:
        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}{request.query_string.decode('utf-8', errors='replace')}"

    fwd_headers = {}
    for key in ("Content-Type", "Accept", "Authorization"):
        val = request.headers.get(key)
        if val:
            fwd_headers[key] = val

    body = request.get_data() if request.method in ("POST", "PUT", "PATCH", "DELETE") else None
    req = Request(url=url, data=body, headers=fwd_headers, method=request.method)

    try:
        with urlopen(req, timeout=10) as resp:
            resp_headers = []
            ct = resp.headers.get("Content-Type")
            if ct:
                resp_headers.append(("Content-Type", ct))
            return Response(resp.read(), status=resp.status, headers=resp_headers)
    except HTTPError as err:
        return Response(err.read(), status=err.code, content_type=err.headers.get("Content-Type", "application/json"))
    except URLError as err:
        return jsonify({"error": "Upstream unreachable", "target": url, "reason": str(err.reason)}), 502


@app.after_request
def fix_static_mime_types(response):
    req_path = request.path.lower()
    if req_path.endswith(".js") or req_path.endswith(".mjs"):
        response.headers["Content-Type"] = "application/javascript; charset=utf-8"
    elif req_path.endswith(".css"):
        response.headers["Content-Type"] = "text/css; charset=utf-8"
    return response


@app.route("/api/products", defaults={"subpath": ""}, methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
@app.route("/api/products/<path:subpath>", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
def api_products(subpath: str):
    return forward_to(PRODUCT_URL, subpath)


@app.route("/api/customers", defaults={"subpath": ""}, methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
@app.route("/api/customers/<path:subpath>", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
def api_customers(subpath: str):
    return forward_to(CUSTOMER_URL, subpath)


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

    return jsonify({"error": "Angular build not found","expected": str(index_file)}), 404


if __name__ == "__main__":
    port = int(os.getenv("PORT", "8080"))
    app.run(host="0.0.0.0", port=port, debug=False)
