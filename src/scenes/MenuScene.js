import Phaser from 'phaser';
import SocketClient from '../network/SocketClient.js';

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    this.joinCode = '';
    this.joinInputFocused = false;
    this.onlineClient = null;
    this.onlineTransfer = false;
    this.clientUnsubscribers = [];

    this.drawBackground();

    this.add.text(480, 62, 'NEON CLASH', {
      fontFamily: 'Arial Black, Impact, sans-serif',
      fontSize: '58px',
      color: '#ecf8ff',
      stroke: '#ff2bd6',
      strokeThickness: 4,
      shadow: { color: '#35f7ff', blur: 18, fill: true }
    }).setOrigin(0.5);

    this.add.text(480, 116, 'ONLINE MATCH', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '24px',
      color: '#b8ff4f',
      letterSpacing: 2
    }).setOrigin(0.5);

    this.add.text(480, 158, 'Create Room แล้วส่งรหัสให้เพื่อน', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '18px',
      color: '#ecf8ff'
    }).setOrigin(0.5);

    this.add.text(480, 186, 'เพื่อนกด Join Room แล้วใส่รหัส', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '18px',
      color: '#35f7ff'
    }).setOrigin(0.5);

    this.createButton(292, 286, 'CREATE ROOM', {
      width: 310,
      height: 72,
      fontSize: 27,
      onClick: () => this.createOnlineRoom()
    });

    this.createRoomInput(560, 286);

    this.createButton(748, 286, 'JOIN ROOM', {
      width: 250,
      height: 72,
      fontSize: 26,
      accent: 0xb8ff4f,
      onClick: () => this.joinOnlineRoom()
    });

    this.createButton(480, 370, 'COPY ROOM CODE', {
      width: 350,
      height: 60,
      fontSize: 22,
      accent: 0xff2bd6,
      onClick: () => this.copyRoomCode()
    });

    this.statusText = this.add.text(480, 434, 'Online only. Create or join a room to fight.', {
      fontSize: '17px',
      color: '#ecf8ff',
      align: 'center',
      wordWrap: { width: 820 }
    }).setOrigin(0.5).setAlpha(0.9);

    this.createButton(480, 502, 'DEV LOCAL MATCH', {
      width: 230,
      height: 38,
      fontSize: 14,
      accent: 0x3d426b,
      hover: 0x35f7ff,
      onClick: () => this.startDevLocalGame()
    });

    this.roomInputHandler = (event) => this.handleRoomInput(event);
    this.input.keyboard.on('keydown', this.roomInputHandler);

    this.events.once('shutdown', () => {
      this.input.keyboard.off('keydown', this.roomInputHandler);
      this.clientUnsubscribers.forEach((unsubscribe) => unsubscribe());

      if (this.onlineClient && !this.onlineTransfer) {
        this.onlineClient.destroy();
      }
    });
  }

  startDevLocalGame() {
    this.scene.start('FightScene', { mode: 'local-dev' });
  }

  async createOnlineRoom() {
    try {
      const client = this.getOnlineClient();
      this.setStatus('Connecting to online server...');
      const response = await client.createRoom();
      this.joinCode = response.roomCode;
      this.updateRoomCodeDisplay();
      this.setStatus(`Room ${response.roomCode} created. You are ${response.playerId}. Send this code to your friend.`);
    } catch (error) {
      this.setStatus(`Online error: ${this.formatError(error)}`);
    }
  }

  async joinOnlineRoom() {
    if (this.joinCode.length !== 4) {
      this.focusRoomInput();
      this.setStatus('Enter a 4 character room code.');
      return;
    }

    try {
      const client = this.getOnlineClient();
      this.setStatus(`Joining room ${this.joinCode}...`);
      const response = await client.joinRoom(this.joinCode);
      this.setStatus(`Joined room ${response.roomCode}. You are ${response.playerId}.`);
    } catch (error) {
      this.setStatus(`Join failed: ${this.formatError(error)}`);
    }
  }

  async copyRoomCode() {
    if (this.joinCode.length !== 4) {
      this.setStatus('Create a room first, or enter a room code to copy.');
      this.focusRoomInput();
      return;
    }

    try {
      await navigator.clipboard?.writeText(this.joinCode);
      this.setStatus(`Copied room code ${this.joinCode}.`);
    } catch (_error) {
      this.setStatus(`Room code: ${this.joinCode}`);
    }
  }

  getOnlineClient() {
    if (this.onlineClient) {
      return this.onlineClient;
    }

    const client = new SocketClient();
    this.onlineClient = client;
    this.clientUnsubscribers = [
      client.onRoomUpdated((room) => {
        this.setStatus(`Room ${room.roomCode}: ${room.players}/${room.maxPlayers} players`);
      }),
      client.onMatchStart((payload) => {
        this.startOnlineMatch(payload);
      }),
      client.onConnectionError((error) => {
        this.setStatus(`Online server unavailable: ${this.formatError(error)}`);
      })
    ];

    return client;
  }

  startOnlineMatch(payload) {
    const client = this.onlineClient;
    if (!client) {
      return;
    }

    this.onlineTransfer = true;
    this.onlineClient = null;
    this.scene.start('FightScene', {
      mode: 'online',
      socketClient: client,
      roomCode: payload.roomCode ?? client.roomCode,
      playerId: client.playerId,
      initialState: payload.snapshot
    });
  }

  createRoomInput(x, y) {
    this.roomInputRect = this.add.rectangle(x, y, 170, 72, 0x050510, 0.94)
      .setStrokeStyle(3, 0x35f7ff, 0.88)
      .setInteractive({ useHandCursor: true });

    this.roomCodeText = this.add.text(x, y, 'ABCD', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '30px',
      color: '#ecf8ff',
      align: 'center'
    }).setOrigin(0.5).setAlpha(0.42);

    this.roomInputRect.on('pointerdown', () => this.focusRoomInput());
  }

  focusRoomInput() {
    this.joinInputFocused = true;
    this.updateRoomCodeDisplay();
  }

  handleRoomInput(event) {
    if (!this.joinInputFocused && event.key !== 'Enter') {
      return;
    }

    if (event.key === 'Escape') {
      this.joinInputFocused = false;
      this.updateRoomCodeDisplay();
      return;
    }

    if (event.key === 'Backspace') {
      this.joinCode = this.joinCode.slice(0, -1);
      this.updateRoomCodeDisplay();
      return;
    }

    if (event.key === 'Enter') {
      this.joinOnlineRoom();
      return;
    }

    const key = String(event.key ?? '').toUpperCase();
    if (/^[A-Z0-9]$/.test(key) && this.joinCode.length < 4) {
      this.joinCode += key;
      this.updateRoomCodeDisplay();
    }
  }

  updateRoomCodeDisplay() {
    const hasCode = this.joinCode.length > 0;
    this.roomCodeText.setText(hasCode ? this.joinCode : 'ABCD');
    this.roomCodeText.setAlpha(hasCode ? 1 : 0.42);
    this.roomInputRect.setStrokeStyle(3, this.joinInputFocused ? 0xb8ff4f : 0x35f7ff, 0.92);
  }

  setStatus(text) {
    this.statusText.setText(text);
  }

  formatError(error) {
    const message = error?.message ?? String(error);
    const readable = {
      ROOM_NOT_FOUND: 'room not found',
      ROOM_FULL: 'room is full',
      MATCH_ALREADY_STARTED: 'match already started'
    };

    return readable[message] ?? message;
  }

  drawBackground() {
    const g = this.add.graphics();
    g.fillStyle(0x050510, 1);
    g.fillRect(0, 0, 960, 540);

    for (let x = -80; x < 1040; x += 80) {
      g.lineStyle(1, 0x35f7ff, 0.12);
      g.beginPath();
      g.moveTo(x, 540);
      g.lineTo(x + 300, 0);
      g.strokePath();
    }

    for (let y = 0; y < 540; y += 54) {
      g.lineStyle(1, 0xff2bd6, 0.1);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(960, y);
      g.strokePath();
    }

    g.fillStyle(0x111733, 0.62);
    g.fillRoundedRect(108, 220, 744, 196, 12);
  }

  createButton(x, y, label, options = {}) {
    const width = options.width ?? 260;
    const height = options.height ?? 64;
    const accent = options.accent ?? 0x35f7ff;
    const hover = options.hover ?? 0xff2bd6;
    const fontSize = options.fontSize ?? 26;

    const rect = this.add.rectangle(x, y, width, height, 0x111733, 0.96)
      .setStrokeStyle(3, accent, 1)
      .setInteractive({ useHandCursor: true });
    const text = this.add.text(x, y, label, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${fontSize}px`,
      color: '#ecf8ff',
      shadow: { color: '#ff2bd6', blur: 12, fill: true }
    }).setOrigin(0.5);

    rect.on('pointerdown', () => options.onClick?.());
    rect.on('pointerover', () => {
      rect.setStrokeStyle(3, hover, 1);
      text.setColor('#b8ff4f');
    });
    rect.on('pointerout', () => {
      rect.setStrokeStyle(3, accent, 1);
      text.setColor('#ecf8ff');
    });

    return rect;
  }
}
