import Phaser from 'phaser';
import { getStageById } from '../data/stages.js';
import { loadProfile } from '../profile.js';
import { clampTextSize, getSafeArea, getViewport, isTinyLandscape } from '../ui/layout.js';

export default class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOverScene');
  }

  create(data = {}) {
    this.data = data;
    this.ui = {};

    this.buildScene();
    this.relayout();

    this.resizeHandler = this.relayout.bind(this);
    this.scale.on('resize', this.resizeHandler, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.resizeHandler, this);
    });
  }

  buildScene() {
    this.ui.background = this.add.graphics();
    this.ui.title = this.add.text(0, 0, 'GAME OVER', {
      fontFamily: 'Arial Black, Impact, sans-serif',
      fontSize: `${clampTextSize(this, 34, 54, 68)}px`,
      color: '#ecf8ff',
      stroke: '#35f7ff',
      strokeThickness: 4,
      shadow: { color: '#ff2bd6', blur: 18, fill: true },
      align: 'center'
    }).setOrigin(0.5);
    this.ui.result = this.add.text(0, 0, '', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${clampTextSize(this, 26, 40, 44)}px`,
      color: '#b8ff4f',
      stroke: '#050510',
      strokeThickness: 5,
      align: 'center'
    }).setOrigin(0.5);
    this.ui.reason = this.add.text(0, 0, '', {
      fontSize: `${clampTextSize(this, 13, 18, 20)}px`,
      color: '#35f7ff',
      align: 'center'
    }).setOrigin(0.5);
    this.ui.score = this.add.text(0, 0, '', {
      fontSize: `${clampTextSize(this, 13, 18, 22)}px`,
      color: '#ecf8ff',
      align: 'center'
    }).setOrigin(0.5);
    this.ui.stage = this.add.text(0, 0, '', {
      fontSize: `${clampTextSize(this, 10, 14, 16)}px`,
      color: '#ffce3a',
      align: 'center'
    }).setOrigin(0.5);
    this.ui.rematchButton = this.createButton(0, 0, 'REMATCH', 280, 56, clampTextSize(this, 13, 18, 21), 0xff2bd6);
    this.ui.backButton = this.createButton(0, 0, 'BACK TO STAGE SELECT', 340, 56, clampTextSize(this, 12, 16, 20), 0x35f7ff);
    this.ui.status = this.add.text(0, 0, '', {
      fontSize: `${clampTextSize(this, 9, 12, 14)}px`,
      color: '#ffce3a',
      align: 'center'
    }).setOrigin(0.5);

    this.ui.rematchButton.on('pointerdown', () => this.rematch());
    this.ui.backButton.on('pointerdown', () => this.backToStageSelect());
  }

  relayout() {
    const viewport = getViewport(this);
    const safe = getSafeArea(this);
    const tiny = isTinyLandscape(this) || viewport.width < 680;
    const titleY = safe.top + Math.max(18, Math.round(viewport.height * 0.05));
    const centerY = safe.centerY;
    const lineGap = tiny ? 28 : 32;
    const buttonHeight = clampTextSize(this, 13, 16, 20) + 26;
    const buttonWidth = Math.min(Math.max(180, safe.width * (tiny ? 0.44 : 0.28)), tiny ? 260 : 340);
    const buttonGap = Math.min(18, safe.width * 0.04);

    this.drawBackground();
    this.ui.title.setPosition(safe.centerX, titleY);
    this.ui.title.setFontSize(clampTextSize(this, 34, 54, 68));
    this.ui.result.setPosition(safe.centerX, centerY - lineGap * 2);
    this.ui.reason.setPosition(safe.centerX, centerY - lineGap * 0.8);
    this.ui.score.setPosition(safe.centerX, centerY + lineGap * 0.4);
    this.ui.stage.setPosition(safe.centerX, centerY + lineGap * 1.4);

    this.ui.result.setFontSize(clampTextSize(this, 26, 40, 44));
    this.ui.reason.setFontSize(clampTextSize(this, 13, 18, 20));
    this.ui.score.setFontSize(clampTextSize(this, 13, 18, 22));
    this.ui.stage.setFontSize(clampTextSize(this, 10, 14, 16));
    this.ui.result.setText(getResultText(this.data.winnerId));
    this.ui.reason.setText(this.data.reason ?? 'ROUND END');
    this.ui.score.setText(`P1 HP ${this.data.p1Health ?? 0}  |  P2 HP ${this.data.p2Health ?? 0}`);
    this.ui.stage.setText(`STAGE  ${getStageById(this.data.finalStageId).name}`);

    if (tiny) {
      layoutButton(this.ui.rematchButton, safe.centerX, safe.bottom - 106, Math.min(buttonWidth, safe.width * 0.74), buttonHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.backButton, safe.centerX, safe.bottom - 46, Math.min(buttonWidth * 1.12, safe.width * 0.78), buttonHeight, clampTextSize(this, 12, 15, 18));
    } else {
      layoutButton(this.ui.rematchButton, safe.centerX, safe.bottom - 106, buttonWidth, buttonHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.backButton, safe.centerX, safe.bottom - 46, Math.min(buttonWidth * 1.2, 340), buttonHeight, clampTextSize(this, 12, 15, 18));
    }

    this.ui.status.setPosition(safe.centerX, safe.bottom - 10);
    this.ui.status.setFontSize(clampTextSize(this, 9, 12, 14));
    this.ui.status.setWordWrapWidth(Math.min(safe.width * 0.9, 520));
  }

  async rematch() {
    if (this.data.mode === 'local-dev') {
      this.scene.start('FightScene', {
        mode: 'local-dev',
        finalStageId: this.data.finalStageId,
        players: this.data.players
      });
      return;
    }

    try {
      this.ui.status.setText('Waiting for opponent rematch...');
      const unsubscribe = this.data.socketClient?.onMatchStart((payload) => {
        unsubscribe?.();
        this.scene.start('FightScene', {
          mode: 'online',
          socketClient: this.data.socketClient,
          roomCode: payload.roomCode ?? this.data.roomCode,
          playerId: payload.playerId ?? this.data.localPlayerId,
          initialState: payload.snapshot,
          finalStageId: payload.finalStageId ?? this.data.finalStageId,
          players: payload.players ?? this.data.players
        });
      });
      await this.data.socketClient?.requestRematch(this.data.roomCode);
    } catch (error) {
      this.ui.status.setText(`Rematch unavailable: ${error?.message ?? error}`);
    }
  }

  backToStageSelect() {
    const localProfile = this.data.players?.find((player) => player.playerId === this.data.localPlayerId)
      ?? this.data.players?.[0]
      ?? loadProfile();
    this.data.socketClient?.leaveRoom();
    this.data.socketClient?.destroy();
    this.scene.start('StageSelectScene', { profile: localProfile });
  }

  drawBackground() {
    const viewport = getViewport(this);
    const g = this.ui.background;
    g.clear();
    g.fillStyle(0x050510, 1);
    g.fillRect(0, 0, viewport.width, viewport.height);
    g.lineStyle(3, 0xff2bd6, 0.18);
    for (let i = 0; i < 11; i += 1) {
      g.strokeRect(viewport.width * 0.16 + i * 14, viewport.height * 0.13 + i * 10, viewport.width * 0.68 - i * 28, viewport.height * 0.74 - i * 20);
    }
  }

  createButton(x, y, label, width = 278, height = 64, fontSize = 25, accent = 0xff2bd6) {
    const rect = this.add.rectangle(x, y, Math.min(width, 340), Math.min(height, 64), 0x111733, 0.96)
      .setStrokeStyle(3, accent, 1)
      .setInteractive({ useHandCursor: true });
    const text = this.add.text(x, y, label, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${fontSize}px`,
      color: '#ecf8ff',
      shadow: { color: '#35f7ff', blur: 12, fill: true }
    }).setOrigin(0.5);

    rect.on('pointerover', () => {
      rect.setStrokeStyle(3, 0xb8ff4f, 1);
      text.setColor('#b8ff4f');
    });
    rect.on('pointerout', () => {
      rect.setStrokeStyle(3, accent, 1);
      text.setColor('#ecf8ff');
    });

    rect.buttonText = text;
    return rect;
  }
}

function layoutButton(rect, x, y, width, height, fontSize) {
  rect.setPosition(x, y);
  rect.setSize(width, height);
  rect.buttonText?.setPosition(x, y);
  rect.buttonText?.setFontSize(fontSize);
}

function getResultText(winnerId) {
  return winnerId === 'DRAW' ? 'DRAW' : `${winnerId} WINS`;
}
