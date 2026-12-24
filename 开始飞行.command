#!/bin/zsh
set -eu
cd "${0:A:h}"

# Rebuild stale source checkouts. A standalone dist/ still runs without npm.
needs_build() {
  [[ -f dist/index.html ]] || return 0
  [[ -d src && -f package.json ]] || return 1
  [[ -n "$(find src public index.html package*.json vite.config.js -newer dist/index.html -print)" ]]
}
if needs_build; then
  if [[ ! -x node_modules/.bin/vite || package-lock.json -nt node_modules/.package-lock.json ]]; then
    npm ci --no-audit --no-fund
  fi
  npm run build
fi

python3 - <<'PY'
import errno
from functools import partial
from http.client import HTTPConnection, HTTPException
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
import webbrowser

# Two checkouts can have identical HTML but different files under public/.
# The server serves dist relative to its working directory, even after a rebuild.
root = os.stat(".")
header = "X-Inxiamen-Directory"
directory_id = f"{root.st_dev}-{root.st_ino}"


class Handler(SimpleHTTPRequestHandler):
    # Keep the connection alive across successive terrain and mesh requests.
    protocol_version = "HTTP/1.1"

    def end_headers(self):
        self.send_header(header, directory_id)
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


def running_here():
    conn = HTTPConnection("127.0.0.1", 5187, timeout=1)
    try:
        conn.request("HEAD", "/")
        response = conn.getresponse()
        return response.status == 200 and response.getheader(header) == directory_id
    except (OSError, HTTPException):
        return False
    finally:
        conn.close()


if running_here():
    webbrowser.open("http://127.0.0.1:5187/")
    raise SystemExit

handler = partial(Handler, directory="dist")
try:
    server = ThreadingHTTPServer(("127.0.0.1", 5187), handler)
except OSError as error:
    if error.errno != errno.EADDRINUSE:
        raise
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
url = f"http://127.0.0.1:{server.server_port}/"
print(f"鹭岛飞行已就绪。浏览器地址为 {url}，关闭这个终端窗口即可停止。", flush=True)
webbrowser.open(url)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
finally:
    server.server_close()
PY
