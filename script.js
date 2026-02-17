// script.js
const serverUrl = 'ws://localhost:8765';

let socket;
let currentPlaylist = null;
let currentAudio = null;
let currentSong = null;
let isPlaying = false;
let isSeeking = false;

// Функция подключения к серверу
function connectWebSocket() {
    setStatus('Подключение к серверу...', 'yellow');
    
    socket = new WebSocket(serverUrl);

    socket.onopen = function(e) {
        console.log('WebSocket соединение установлено');
        setStatus('✅ Подключено к серверу', '#1DB954');
        loadSongs();
        loadLikedSongs();
        loadPlaylists();
    };

    socket.onmessage = function(event) {
        try {
            const response = JSON.parse(event.data);
            console.log('Ответ от сервера:', response);
            
            // Обрабатываем ответ
            if (response.command) {
                switch(response.command) {
                    case 'GET_ALL_SONGS':
                    case 'REFRESH_LIBRARY':
                        renderSongs(response.data);
                        break;
                    case 'GET_LIKED':
                    case 'LIKE_SONG':
                        renderLikedSongs(response.data);
                        break;
                    case 'GET_PLAYLISTS':
                    case 'CREATE_PLAYLIST':
                        renderPlaylists(response.data);
                        break;
                    case 'GET_PLAYLIST_CONTENT':
                        renderPlaylistContent(response.data, currentPlaylist);
                        break;
                }
            }
            
            if (response.status === 'error') {
                setStatus('❌ ' + response.message, '#ff4444');
            }
        } catch (error) {
            console.error('Ошибка обработки сообщения:', error);
        }
    };

    socket.onclose = function(e) {
        console.log('WebSocket соединение закрыто');
        setStatus('❌ Отключено от сервера. Переподключение...', '#ff4444');
        setTimeout(connectWebSocket, 2000);
    };

    socket.onerror = function(error) {
        console.error('WebSocket ошибка:', error);
        setStatus('❌ Ошибка соединения с сервером', '#ff4444');
    };
}

// Функция отправки команды
function sendCommand(command, payload = {}) {
    if (socket && socket.readyState === WebSocket.OPEN) {
        const message = JSON.stringify({ command, payload });
        socket.send(message);
        console.log('Отправлено:', command, payload);
    } else {
        setStatus('❌ Нет соединения с сервером', '#ff4444');
    }
}

// Обновить библиотеку
function refreshLibrary() {
    sendCommand('REFRESH_LIBRARY');
    setStatus('🔄 Сканирование папки с музыкой...', 'yellow');
}

// Загрузка всех треков
function loadSongs() {
    sendCommand('GET_ALL_SONGS');
}

// Отображение треков
function renderSongs(songs) {
    const songList = document.getElementById('songList');
    if (!songList) return;
    
    songList.innerHTML = '';
    
    songs.forEach(song => {
        const li = document.createElement('li');
        li.className = 'song-item';
        li.innerHTML = `
            <div class="song-info">
                <span class="song-title">${song.title}</span>
                <span class="song-artist">${song.artist}</span>
                <span class="song-duration">${song.duration}</span>
            </div>
            <div class="song-actions">
                <button class="play-button" onclick="playSong(${song.id}, '${song.audioUrl}', '${song.title}', '${song.artist}')">
                    ▶️ Слушать
                </button>
                <button onclick="likeSong(${song.id})">❤️ Лайк</button>
                <button onclick="showAddToPlaylist(${song.id})">➕ В плейлист</button>
            </div>
        `;
        songList.appendChild(li);
    });
    
    setStatus(`✅ Загружено ${songs.length} треков`, '#1DB954');
}

// Функции плеера
function playSong(songId, audioUrl, title, artist) {
    // Останавливаем предыдущий трек
    if (currentAudio) {
        currentAudio.pause();
        currentAudio = null;
    }
    
    // Создаем новый аудио элемент с локальным файлом
    const baseUrl = window.location.origin;
    const fullAudioUrl = baseUrl + audioUrl;
    
    console.log('Воспроизведение:', fullAudioUrl);
    
    currentAudio = new Audio(fullAudioUrl);
    currentSong = { id: songId, title, artist };
    
    // Добавляем обработчики событий
    currentAudio.addEventListener('loadedmetadata', function() {
        document.getElementById('duration').textContent = formatTime(currentAudio.duration);
        // Сбрасываем прогресс при загрузке нового трека
        document.getElementById('progressSlider').value = 0;
        document.getElementById('currentTime').textContent = '0:00';
    });
    
    currentAudio.addEventListener('timeupdate', function() {
        // Обновляем прогресс только если пользователь не перетаскивает ползунок
        if (!isSeeking) {
            updateProgress();
        }
    });
    
    currentAudio.addEventListener('ended', onSongEnd);
    
    currentAudio.play()
        .then(() => {
            isPlaying = true;
            updatePlayerUI(title, artist);
            
            // Обновляем кнопки
            document.querySelectorAll('.play-button').forEach(btn => {
                btn.classList.remove('playing');
                btn.textContent = '▶️ Слушать';
            });
            
            // Подсвечиваем текущий трек
            const activeButton = event?.target;
            if (activeButton) {
                activeButton.classList.add('playing');
                activeButton.textContent = '⏸️ Пауза';
            }
        })
        .catch(error => {
            console.error('Ошибка воспроизведения:', error);
            setStatus('❌ Ошибка воспроизведения аудио', '#ff4444');
        });
}

function togglePlay() {
    if (!currentAudio) {
        setStatus('❌ Нет выбранного трека', '#ff4444');
        return;
    }
    
    if (isPlaying) {
        currentAudio.pause();
        isPlaying = false;
        document.querySelector('.play-pause-btn').textContent = '▶️';
        
        // Обновляем кнопку трека
        document.querySelectorAll('.play-button.playing').forEach(btn => {
            btn.textContent = '▶️ Слушать';
        });
    } else {
        currentAudio.play();
        isPlaying = true;
        document.querySelector('.play-pause-btn').textContent = '⏸️';
        
        // Обновляем кнопку трека
        document.querySelectorAll('.play-button.playing').forEach(btn => {
            btn.textContent = '⏸️ Пауза';
        });
    }
}

function updateProgress() {
    if (!currentAudio || !currentAudio.duration) return;
    
    const progress = document.getElementById('progressSlider');
    const currentTime = document.getElementById('currentTime');
    const duration = document.getElementById('duration');
    
    if (progress && currentTime && duration) {
        // Обновляем прогресс
        const percent = (currentAudio.currentTime / currentAudio.duration) * 100;
        progress.value = percent || 0;
        
        // Обновляем время
        currentTime.textContent = formatTime(currentAudio.currentTime);
        
        // Если длительность еще не установлена, показываем загрузку
        if (currentAudio.duration && !isNaN(currentAudio.duration)) {
            duration.textContent = formatTime(currentAudio.duration);
        }
    }
}

// Функция начала перемотки (когда начали двигать ползунок)
function startSeek() {
    isSeeking = true;
}

// Функция перемотки (когда двигаем ползунок)
function seeking() {
    if (!currentAudio || !currentAudio.duration) return;
    
    const progress = document.getElementById('progressSlider');
    const currentTime = document.getElementById('currentTime');
    
    // Показываем время на которое перематываем
    if (currentTime) {
        const time = (progress.value / 100) * currentAudio.duration;
        currentTime.textContent = formatTime(time);
    }
}

// Функция завершения перемотки (когда отпустили ползунок)
function endSeek() {
    if (!currentAudio || !currentAudio.duration) return;
    
    isSeeking = false;
    const progress = document.getElementById('progressSlider');
    const time = (progress.value / 100) * currentAudio.duration;
    currentAudio.currentTime = time;
    
    // Если трек был на паузе, продолжаем показывать статичное время
    if (!isPlaying) {
        document.getElementById('currentTime').textContent = formatTime(time);
    }
}

function setVolume() {
    if (!currentAudio) return;
    
    const volume = document.getElementById('volumeSlider');
    currentAudio.volume = volume.value / 100;
    
    // Обновляем иконку громкости
    const volumeIcon = document.querySelector('.volume-control span');
    if (volume.value == 0) {
        volumeIcon.textContent = '🔇';
    } else if (volume.value < 30) {
        volumeIcon.textContent = '🔈';
    } else if (volume.value < 70) {
        volumeIcon.textContent = '🔉';
    } else {
        volumeIcon.textContent = '🔊';
    }
}

function formatTime(seconds) {
    if (isNaN(seconds) || seconds === Infinity) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function onSongEnd() {
    isPlaying = false;
    document.querySelector('.play-pause-btn').textContent = '▶️';
    document.getElementById('progressSlider').value = 0;
    document.getElementById('currentTime').textContent = '0:00';
    
    // Обновляем кнопку трека
    document.querySelectorAll('.play-button.playing').forEach(btn => {
        btn.classList.remove('playing');
        btn.textContent = '▶️ Слушать';
    });
}

function updatePlayerUI(title, artist) {
    document.getElementById('nowPlayingTitle').textContent = title;
    document.getElementById('nowPlayingArtist').textContent = artist;
    document.querySelector('.play-pause-btn').textContent = '⏸️';
}

// Лайкнуть трек
function likeSong(songId) {
    sendCommand('LIKE_SONG', { song_id: songId });
    setStatus('❤️ Трек добавлен в любимые!', '#1DB954');
}

// Загрузить любимые треки
function loadLikedSongs() {
    sendCommand('GET_LIKED');
}

// Отобразить любимые треки
function renderLikedSongs(songs) {
    const likedList = document.getElementById('likedList');
    if (!likedList) return;
    
    likedList.innerHTML = '';
    
    if (!songs || songs.length === 0) {
        likedList.innerHTML = '<div class="empty-message">Нет любимых треков</div>';
        return;
    }
    
    songs.forEach(song => {
        const div = document.createElement('div');
        div.className = 'liked-item';
        div.innerHTML = `
            <div class="song-info">
                <span class="song-title">${song.title}</span>
                <span class="song-artist">${song.artist}</span>
                <span class="song-duration">${song.duration}</span>
            </div>
            <button class="play-button" onclick="playSong(${song.id}, '${song.audioUrl}', '${song.title}', '${song.artist}')">
                ▶️
            </button>
        `;
        likedList.appendChild(div);
    });
}

// Создать плейлист
function createPlaylist() {
    const input = document.getElementById('playlistName');
    const name = input.value.trim();
    
    if (name) {
        sendCommand('CREATE_PLAYLIST', { name: name });
        input.value = '';
        setStatus(`📀 Плейлист "${name}" создан!`, '#1DB954');
    } else {
        setStatus('❌ Введите название плейлиста', '#ff4444');
    }
}

// Загрузить список плейлистов
function loadPlaylists() {
    sendCommand('GET_PLAYLISTS');
}

// Отобразить кнопки плейлистов
function renderPlaylists(playlistNames) {
    const playlistList = document.getElementById('playlistList');
    if (!playlistList) return;
    
    playlistList.innerHTML = '';
    
    if (!playlistNames || playlistNames.length === 0) {
        playlistList.innerHTML = '<div class="empty-message">Нет плейлистов</div>';
        return;
    }
    
    playlistNames.forEach(name => {
        const btn = document.createElement('button');
        btn.className = 'playlist-btn';
        if (currentPlaylist === name) btn.classList.add('active');
        btn.textContent = name;
        btn.onclick = () => loadPlaylistContent(name);
        playlistList.appendChild(btn);
    });
}

// Загрузить содержимое плейлиста
function loadPlaylistContent(name) {
    currentPlaylist = name;
    sendCommand('GET_PLAYLIST_CONTENT', { playlist_name: name });
}

// Отобразить содержимое плейлиста
function renderPlaylistContent(songs, playlistName) {
    const contentDiv = document.getElementById('playlistContent');
    if (!contentDiv) return;
    
    if (!songs || songs.length === 0) {
        contentDiv.innerHTML = '<div class="empty-message">Плейлист пуст. Добавьте треки!</div>';
        return;
    }
    
    let html = `<h3>${playlistName}</h3>`;
    songs.forEach(song => {
        html += `
            <div class="liked-item">
                <div class="song-info">
                    <span class="song-title">${song.title}</span>
                    <span class="song-artist">${song.artist}</span>
                    <span class="song-duration">${song.duration}</span>
                </div>
                <button class="play-button" onclick="playSong(${song.id}, '${song.audioUrl}', '${song.title}', '${song.artist}')">
                    ▶️
                </button>
            </div>
        `;
    });
    contentDiv.innerHTML = html;
    
    // Обновляем активную кнопку
    document.querySelectorAll('.playlist-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.textContent === playlistName) {
            btn.classList.add('active');
        }
    });
}

// Показать диалог добавления в плейлист
function showAddToPlaylist(songId) {
    const playlistNames = Array.from(document.querySelectorAll('.playlist-btn')).map(btn => btn.textContent);
    
    if (playlistNames.length > 0) {
        const playlistName = prompt(`Введите имя плейлиста из списка: ${playlistNames.join(', ')}`);
        if (playlistName && playlistNames.includes(playlistName)) {
            addToPlaylist(playlistName, songId);
        } else if (playlistName) {
            setStatus('❌ Плейлист не найден', '#ff4444');
        }
    } else {
        setStatus('❌ Сначала создайте плейлист', '#ff4444');
    }
}

// Добавить трек в плейлист
function addToPlaylist(playlistName, songId) {
    sendCommand('ADD_TO_PLAYLIST', { playlist_name: playlistName, song_id: songId });
    setStatus(`✅ Трек добавлен в "${playlistName}"!`, '#1DB954');
    
    // Обновляем содержимое, если это текущий плейлист
    if (currentPlaylist === playlistName) {
        setTimeout(() => loadPlaylistContent(playlistName), 100);
    }
}

// Установка статуса
function setStatus(message, color) {
    const status = document.getElementById('status');
    if (status) {
        status.textContent = message;
        status.style.color = color;
    }
}

// Запуск при загрузке страницы
window.onload = function() {
    connectWebSocket();
    
    // Инициализация громкости
    const volumeSlider = document.getElementById('volumeSlider');
    if (volumeSlider) {
        volumeSlider.value = 50;
    }
};