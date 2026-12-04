"""
Static development server for CabSense (NOT an application backend).
It only serves the files in this folder and tells the browser not to cache them,
so edits show up on every reload.

Run from the project folder:  python tools/serve.py   then open http://localhost:5500
"""
import http.server
import os
import socketserver

PORT = 5500
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(("127.0.0.1", PORT), NoCacheHandler) as httpd:
    print(f"CabSense running at http://localhost:{PORT}  (Ctrl+C to stop)")
    httpd.serve_forever()
