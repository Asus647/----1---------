#!/usr/bin/env python
import asyncio
import websockets
import json
import os
from mutagen.mp3 import MP3
from mutagen.id3 import ID3, TIT2, TPE1
import glob

# Настройки сервера
HOST = 'localhost'
PORT = 8765

class MusicLibrary:
    def __init__(self):
        self.music_folder = os.path.join(os.path.dirname(__file__), 'music')
        self.songs = []
        self.liked_songs = []
        self.playlists = {}
        self.scan_music_folder()
        
    def scan_music_folder(self):
        """Сканирует папку music и собирает информацию о всех MP3 файлах"""
        print("[СКАНИРОВАНИЕ] Поиск музыки в папке:", self.music_folder)
        
        # Создаем папку если её нет
        if not os.path.exists(self.music_folder):
            os.makedirs(self.music_folder)
            print(f"[!] Создана папка {self.music_folder}. Положите туда MP3 файлы")
            return
        
        # Ищем все MP3 файлы
        mp3_files = glob.glob(os.path.join(self.music_folder, "*.mp3"))
        mp3_files.sort()  # Сортируем для порядка
        
        self.songs = []
        for i, file_path in enumerate(mp3_files, 1):
            try:
                # Пытаемся прочитать теги из файла
                audio = MP3(file_path)
                
                # Получаем название трека
                title = os.path.splitext(os.path.basename(file_path))[0]
                if audio.get('TIT2'):
                    title = str(audio['TIT2'])
                
                # Получаем исполнителя
                artist = "Неизвестный исполнитель"
                if audio.get('TPE1'):
                    artist = str(audio['TPE1'])
                
                # Получаем длительность
                duration_seconds = int(audio.info.length)
                minutes = duration_seconds // 60
                seconds = duration_seconds % 60
                duration = f"{minutes}:{seconds:02d}"
                
                # Относительный путь для веб-доступа
                web_path = f"/music/{os.path.basename(file_path)}"
                
                song_info = {
                    "id": i,
                    "artist": artist,
                    "title": title,
                    "audioUrl": web_path,
                    "duration": duration,
                    "filename": os.path.basename(file_path)
                }
                
                self.songs.append(song_info)
                print(f"  ✅ {artist} - {title} [{duration}]")
                
            except Exception as e:
                print(f"  ❌ Ошибка чтения {file_path}: {e}")
                # Добавляем с базовой информацией если не удалось прочитать теги
                filename = os.path.basename(file_path)
                song_info = {
                    "id": i,
                    "artist": "Неизвестно",
                    "title": filename.replace('.mp3', ''),
                    "audioUrl": f"/music/{filename}",
                    "duration": "3:00",  # Длина по умолчанию
                    "filename": filename
                }
                self.songs.append(song_info)
        
        print(f"[ГОТОВО] Найдено {len(self.songs)} треков")
    
    def get_all_songs(self):
        return self.songs
    
    def get_song_by_id(self, song_id):
        for song in self.songs:
            if song["id"] == song_id:
                return song
        return None
    
    def like_song(self, song_id):
        if song_id not in self.liked_songs:
            self.liked_songs.append(song_id)
        return self.get_liked_songs()
    
    def get_liked_songs(self):
        return [song for song in self.songs if song["id"] in self.liked_songs]
    
    def create_playlist(self, name):
        if name and name not in self.playlists:
            self.playlists[name] = []
        return list(self.playlists.keys())
    
    def add_to_playlist(self, playlist_name, song_id):
        if playlist_name in self.playlists:
            if song_id not in self.playlists[playlist_name]:
                self.playlists[playlist_name].append(song_id)
    
    def get_playlist_content(self, playlist_name):
        if playlist_name in self.playlists:
            return [song for song in self.songs if song["id"] in self.playlists[playlist_name]]
        return []
    
    def get_playlists(self):
        return list(self.playlists.keys())
    
    def refresh(self):
        """Пересканировать папку с музыкой"""
        print("[ОБНОВЛЕНИЕ] Пересканирование музыки...")
        old_count = len(self.songs)
        self.scan_music_folder()
        new_count = len(self.songs)
        print(f"[ОБНОВЛЕНО] Было {old_count}, стало {new_count} треков")
        return self.songs

# Создаем глобальную библиотеку
library = MusicLibrary()

async def handler(websocket):
    """Обрабатывает подключение клиента."""
    print(f"[НОВОЕ ПОДКЛЮЧЕНИЕ] Клиент подключился")
    
    try:
        async for message in websocket:
            # Получаем данные от клиента
            request = json.loads(message)
            command = request.get("command")
            payload = request.get("payload", {})
            
            print(f"[ЗАПРОС] {command}")
            
            # --- Обработка команд ---
            if command == "GET_ALL_SONGS":
                response = {"status": "ok", "data": library.get_all_songs(), "command": command}
            
            elif command == "REFRESH_LIBRARY":
                # Команда для пересканирования папки
                songs = library.refresh()
                response = {"status": "ok", "data": songs, "command": command}
            
            elif command == "LIKE_SONG":
                song_id = payload.get("song_id")
                liked_songs = library.like_song(song_id)
                response = {"status": "ok", "data": liked_songs, "command": command}
            
            elif command == "GET_LIKED":
                response = {"status": "ok", "data": library.get_liked_songs(), "command": command}
            
            elif command == "CREATE_PLAYLIST":
                playlist_name = payload.get("name")
                playlists = library.create_playlist(playlist_name)
                response = {"status": "ok", "data": playlists, "command": command}
            
            elif command == "ADD_TO_PLAYLIST":
                playlist_name = payload.get("playlist_name")
                song_id = payload.get("song_id")
                library.add_to_playlist(playlist_name, song_id)
                response = {"status": "ok", "command": command}
            
            elif command == "GET_PLAYLIST_CONTENT":
                playlist_name = payload.get("playlist_name")
                songs = library.get_playlist_content(playlist_name)
                response = {"status": "ok", "data": songs, "command": command}
            
            elif command == "GET_PLAYLISTS":
                response = {"status": "ok", "data": library.get_playlists(), "command": command}
            
            else:
                response = {"status": "error", "message": "Неизвестная команда", "command": command}
            
            # Отправляем ответ
            await websocket.send(json.dumps(response))
            
    except websockets.exceptions.ConnectionClosed:
        print(f"[ОТКЛЮЧЕНИЕ] Клиент отключился")
    except Exception as e:
        print(f"[ОШИБКА] {e}")

async def main():
    async with websockets.serve(handler, HOST, PORT):
        print(f"[ЗАПУСК] WebSocket сервер запущен на {HOST}:{PORT}")
        print(f"[МУЗЫКА] Папка с музыкой: {library.music_folder}")
        print("✅ Просто кидайте MP3 файлы в папку 'music' - они появятся автоматически!")
        print("🔄 Для обновления списка треков нажмите кнопку 'Обновить' в интерфейсе")
        await asyncio.Future()  # Работает вечно

if __name__ == "__main__":
    print("🎵 Сервер Spotify с автосканированием запускается...")
    asyncio.run(main())