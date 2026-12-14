"""Serves ../web at http://localhost:8890/mycad/ for the Playwright tests.   python3 tests/serve.py [port]"""
import http.server, os, sys, functools

root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'web'))
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8890


class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = path.split('?', 1)[0].split('#', 1)[0]
        if path.startswith('/mycad'):
            path = path[len('/mycad'):] or '/'
        return super().translate_path(path)

    def log_message(self, *a):
        pass


print(f'MyCAD at http://localhost:{port}/mycad/')
http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(H, directory=root)).serve_forever()
