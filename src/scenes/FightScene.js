import Phaser from 'phaser';
import Fighter from '../entities/Fighter.js';
import CombatSystem from '../systems/CombatSystem.js';
import Hud from '../ui/Hud.js';
import MobileControls from '../ui/MobileControls.js';

const ROUND_SECONDS = 99;

export default class FightScene extends Phaser.Scene {
  constructor() {
    super('FightScene');
  }

  create(data = {}) {
    this.timeLeft = ROUND_SECONDS;
    this.roundEnded = false;
    this.isOnline = data.mode === 'online';
    this.isDevLocal = data.mode === 'local-dev' || !this.isOnline;
    this.socketClient = data.socketClient ?? null;
    this.localPlayerId = data.playerId ?? this.socketClient?.playerId ?? 'P1';
    this.roomCode = data.roomCode ?? this.socketClient?.roomCode ?? null;
    this.onlineUnsubscribers = [];
    this.lastServerEventId = 0;
    this.mobileControls = null;
    this.disconnectOverlay = null;

    this.drawArena();
    this.createWorld();
    this.createFighters();

    this.combat = new CombatSystem(this, { authoritative: !this.isOnline });
    this.hud = new Hud(this, this.player1, this.player2, ROUND_SECONDS);
    this.createMobileControls();

    if (this.isOnline) {
      this.setupOnlineMode(data);
      return;
    }

    this.hud.showRoundMessage('DEV LOCAL');
    this.startLocalTimer();
  }

  update(time, delta) {
    if (this.roundEnded) {
      return;
    }

    if (this.isOnline) {
      this.updateOnline();
      return;
    }

    const dt = delta / 1000;
    this.player1.update(dt, this.player2, this.combat);
    this.player2.update(dt, this.player1, this.combat);
    this.combat.update(delta);
    this.keepPlayersFacing();
    this.hud.update(this.timeLeft);

    if (this.player1.health <= 0 || this.player2.health <= 0) {
      const winner = this.player1.health > this.player2.health ? this.player1 : this.player2;
      this.finishRound(winner, 'KNOCKOUT');
    }
  }

  createFighters() {
    this.player1 = new Fighter(this, {
      id: 'P1',
      name: 'CYAN STRIKER',
      x: 250,
      y: 356,
      color: 0x35f7ff,
      darkColor: 0x0e5364,
      sparkKey: 'spark-cyan',
      facing: 1,
      controls: {
        left: 'A',
        right: 'D',
        jump: 'W',
        guard: 'S',
        punch: 'F',
        kick: 'G',
        special: 'H'
      }
    });

    this.player2 = new Fighter(this, {
      id: 'P2',
      name: 'MAGENTA VIPER',
      x: 710,
      y: 356,
      color: 0xff2bd6,
      darkColor: 0x65104f,
      sparkKey: 'spark-magenta',
      facing: -1,
      controls: {
        left: 'LEFT',
        right: 'RIGHT',
        jump: 'UP',
        guard: 'DOWN',
        punch: 'K',
        kick: 'L',
        special: ';'
      }
    });
  }

  setupOnlineMode(data) {
    this.player1.setNetworkControlled(true);
    this.player2.setNetworkControlled(true);

    if (!this.socketClient) {
      this.showDisconnectOverlay('SERVER CONNECTION LOST');
      return;
    }

    this.hud.setOnlineInfo(this.roomCode, this.localPlayerId);
    this.hud.showRoundMessage('ONLINE FIGHT');

    if (data.initialState) {
      this.applyOnlineState(data.initialState);
    }

    this.onlineUnsubscribers = [
      this.socketClient.onGameState((snapshot) => this.applyOnlineState(snapshot)),
      this.socketClient.onMatchEnd((payload) => {
        this.finishOnlineRound(payload.winnerId, payload.reason, payload.snapshot);
      }),
      this.socketClient.onOpponentDisconnected(() => {
        this.handleOpponentDisconnected();
      })
    ];

    this.events.once('shutdown', () => this.cleanupOnlineMode());
  }

  updateOnline() {
    const localFighter = this.localPlayerId === 'P2' ? this.player2 : this.player1;
    this.socketClient?.sendInput(localFighter.getInputState());
    this.hud.update(this.timeLeft);
  }

  applyOnlineState(snapshot) {
    if (!snapshot?.fighters || this.roundEnded) {
      return;
    }

    this.timeLeft = snapshot.timeLeft ?? this.timeLeft;
    this.player1.applyServerState(snapshot.fighters.P1);
    this.player2.applyServerState(snapshot.fighters.P2);
    this.hud.update(this.timeLeft);
    this.showServerEvent(snapshot.lastEvent);
  }

  showServerEvent(event) {
    if (!event || event.id === this.lastServerEventId || event.kind !== 'hit') {
      return;
    }

    this.lastServerEventId = event.id;
    const defender = event.defenderId === 'P2' ? this.player2 : this.player1;
    const text = event.blocked ? `-${event.damage} GUARD` : `-${event.damage}`;
    this.combat.showFloatingText(defender.x, defender.y - 86, text, event.blocked ? 0xb8ff4f : 0xecf8ff);
    this.cameras.main.shake(event.type === 'special' ? 150 : 80, event.type === 'special' ? 0.007 : 0.004);
  }

  finishOnlineRound(winnerId, reason, snapshot) {
    if (snapshot) {
      this.applyOnlineState(snapshot);
    }

    if (this.roundEnded) {
      return;
    }

    this.roundEnded = true;
    this.player1.stop();
    this.player2.stop();

    const winner = winnerId === 'P1' ? this.player1 : winnerId === 'P2' ? this.player2 : null;
    this.hud.showPersistentMessage(winner ? `${winner.id} WINS` : 'DRAW');

    this.time.delayedCall(1350, () => {
      this.socketClient?.destroy();
      this.scene.start('GameOverScene', {
        mode: 'online',
        winnerId: winner?.id ?? 'DRAW',
        winnerName: winner?.name ?? 'DRAW',
        reason,
        p1Health: this.player1.health,
        p2Health: this.player2.health
      });
    });
  }

  handleOpponentDisconnected() {
    this.showDisconnectOverlay('OPPONENT DISCONNECTED');
  }

  showDisconnectOverlay(title) {
    if (this.disconnectOverlay) {
      return;
    }

    this.roundEnded = true;
    this.player1.stop();
    this.player2.stop();
    this.mobileControls?.reset();

    const group = this.add.container(0, 0).setDepth(1000);
    const bg = this.add.rectangle(480, 270, 960, 540, 0x050510, 0.94);
    const panel = this.add.rectangle(480, 270, 620, 260, 0x111733, 0.98)
      .setStrokeStyle(3, 0xffce3a, 0.95);
    const titleText = this.add.text(480, 218, title, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '34px',
      color: '#ffce3a',
      stroke: '#050510',
      strokeThickness: 5
    }).setOrigin(0.5);
    const bodyText = this.add.text(480, 268, 'The online match has ended.', {
      fontFamily: 'Arial, sans-serif',
      fontSize: '20px',
      color: '#ecf8ff'
    }).setOrigin(0.5);
    const backButton = this.createOverlayButton(480, 342, 'BACK TO ONLINE MENU', () => {
      this.socketClient?.destroy();
      this.scene.start('MenuScene');
    });

    group.add([bg, panel, titleText, bodyText, ...backButton]);
    this.disconnectOverlay = group;
  }

  cleanupOnlineMode() {
    this.onlineUnsubscribers.forEach((unsubscribe) => unsubscribe());
    this.onlineUnsubscribers = [];
  }

  createMobileControls() {
    this.mobileControls = new MobileControls(this, {
      onChange: (input) => this.handleMobileInput(input)
    });
    this.handleMobileInput(this.mobileControls.getInputState());
  }

  handleMobileInput(input) {
    const target = this.getMobileInputTarget();

    this.player1.setVirtualInput(null);
    this.player2.setVirtualInput(null);
    target.setVirtualInput(input);

    if (this.isOnline && !this.roundEnded) {
      this.socketClient?.sendInput(target.getInputState());
    }
  }

  getMobileInputTarget() {
    if (this.isOnline && this.localPlayerId === 'P2') {
      return this.player2;
    }

    return this.player1;
  }

  startLocalTimer() {
    this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.roundEnded) {
          return;
        }
        this.timeLeft = Math.max(0, this.timeLeft - 1);
        if (this.timeLeft === 0) {
          this.finishRound(this.getTimedWinner(), 'TIME UP');
        }
      }
    });
  }

  createWorld() {
    this.ground = this.add.rectangle(480, 484, 960, 36, 0x000000, 0);
    this.leftWall = this.add.rectangle(-10, 270, 20, 540, 0x000000, 0);
    this.rightWall = this.add.rectangle(970, 270, 20, 540, 0x000000, 0);

    this.physics.add.existing(this.ground, true);
    this.physics.add.existing(this.leftWall, true);
    this.physics.add.existing(this.rightWall, true);
  }

  registerFighterPhysics(fighter) {
    this.physics.add.collider(fighter.bodyObject, this.ground);
    this.physics.add.collider(fighter.bodyObject, this.leftWall);
    this.physics.add.collider(fighter.bodyObject, this.rightWall);
  }

  keepPlayersFacing() {
    if (this.player1.x < this.player2.x) {
      this.player1.setFacing(1);
      this.player2.setFacing(-1);
    } else {
      this.player1.setFacing(-1);
      this.player2.setFacing(1);
    }
  }

  getTimedWinner() {
    if (this.player1.health === this.player2.health) {
      return null;
    }

    return this.player1.health > this.player2.health ? this.player1 : this.player2;
  }

  finishRound(winner, reason) {
    this.roundEnded = true;
    this.player1.stop();
    this.player2.stop();
    this.hud.showRoundMessage(winner ? `${winner.id} WINS` : 'DRAW');

    this.time.delayedCall(1350, () => {
      this.scene.start('GameOverScene', {
        mode: 'local-dev',
        winnerId: winner?.id ?? 'DRAW',
        winnerName: winner?.name ?? 'DRAW',
        reason,
        p1Health: this.player1.health,
        p2Health: this.player2.health
      });
    });
  }

  createOverlayButton(x, y, label, onClick) {
    const rect = this.add.rectangle(x, y, 360, 62, 0x050510, 0.96)
      .setStrokeStyle(3, 0x35f7ff, 1)
      .setInteractive({ useHandCursor: true });
    const text = this.add.text(x, y, label, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '21px',
      color: '#ecf8ff',
      shadow: { color: '#ff2bd6', blur: 12, fill: true }
    }).setOrigin(0.5);

    rect.on('pointerdown', onClick);
    rect.on('pointerover', () => {
      rect.setStrokeStyle(3, 0xb8ff4f, 1);
      text.setColor('#b8ff4f');
    });
    rect.on('pointerout', () => {
      rect.setStrokeStyle(3, 0x35f7ff, 1);
      text.setColor('#ecf8ff');
    });

    return [rect, text];
  }

  drawArena() {
    const g = this.add.graphics();
    g.fillGradientStyle(0x050510, 0x050510, 0x121432, 0x171029, 1);
    g.fillRect(0, 0, 960, 540);

    g.lineStyle(2, 0x35f7ff, 0.16);
    for (let x = 0; x <= 960; x += 48) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 540);
      g.strokePath();
    }

    g.lineStyle(2, 0xff2bd6, 0.12);
    for (let y = 52; y <= 500; y += 52) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(960, y);
      g.strokePath();
    }

    g.fillStyle(0x0b0f24, 1);
    g.fillRect(0, 456, 960, 84);
    g.lineStyle(3, 0xb8ff4f, 0.55);
    g.beginPath();
    g.moveTo(0, 456);
    g.lineTo(960, 456);
    g.strokePath();

    g.lineStyle(1, 0x35f7ff, 0.2);
    for (let x = -120; x < 1080; x += 80) {
      g.beginPath();
      g.moveTo(x, 540);
      g.lineTo(x + 150, 456);
      g.strokePath();
    }
  }
}
