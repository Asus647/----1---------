// proxy.js - WebSocket -> TCP прокси
const WebSocket = require('ws');
const net = require('net');

const wss = new WebSocket.Server({ port: 8765 });
const TCP_HOST = '127.0.0.1';
const TCP_PORT = 5555;

console.log('WebSocket прокси запущен на порту 8765');

wss.on('connection', (ws) => {
    console.log('Браузер подключился к прокси');
    
    // Подключаемся к нашему TCP-серверу
    const tcpSocket = net.createConnection(TCP_PORT, TCP_HOST, () => {
        console.log('Прокси подключился к TCP-серверу');
    });

    // Передаем сообщения от браузера в TCP-сервер
    ws.on('message', (message) => {
        tcpSocket.write(message);
    });

    // Передаем ответы от TCP-сервера в браузер
    tcpSocket.on('data', (data) => {
        ws.send(data.toString());
    });

    // Обработка закрытия соединений
    ws.on('close', () => {
        tcpSocket.end();
    });

    tcpSocket.on('close', () => {
        ws.close();
    });
});