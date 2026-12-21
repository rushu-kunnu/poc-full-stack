#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

FRONTEND_DIR="$REPO_ROOT/frontend"
SERVICES_DIR="$REPO_ROOT/services"
LOGS_DIR="$REPO_ROOT/devenv/logs"

PRODUCT_PORT="${PRODUCT_PORT:-5001}"
CUSTOMER_PORT="${CUSTOMER_PORT:-5002}"
CLIENT_PORT="${CLIENT_PORT:-8080}"

DB_PACKAGES=(
  flask
  flask-sqlalchemy
  flask-migrate
  pymysql
  python-dotenv
)

resolve_host_python() {
  local candidate
  for candidate in python3 python; do
    if command -v "$candidate" >/dev/null 2>&1; then
      local found_path
      found_path="$(command -v "$candidate")"
      # Skip Microsoft Store execution aliases on Windows
      case "$found_path" in
        *WindowsApps/python*|*WindowsApps\\python*)
          continue
          ;;
      esac
      echo "$found_path"
      return 0
    fi
  done

  if command -v py >/dev/null 2>&1; then
    echo "py -3"
    return 0
  fi

  echo "Error: No working Python interpreter found. Install Python or disable the Windows Store Python alias." >&2
  return 1
}

run_host_python() {
  local host_py="$1"
  shift
  if [ "$host_py" = "py -3" ]; then
    py -3 "$@"
  else
    "$host_py" "$@"
  fi
}

resolve_venv_python() {
  local venv_dir="$1"
  if [ -x "$venv_dir/bin/python" ]; then
    echo "$venv_dir/bin/python"
    return 0
  elif [ -x "$venv_dir/Scripts/python.exe" ]; then
    echo "$venv_dir/Scripts/python.exe"
    return 0
  fi
  return 1
}

ensure_venv() {
  local svc_dir="$1"
  local venv_dir="$svc_dir/.venv"
  local host_py
  host_py="$(resolve_host_python)"

  if [ ! -d "$venv_dir" ] || { [ ! -f "$venv_dir/bin/python" ] && [ ! -f "$venv_dir/Scripts/python.exe" ]; }; then
    rm -rf "$venv_dir"
    echo "Creating virtual environment at $venv_dir" >&2
    if [ "$host_py" = "py -3" ]; then
      py -3 -m venv "$venv_dir"
    else
      "$host_py" -m venv "$venv_dir"
    fi
  else
    echo "Virtual environment already exists at $venv_dir" >&2
  fi

  local venv_py
  venv_py="$(resolve_venv_python "$venv_dir")" || {
    echo "Error: Virtual environment creation failed at $venv_dir (python executable missing)." >&2
    return 1
  }
  echo "$venv_py"
}

write_starter_api_app() {
  local svc_name="$1"
  local app_file="$2"
  local default_port="$3"

  if [ -f "$app_file" ]; then
    return 0
  fi

  cat >"$app_file" <<EOF
import os
from flask import Flask, jsonify

app = Flask(__name__)
SERVICE_NAME = os.getenv("SERVICE_NAME", "$svc_name")


@app.get("/health")
def health():
    return jsonify({"service": SERVICE_NAME, "status": "ok"})


if __name__ == "__main__":
    port = int(os.getenv("PORT", "$default_port"))
    app.run(host="0.0.0.0", port=port, debug=False)
EOF
}

write_starter_client_app() {
  local app_file="$1"
  local default_port="$2"

  cat >"$app_file" <<EOF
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

PRODUCT_URL = os.getenv("PRODUCT_SERVICE_URL", "http://127.0.0.1:${PRODUCT_PORT}")
CUSTOMER_URL = os.getenv("CUSTOMER_SERVICE_URL", "http://127.0.0.1:${CUSTOMER_PORT}")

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
    port = int(os.getenv("PORT", "$default_port"))
    app.run(host="0.0.0.0", port=port, debug=False)
EOF
}

build_client() {
  local client_dir="$SERVICES_DIR/client"
  mkdir -p "$client_dir"

  echo "=========================================="
  echo "Building client (Angular -> services/client)"
  echo "=========================================="

  if [ ! -d "$FRONTEND_DIR" ]; then
    echo "Error: Frontend directory not found at $FRONTEND_DIR" >&2
    exit 1
  fi

  (
    cd "$FRONTEND_DIR"
    if command -v ng >/dev/null 2>&1; then
      ng build
    elif command -v npm >/dev/null 2>&1; then
      npm run build
    else
      echo "Error: Neither ng nor npm found in PATH." >&2
      exit 1
    fi
  )

  if [ ! -f "$client_dir/index.html" ]; then
    echo "Error: Build finished, but $client_dir/index.html was not found." >&2
    exit 1
  fi

  local venv_py
  venv_py="$(ensure_venv "$client_dir")"
  "$venv_py" -m pip install --upgrade pip --quiet
  if [ -f "$client_dir/requirements.txt" ]; then
    "$venv_py" -m pip install -r "$client_dir/requirements.txt"
  else
    "$venv_py" -m pip install flask
  fi

  write_starter_client_app "$client_dir/app.py" "$CLIENT_PORT"
  echo "client -> Flask SPA server ready on port $CLIENT_PORT"
}

build_service() {
  local svc_name="$1"
  local default_port="$2"
  local svc_dir="$SERVICES_DIR/$svc_name"

  mkdir -p "$svc_dir"
  echo "=========================================="
  echo "Building service: $svc_name"
  echo "Directory: $svc_dir"
  echo "=========================================="

  local venv_py
  venv_py="$(ensure_venv "$svc_dir")"
  "$venv_py" -m pip install --upgrade pip --quiet

  "$venv_py" -m pip install "${DB_PACKAGES[@]}"
  if [ -f "$svc_dir/requirements.txt" ]; then
    "$venv_py" -m pip install -r "$svc_dir/requirements.txt"
  elif [ -f "$svc_dir/requirement.txt" ]; then
    "$venv_py" -m pip install -r "$svc_dir/requirement.txt"
  fi

  write_starter_api_app "$svc_name" "$svc_dir/app.py" "$default_port"
  echo "$svc_name -> Flask + SQLAlchemy + Migrate + PyMySQL ready"
}

build_all() {
  build_client
  build_service "product" "$PRODUCT_PORT"
  build_service "customer" "$CUSTOMER_PORT"
}

ensure_logs_dir() {
  mkdir -p "$LOGS_DIR"
}

stop_pid() {
  local pid="$1"
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
}

run_one() {
  local target="$1"
  local venv_py log_file
  ensure_logs_dir

  case "$target" in
    client)
      venv_py="$(resolve_venv_python "$SERVICES_DIR/client/.venv")"
      log_file="$LOGS_DIR/client.log"
      echo "Logging client to $log_file"
      SERVICE_NAME="client" PORT="$CLIENT_PORT" PYTHONUNBUFFERED=1 exec "$venv_py" "$SERVICES_DIR/client/app.py" >>"$log_file" 2>&1
      ;;
    product)
      venv_py="$(resolve_venv_python "$SERVICES_DIR/product/.venv")"
      log_file="$LOGS_DIR/product.log"
      echo "Logging product to $log_file"
      cd "$SERVICES_DIR/product"
      SERVICE_NAME="product" PORT="$PRODUCT_PORT" FLASK_APP="app:app" PYTHONUNBUFFERED=1 exec "$venv_py" "$SERVICES_DIR/product/app.py" >>"$log_file" 2>&1
      ;;
    customer)
      venv_py="$(resolve_venv_python "$SERVICES_DIR/customer/.venv")"
      log_file="$LOGS_DIR/customer.log"
      echo "Logging customer to $log_file"
      cd "$SERVICES_DIR/customer"
      SERVICE_NAME="customer" PORT="$CUSTOMER_PORT" FLASK_APP="app:app" PYTHONUNBUFFERED=1 exec "$venv_py" "$SERVICES_DIR/customer/app.py" >>"$log_file" 2>&1
      ;;
    *)
      echo "Unknown target: $target (use client | product | customer)" >&2
      exit 1
      ;;
  esac
}

run_all() {
  local pids=()
  ensure_logs_dir

  cleanup() {
    echo ""
    echo "Stopping running services..."
    for pid in "${pids[@]:-}"; do
      stop_pid "$pid"
    done
    wait 2>/dev/null || true
  }
  trap cleanup INT TERM EXIT

  local client_py product_py customer_py
  client_py="$(resolve_venv_python "$SERVICES_DIR/client/.venv")"
  product_py="$(resolve_venv_python "$SERVICES_DIR/product/.venv")"
  customer_py="$(resolve_venv_python "$SERVICES_DIR/customer/.venv")"

  (
    cd "$SERVICES_DIR/product"
    SERVICE_NAME="product" PORT="$PRODUCT_PORT" FLASK_APP="app:app" PYTHONUNBUFFERED=1 "$product_py" "$SERVICES_DIR/product/app.py" >>"$LOGS_DIR/product.log" 2>&1
  ) &
  pids+=("$!")

  (
    cd "$SERVICES_DIR/customer"
    SERVICE_NAME="customer" PORT="$CUSTOMER_PORT" FLASK_APP="app:app" PYTHONUNBUFFERED=1 "$customer_py" "$SERVICES_DIR/customer/app.py" >>"$LOGS_DIR/customer.log" 2>&1
  ) &
  pids+=("$!")

  (
    cd "$SERVICES_DIR/client"
    SERVICE_NAME="client" PORT="$CLIENT_PORT" PYTHONUNBUFFERED=1 "$client_py" "$SERVICES_DIR/client/app.py" >>"$LOGS_DIR/client.log" 2>&1
  ) &
  pids+=("$!")

  echo "Running client (:$CLIENT_PORT), product (:$PRODUCT_PORT), and customer (:$CUSTOMER_PORT)."
  echo "Logs: $LOGS_DIR/client.log, $LOGS_DIR/product.log, $LOGS_DIR/customer.log"
  echo "Press Ctrl+C to stop."
  wait
}

ACTION="${1:-build-and-run}"
TARGET="${2:-all}"

case "$ACTION" in
  build)
    case "$TARGET" in
      all) build_all ;;
      client) build_client ;;
      product) build_service "product" "$PRODUCT_PORT" ;;
      customer) build_service "customer" "$CUSTOMER_PORT" ;;
      *)
        echo "Usage: $0 build [all|client|product|customer]" >&2
        exit 1
        ;;
    esac
    ;;
  run)
    if [ "$TARGET" = "all" ]; then
      run_all
    else
      run_one "$TARGET"
    fi
    ;;
  build-and-run)
    case "$TARGET" in
      all)
        build_all
        run_all
        ;;
      client)
        build_client
        run_one "client"
        ;;
      product)
        build_service "product" "$PRODUCT_PORT"
        run_one "product"
        ;;
      customer)
        build_service "customer" "$CUSTOMER_PORT"
        run_one "customer"
        ;;
      *)
        echo "Usage: $0 build-and-run [all|client|product|customer]" >&2
        exit 1
        ;;
    esac
    ;;
  *)
    echo "Usage: $0 {build|run|build-and-run} [all|client|product|customer]" >&2
    exit 1
    ;;
esac