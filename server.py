import socket
import threading
import json
import time

# Настройки сервера
HOST = '127.0.0.1'  # Локальный адрес (чтобы работало и в браузере, и в консоли)
PORT = 5555         # Порт (главное, чтобы не был занят)

# ---------- Наше "хранилище данных" (в памяти) ----------
# База треков (исполнитель - название)
music_library = [
    {"id": 1, "artist": "The Weeknd", "title": "Blinding Lights"},
    {"id": 2, "artist": "Dua Lipa", "title": "Levitating"},
    {"id": 3, "artist": "Imagine Dragons", "title": "Believer"},
    {"id": 4, "artist": "Doja Cat", "title": "Kiss Me More"},
    {"id": 5, "artist": "Coldplay", "title": "Viva La Vida"},
]

# Любимые треки (просто список id)
liked_songs = []

# Плейлисты: {имя_плейлиста: [список_id_треков]}
playlists = {}
# ---------------------------------------------

def handle_client(conn, addr):
    """Обрабатывает подключение одного клиента."""
    print(f"[НОВОЕ ПОДКЛЮЧЕНИЕ] {addr} подключился.")
    try:
        while True:
            # Получаем данные от клиента (макс 4096 байт)
            data = conn.recv(4096).decode()
            if not data:
                break  # Клиент отключился

            # Парсим JSON-запрос от клиента
            request = json.loads(data)
            command = request.get("command")
            payload = request.get("payload", {})

            print(f"[ЗАПРОС] {addr}: {command}")

            # --- Обработка команд ---
            if command == "GET_ALL_SONGS":
                # Просто вернуть всю библиотеку
                response = {"status": "ok", "data": music_library}

            elif command == "LIKE_SONG":
                song_id = payload.get("song_id")
                if song_id not in liked_songs:
                    liked_songs.append(song_id)
                response = {"status": "ok", "data": liked_songs}

            elif command == "GET_LIKED":
                # Возвращаем полные данные о любимых треках
                liked_full = [song for song in music_library if song["id"] in liked_songs]
                response = {"status": "ok", "data": liked_full}

            elif command == "CREATE_PLAYLIST":
                playlist_name = payload.get("name")
                if playlist_name and playlist_name not in playlists:
                    playlists[playlist_name] = []
                response = {"status": "ok", "data": list(playlists.keys())}

            elif command == "ADD_TO_PLAYLIST":
                playlist_name = payload.get("playlist_name")
                song_id = payload.get("song_id")
                if playlist_name in playlists and song_id not in playlists[playlist_name]:
                    playlists[playlist_name].append(song_id)
                response = {"status": "ok"}

            elif command == "GET_PLAYLIST_CONTENT":
                playlist_name = payload.get("playlist_name")
                if playlist_name in playlists:
                    songs_in_playlist = [song for song in music_library if song["id"] in playlists[playlist_name]]
                    response = {"status": "ok", "data": songs_in_playlist}
                else:
                    response = {"status": "error", "message": "Плейлист не найден"}

            elif command == "GET_PLAYLISTS":
                response = {"status": "ok", "data": list(playlists.keys())}

            else:
                response = {"status": "error", "message": "Неизвестная команда"}

            # Отправляем ответ обратно клиенту
            conn.sendall(json.dumps(response).encode())

    except Exception as e:
        print(f"[ОШИБКА] {addr}: {e}")
    finally:
        print(f"[ОТКЛЮЧЕНИЕ] {addr} отключился.")
        conn.close()

def start_server():
    """Запускает TCP-сервер."""
    server = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    # Опция, чтобы можно было перезапускать сервер сразу, без ошибки "Address already in use"
    server.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    
    try:
        server.bind((HOST, PORT))
        server.listen()
        print(f"[ЗАПУСК] Сервер слушает на {HOST}:{PORT}")
        
        while True:
            conn, addr = server.accept()
            # Запускаем поток для каждого нового клиента
            thread = threading.Thread(target=handle_client, args=(conn, addr))
            thread.daemon = True  # Поток закроется, если закроется главная программа
            thread.start()
            print(f"[АКТИВНЫЕ ПОТОКИ] {threading.active_count() - 1}")
    except Exception as e:
        print(f"[ОШИБКА СЕРВЕРА] {e}")
    finally:
        server.close()

if __name__ == "__main__":
    print("Сервер Spotify (TCP) запускается...")
    print("Великая Китайская партия приветствует тебя!")
    start_server()