# Services Build & Run Guide (`services.sh`)

Builds and runs the full-stack POC across three isolated Python `.venv` services:
- **Client (`services/client`)**: Serves the compiled Angular SPA on port `8080` (`CLIENT_PORT`) with SPA fallback to `index.html` and explicit MIME headers (`application/javascript; charset=utf-8` for `.js`/`.mjs`, `text/css; charset=utf-8` for `.css`).
- **Product (`services/product`)**: Flask service on port `5001` (`PRODUCT_PORT`).
- **Customer (`services/customer`)**: Flask service on port `5002` (`CUSTOMER_PORT`).

## Prerequisites & Cross-Platform Support

- **Operating Systems**: Windows (Git Bash), macOS, and Linux.
- **Python**: Python 3 (`python3`, `python`, or `py` on Windows) with `venv` support.
- **Node / Angular**: Angular CLI (`ng`) or `npm run build` in `frontend/`.

## 1. Initial Setup (Run First)

```bash
cd /d/POC_full_Stack/poc-full-stack/devenv/common
sed -i 's/\r$//' services.sh
chmod +x services.sh

# Build Angular + set up all .venv environments + start client (8080), product (5001), customer (5002)
./services.sh build-and-run all

# Build and run only client (8080)
./services.sh build-and-run client

# Build and run only product (5001)
./services.sh build-and-run product

# Build and run only customer (5002)
./services.sh build-and-run customer

# Build client, product, and customer without starting servers
./services.sh build all

# Build only client (ng build + client .venv + app.py)
./services.sh build client

# Build only product .venv + app.py
./services.sh build product

# Build only customer .venv + app.py
./services.sh build customer

# Run all three services together using existing .venv and build artifacts
./services.sh run all

# Run only client on port 8080
./services.sh run client

# Run only product on port 5001
./services.sh run product

# Run only customer on port 5002
./services.sh run customer