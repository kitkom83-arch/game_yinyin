import Phaser from 'phaser';
import SocketClient from '../network/SocketClient.js';

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('MenuScene');
  }

  create() {
    const { width, height } = this.scale;
    const centerX = width / 2;
    const centerY = height / 2;
    this.joinCode = '';
    this.joinInputFocused = false;
    this.onlineClient = null;
    this.onlineTransfer = false;
    this.clientUnsubscribers = [];
    this.logoTapCount = 0;
    this.devButton = null;

    this.drawBackground();

    const title = this.add.text(centerX, height * 0.12, 'NEON CLASH', {
      fontFamily: 'Arial Black, Impact, sans-serif',
      fontSize: `${Phaser.Math.Clamp(height * 0.13, 34, 58)}px`,
      color: '#ecf8ff',
      stroke: '#ff2bd6',
      strokeThickness: 4,
      shadow: { color: '#35f7ff', blur: 18, fill: true }
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    title.on('pointerdown', () => {
      this.logoTapCount += 1;
      if (this.logoTapCount >= 5 && this.devButton) {
        this.devButton.forEach((item) => item.setVisible(true));
      }
    });

    this.add.text(centerX, height * 0.21, 'ONLINE MATCH', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${Phaser.Math.Clamp(height * 0.046, 14, 22)}px`,
      color: '#b8ff4f',
      letterSpacing: 2
    }).setOrigin(0.5);

    this.add.text(centerX, height * 0.285, 'แตะ Enter Fullscreen ก่อนเล่น หรือ Add to Home Screen เพื่อเล่นเต็มจอ', {
      fontFamily: 'Arial, sans-serif',
      fontSize: `${Phaser.Math.Clamp(height * 0.031, 11, 16)}px`,
      color: '#ecf8ff'
    }).setOrigin(0.5);

    this.add.text(centerX, height * 0.34, 'Create Room แล้วส่งรหัสให้เพื่อน / เพื่อนกด Join Room แล้วใส่รหัส', {
      fontFamily: 'Arial, sans-serif',
      fontSize: `${Phaser.Math.Clamp(height * 0.029, 10, 15)}px`,
      color: '#35f7ff'
    }).setOrigin(0.5);

    this.createButton(centerX, height * 0.445, 'ENTER FULLSCREEN', {
      width: Phaser.Math.Clamp(width * 0.28, 190, 280),
      height: Phaser.Math.Clamp(height * 0.105, 38, 54),
      fontSize: Phaser.Math.Clamp(height * 0.041, 15, 22),
      accent: 0xb8ff4f,
      onClick: () => this.enterFullscreen()
    });

    const rowY = height * 0.58;
    const gap = Phaser.Math.Clamp(width * 0.018, 8, 18);
    const createWidth = Phaser.Math.Clamp(width * 0.2, 140, 210);
    const inputWidth = Phaser.Math.Clamp(width * 0.13, 92, 142);
    const joinWidth = Phaser.Math.Clamp(width * 0.18, 126, 190);
    const buttonHeight = Phaser.Math.Clamp(height * 0.1, 36, 50);
    const totalWidth = createWidth + inputWidth + joinWidth + gap * 2;
    const startX = centerX - totalWidth / 2;

    this.createButton(startX + createWidth / 2, rowY, 'CREATE ROOM', {
      width: createWidth,
      height: buttonHeight,
      fontSize: Phaser.Math.Clamp(height * 0.034, 12, 18),
      onClick: () => this.createOnlineRoom()
    });

    this.createRoomInput(startX + createWidth + gap + inputWidth / 2, rowY, inputWidth, buttonHeight);

    this.createButton(startX + createWidth + inputWidth + gap * 2 + joinWidth / 2, rowY, 'JOIN ROOM', {
      width: joinWidth,
      height: buttonHeight,
      fontSize: Phaser.Math.Clamp(height * 0.034, 12, 18),
      accent: 0xb8ff4f,
      onClick: () => this.joinOnlineRoom()
    });

    this.createButton(centerX, height * 0.71, 'COPY ROOM CODE', {
      width: Phaser.Math.Clamp(width * 0.24, 170, 250),
      height: Phaser.Math.Clamp(height * 0.082, 30, 42),
      fontSize: Phaser.Math.Clamp(height * 0.029, 11, 16),
      accent: 0xff2bd6,
      onClick: () => this.copyRoomCode()
    });

    this.statusText = this.add.text(centerX, height * 0.82, 'Online only. Create or join a room to fight.', {
      fontSize: `${Phaser.Math.Clamp(height * 0.029, 11, 15)}px`,
      color: '#ecf8ff',
      align: 'center',
      wordWrap: { width: width * 0.86 }
    }).setOrigin(0.5).setAlpha(0.9);

    this.devButton = this.createButton(centerX, height - 24, 'DEV LOCAL MATCH', {
      width: Phaser.Math.Clamp(width * 0.18, 130, 180),
      height: 26,
      fontSize: 10,
      accent: 0x3d426b,
      hover: 0x35f7ff,
      onClick: () => this.startDevLocalGame()
    });
    this.devButton.forEach((item) => item.setVisible(false));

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

  createRoomInput(x, y, width = 170, height = 72) {
    this.roomInputRect = this.add.rectangle(x, y, width, height, 0x050510, 0.94)
      .setStrokeStyle(3, 0x35f7ff, 0.88)
      .setInteractive({ useHandCursor: true });

    this.roomCodeText = this.add.text(x, y, 'ABCD', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${Phaser.Math.Clamp(height * 0.42, 16, 26)}px`,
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
    const { width, height } = this.scale;
    const g = this.add.graphics();
    g.fillStyle(0x050510, 1);
    g.fillRect(0, 0, width, height);

    for (let x = -height * 0.2; x < width + height * 0.2; x += 80) {
      g.lineStyle(1, 0x35f7ff, 0.12);
      g.beginPath();
      g.moveTo(x, height);
      g.lineTo(x + height * 0.56, 0);
      g.strokePath();
    }

    for (let y = 0; y < height; y += Math.max(36, height * 0.1)) {
      g.lineStyle(1, 0xff2bd6, 0.1);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(width, y);
      g.strokePath();
    }

    g.fillStyle(0x111733, 0.62);
    g.fillRoundedRect(width * 0.17, height * 0.39, width * 0.66, height * 0.41, 10);
  }

  async enterFullscreen() {
    try {
      if (!this.scale.isFullscreen) {
        this.scale.startFullscreen();
      }
      this.setStatus('Fullscreen ready. Create or join a room.');
    } catch (_error) {
      try {
        await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
        this.setStatus('Fullscreen ready. Create or join a room.');
      } catch (fallbackError) {
        this.setStatus(`Fullscreen unavailable: ${this.formatError(fallbackError)}`);
      }
    }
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

    return [rect, text];
  }
}
