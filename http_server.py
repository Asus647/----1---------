import http.server
import socketserver
import os

PORT = 8000
DIRECTORY = os.path.dirname(__file__)

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

print(f"🌐 HTTP сервер для музыки запущен на порту {PORT}")
print(f"📁 Раздаю файлы из: {DIRECTORY}")
print("👉 Открой в браузере: http://localhost:8000/client.html")

with socketserver.TCPServer(("", PORT), Handler) as httpd:
    httpd.serve_forever()