import Phaser from 'phaser';
import Fighter from '../entities/Fighter.js';
import CombatSystem from '../systems/CombatSystem.js';
import Hud from '../ui/Hud.js';
import MobileControls from '../ui/MobileControls.js';
import { getCharacterById } from '../data/characters.js';
import { getStageById } from '../data/stages.js';
import { clampTextSize, getSafeArea, getViewport, isTinyLandscape } from '../ui/layout.js';

const ROUND_SECONDS = 99;
const SERVER_WIDTH = 960;
const SERVER_HEIGHT = 540;

export default class FightScene extends Phaser.Scene {
  constructor() {
    super('FightScene');
  }

  create(data = {}) {
    this.viewWidth = this.scale.width;
    this.viewHeight = this.scale.height;
    this.groundY = this.viewHeight * 0.72;
    this.timeLeft = ROUND_SECONDS;
    this.roundEnded = false;
    this.isOnline = data.mode === 'online';
    this.isDevLocal = data.mode === 'local-dev' || !this.isOnline;
    this.socketClient = data.socketClient ?? null;
    this.localPlayerId = data.playerId ?? this.socketClient?.playerId ?? 'P1';
    this.roomCode = data.roomCode ?? this.socketClient?.roomCode ?? null;
    this.finalStageId = data.finalStageId ?? data.initialState?.finalStageId ?? 'neon_rooftop';
    this.matchPlayers = data.players ?? data.initialState?.players ?? [];
    this.onlineUnsubscribers = [];
    this.lastServerEventId = 0;
    this.mobileControls = null;
    this.disconnectOverlay = null;
    this.ui = {};

    this.drawArena();
    this.createWorld();
    this.createFighters();

    this.combat = new CombatSystem(this, { authoritative: !this.isOnline });
    this.hud = new Hud(this, this.player1, this.player2, ROUND_SECONDS, {
      stageName: getStageById(this.finalStageId).name
    });
    this.createMobileControls();
    this.ui.warning = this.add.text(0, 0, 'Please widen the window or use landscape mobile.', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${clampTextSize(this, 10, 12, 16)}px`,
      color: '#ffce3a',
      stroke: '#050510',
      strokeThickness: 4,
      align: 'center',
      wordWrap: { width: 360 }
    }).setOrigin(0.5).setDepth(900).setVisible(false);

    this.resizeHandler = this.relayout.bind(this);
    this.scale.on('resize', this.resizeHandler, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.resizeHandler, this);
      this.cleanupOnlineMode();
    });

    this.relayout();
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
    const p1Profile = this.getMatchPlayer('P1');
    const p2Profile = this.getMatchPlayer('P2');
    const p1Character = getCharacterById(p1Profile.characterId);
    const p2Character = getCharacterById(p2Profile.characterId);

    this.player1 = new Fighter(this, {
      id: 'P1',
      name: p1Profile.nickname,
      x: this.viewWidth * 0.27,
      y: this.groundY - 52,
      color: p1Character.color,
      darkColor: p1Character.darkColor,
      sparkKey: p1Character.sparkKey,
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
      name: p2Profile.nickname,
      x: this.viewWidth * 0.73,
      y: this.groundY - 52,
      color: p2Character.color,
      darkColor: p2Character.darkColor,
      sparkKey: p2Character.sparkKey,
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

  relayout() {
    const viewport = getViewport(this);
    const previousWidth = this.viewWidth || viewport.width;
    const previousHeight = this.viewHeight || viewport.height;
    const safe = getSafeArea(this);
    const tiny = isTinyLandscape(this) || viewport.width < 720;

    this.viewWidth = viewport.width;
    this.viewHeight = viewport.height;
    this.groundY = this.viewHeight * 0.72;

    if (this.ground) {
      this.ground.setPosition(this.viewWidth / 2, this.groundY + 58);
      this.ground.setSize(this.viewWidth, 116);
      this.ground.body?.updateFromGameObject?.();
    }
    if (this.leftWall) {
      this.leftWall.setPosition(-10, this.viewHeight / 2);
      this.leftWall.setSize(20, this.viewHeight);
      this.leftWall.body?.updateFromGameObject?.();
    }
    if (this.rightWall) {
      this.rightWall.setPosition(this.viewWidth + 10, this.viewHeight / 2);
      this.rightWall.setSize(20, this.viewHeight);
      this.rightWall.body?.updateFromGameObject?.();
    }

    if (this.player1 && this.player2) {
      const scaleX = this.viewWidth / previousWidth;
      const scaleY = this.viewHeight / previousHeight;
      this.scaleFighter(this.player1, scaleX, scaleY);
      this.scaleFighter(this.player2, scaleX, scaleY);
    }

    this.drawArena();
    this.hud?.relayout?.();
    this.mobileControls?.relayout?.();

    if (this.ui.warning) {
      const tooNarrow = tiny && viewport.width < 760;
      this.ui.warning.setVisible(tooNarrow);
      this.ui.warning.setPosition(safe.centerX, safe.centerY);
      this.ui.warning.setFontSize(clampTextSize(this, 10, 12, 16));
      this.ui.warning.setWordWrapWidth(Math.min(safe.width * 0.86, 420));
    }

    if (this.disconnectOverlay) {
      this.layoutDisconnectOverlay();
    }
  }

  scaleFighter(fighter, scaleX, scaleY) {
    if (!fighter?.bodyObject) {
      return;
    }

    const nextX = Phaser.Math.Clamp(fighter.x * scaleX, 24, this.viewWidth - 24);
    const nextY = Phaser.Math.Clamp(fighter.y * scaleY, 24, this.viewHeight - 24);
    fighter.bodyObject.setPosition(nextX, nextY);
    fighter.physicsBody.reset(nextX, nextY);
    fighter.syncVisuals?.();
  }

  getMatchPlayer(playerId) {
    const fallback = playerId === 'P1'
      ? { nickname: 'P1', characterId: 'cyan_striker' }
      : { nickname: 'P2', characterId: 'magenta_viper' };
    return this.matchPlayers.find((player) => player.playerId === playerId) ?? fallback;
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
    this.player1.applyServerState(this.mapServerFighter(snapshot.fighters.P1));
    this.player2.applyServerState(this.mapServerFighter(snapshot.fighters.P2));
    this.hud.update(this.timeLeft);
    this.showServerEvent(snapshot.lastEvent);
  }

  mapServerFighter(state) {
    if (!state) {
      return state;
    }

    return {
      ...state,
      x: (state.x / SERVER_WIDTH) * this.viewWidth,
      y: (state.y / SERVER_HEIGHT) * this.viewHeight,
      vx: (state.vx / SERVER_WIDTH) * this.viewWidth,
      vy: (state.vy / SERVER_HEIGHT) * this.viewHeight
    };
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
      this.scene.start('GameOverScene', {
        mode: 'online',
        socketClient: this.socketClient,
        roomCode: this.roomCode,
        localPlayerId: this.localPlayerId,
        finalStageId: this.finalStageId,
        players: this.matchPlayers,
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

    const width = this.viewWidth;
    const height = this.viewHeight;
    const group = this.add.container(0, 0).setDepth(1000);
    const bg = this.add.rectangle(width / 2, height / 2, width, height, 0x050510, 0.94);
    const panel = this.add.rectangle(width / 2, height / 2, Math.min(width * 0.72, 620), Math.min(height * 0.54, 260), 0x111733, 0.98)
      .setStrokeStyle(3, 0xffce3a, 0.95);
    const titleText = this.add.text(width / 2, height * 0.42, title, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${Phaser.Math.Clamp(height * 0.07, 20, 34)}px`,
      color: '#ffce3a',
      stroke: '#050510',
      strokeThickness: 5
    }).setOrigin(0.5);
    const bodyText = this.add.text(width / 2, height * 0.5, 'The online match has ended.', {
      fontFamily: 'Arial, sans-serif',
      fontSize: `${Phaser.Math.Clamp(height * 0.04, 14, 20)}px`,
      color: '#ecf8ff'
    }).setOrigin(0.5);
    const backButton = this.createOverlayButton(width / 2, height * 0.64, 'BACK TO ONLINE MENU', () => {
      this.socketClient?.destroy();
      this.scene.start('MenuScene');
    });

    group.add([bg, panel, titleText, bodyText, ...backButton]);
    this.disconnectOverlay = group;
    this.layoutDisconnectOverlay();
  }

  layoutDisconnectOverlay() {
    if (!this.disconnectOverlay) {
      return;
    }

    const viewport = getViewport(this);
    const width = viewport.width;
    const height = viewport.height;
    const children = this.disconnectOverlay.list;
    const backButtonText = children[children.length - 1];
    const backButtonRect = children[children.length - 2];
    const titleText = children[children.length - 4];
    const bodyText = children[children.length - 3];
    const panel = children[children.length - 5];
    const bg = children[children.length - 6];

    bg.setPosition(width / 2, height / 2);
    bg.setSize(width, height);
    panel.setPosition(width / 2, height / 2);
    panel.setSize(Math.min(width * 0.72, 620), Math.min(height * 0.54, 260));
    titleText.setPosition(width / 2, height * 0.42);
    titleText.setFontSize(clampTextSize(this, 20, 28, 34));
    bodyText.setPosition(width / 2, height * 0.5);
    bodyText.setFontSize(clampTextSize(this, 14, 18, 20));
    backButtonRect.setPosition(width / 2, height * 0.64);
    backButtonRect.setSize(Math.min(width * 0.46, 360), Math.min(height * 0.13, 62));
    backButtonText.setPosition(width / 2, height * 0.64);
    backButtonText.setFontSize(clampTextSize(this, 13, 18, 21));
  }

  cleanupOnlineMode() {
    this.onlineUnsubscribers.forEach((unsubscribe) => unsubscribe());
    this.onlineUnsubscribers = [];
  }

  createMobileControls() {
    this.mobileControls = new MobileControls(this, {
      onChange: (input) => this.handleMobileInput(input),
      onStart: () => this.mobileControls?.reset(),
      onRoom: () => this.hud?.toggleInfo(),
      onBack: () => {
        this.socketClient?.destroy();
        this.scene.start('MenuScene');
      }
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
    this.ground = this.add.rectangle(this.viewWidth / 2, this.groundY + 58, this.viewWidth, 116, 0x000000, 0);
    this.leftWall = this.add.rectangle(-10, this.viewHeight / 2, 20, this.viewHeight, 0x000000, 0);
    this.rightWall = this.add.rectangle(this.viewWidth + 10, this.viewHeight / 2, 20, this.viewHeight, 0x000000, 0);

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
        finalStageId: this.finalStageId,
        players: this.matchPlayers,
        winnerId: winner?.id ?? 'DRAW',
        winnerName: winner?.name ?? 'DRAW',
        reason,
        p1Health: this.player1.health,
        p2Health: this.player2.health
      });
    });
  }

  createOverlayButton(x, y, label, onClick) {
    const rect = this.add.rectangle(x, y, Math.min(this.viewWidth * 0.46, 360), Math.min(this.viewHeight * 0.13, 62), 0x050510, 0.96)
      .setStrokeStyle(3, 0x35f7ff, 1)
      .setInteractive({ useHandCursor: true });
    const text = this.add.text(x, y, label, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${Phaser.Math.Clamp(this.viewHeight * 0.039, 13, 21)}px`,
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
    const width = this.viewWidth;
    const height = this.viewHeight;
    const groundY = this.groundY;
    const stage = getStageById(this.finalStageId);
    const colors = stage.colors;
    if (!this.arenaGraphics) {
      this.arenaGraphics = this.add.graphics();
    }
    const g = this.arenaGraphics;
    g.clear();
    g.fillGradientStyle(colors.top, colors.top, colors.bottom, colors.bottom, 1);
    g.fillRect(0, 0, width, height);

    g.lineStyle(2, colors.grid, 0.16);
    for (let x = 0; x <= width; x += Math.max(36, width / 20)) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, height);
      g.strokePath();
    }

    g.lineStyle(2, colors.accent, 0.12);
    for (let y = 44; y <= groundY + 30; y += Math.max(36, height / 10)) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(width, y);
      g.strokePath();
    }

    g.fillStyle(colors.floor, 1);
    g.fillRect(0, groundY, width, height - groundY);
    g.lineStyle(3, colors.accent, 0.55);
    g.beginPath();
    g.moveTo(0, groundY);
    g.lineTo(width, groundY);
    g.strokePath();

    g.lineStyle(1, colors.grid, 0.2);
    for (let x = -height * 0.22; x < width + height * 0.22; x += 80) {
      g.beginPath();
      g.moveTo(x, height);
      g.lineTo(x + height * 0.28, groundY);
      g.strokePath();
    }
  }
}
