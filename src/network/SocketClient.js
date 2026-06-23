import { io } from 'socket.io-client';

const REQUEST_TIMEOUT_MS = 8000;

export default class SocketClient {
  constructor(serverUrl = getDefaultServerUrl()) {
    this.serverUrl = serverUrl;
    this.socket = null;
    this.roomCode = null;
    this.playerId = null;
  }

  connect() {
    this.ensureSocket();

    if (this.socket.connected) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Connection timeout'));
      }, REQUEST_TIMEOUT_MS);

      const cleanup = () => {
        clearTimeout(timer);
        this.socket.off('connect', onConnect);
        this.socket.off('connect_error', onError);
      };

      const onConnect = () => {
        cleanup();
        resolve();
      };

      const onError = (error) => {
        cleanup();
        reject(error);
      };

      this.socket.once('connect', onConnect);
      this.socket.once('connect_error', onError);
      this.socket.connect();
    });
  }

  async createRoom() {
    await this.connect();
    const response = await this.request('room:create');
    this.applySession(response);
    return response;
  }

  async joinRoom(roomCode) {
    await this.connect();
    const response = await this.request('room:join', {
      roomCode: String(roomCode ?? '').trim().toUpperCase()
    });
    this.applySession(response);
    return response;
  }

  async findMatch(profile) {
    await this.connect();
    const response = await this.request('matchmaking:find', { profile });
    this.applySession(response);
    return response;
  }

  async requestRematch(roomCode) {
    await this.connect();
    const response = await this.request('rematch:request', {
      roomCode: roomCode ?? this.roomCode
    });
    this.applySession(response);
    return response;
  }

  sendInput(input) {
    if (!this.socket?.connected || !this.roomCode) {
      return;
    }

    this.socket.emit('player:input', {
      roomCode: this.roomCode,
      input
    });
  }

  leaveRoom() {
    if (this.socket?.connected) {
      this.socket.emit('room:leave');
    }
    this.roomCode = null;
    this.playerId = null;
  }

  onRoomUpdated(handler) {
    return this.on('room:updated', handler);
  }

  onMatchStart(handler) {
    return this.on('match:start', (payload) => {
      this.applySession(payload);
      handler(payload);
    });
  }

  onGameState(handler) {
    return this.on('game:state', handler);
  }

  onMatchEnd(handler) {
    return this.on('match:end', handler);
  }

  onOpponentDisconnected(handler) {
    return this.on('opponent:disconnected', handler);
  }

  onConnectionError(handler) {
    return this.on('connect_error', handler);
  }

  destroy() {
    if (!this.socket) {
      return;
    }

    this.socket.removeAllListeners();
    this.socket.disconnect();
    this.socket = null;
    this.roomCode = null;
    this.playerId = null;
  }

  ensureSocket() {
    if (this.socket) {
      return;
    }

    this.socket = io(this.serverUrl, {
      autoConnect: false,
      transports: ['websocket', 'polling']
    });
  }

  request(eventName, payload = {}) {
    this.ensureSocket();

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`${eventName} timed out`));
      }, REQUEST_TIMEOUT_MS);

      this.socket.emit(eventName, payload, (response) => {
        clearTimeout(timer);

        if (!response?.ok) {
          reject(new Error(response?.error ?? 'Request failed'));
          return;
        }

        resolve(response);
      });
    });
  }

  on(eventName, handler) {
    this.ensureSocket();
    this.socket.on(eventName, handler);
    return () => this.socket?.off(eventName, handler);
  }

  applySession(response) {
    this.roomCode = response.roomCode ?? this.roomCode;
    this.playerId = response.playerId ?? this.playerId;
  }
}

function getDefaultServerUrl() {
  const configuredUrl = import.meta.env.VITE_SOCKET_URL;
  if (configuredUrl) {
    return configuredUrl;
  }

  return window.location.origin;
}
