import Phaser from 'phaser';
import { getCharacterById } from '../data/characters.js';
import { getStageById, RANDOM_STAGE_ID } from '../data/stages.js';
import { loadProfile } from '../profile.js';
import SocketClient from '../network/SocketClient.js';
import { clampTextSize, getSafeArea, getViewport, isTinyLandscape } from '../ui/layout.js';
import { createButton, labelStyle, titleStyle } from './NameEntryScene.js';

export default class MatchmakingScene extends Phaser.Scene {
  constructor() {
    super('MatchmakingScene');
  }

  create(data = {}) {
    this.profile = data.profile ?? loadProfile();
    this.onlineClient = null;
    this.onlineTransfer = false;
    this.unsubscribers = [];
    this.ui = {};

    this.character = getCharacterById(this.profile.characterId);
    this.stageName = this.profile.selectedStageId === RANDOM_STAGE_ID ? 'Random Stage' : getStageById(this.profile.selectedStageId).name;

    this.buildScene();
    this.relayout();

    this.resizeHandler = this.relayout.bind(this);
    this.scale.on('resize', this.resizeHandler, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.resizeHandler, this);
      this.cleanup();
    });
  }

  buildScene() {
    this.ui.background = this.add.graphics();
    this.ui.title = this.add.text(0, 0, 'MATCHMAKING', titleStyle(this)).setOrigin(0.5);
    this.ui.player = this.add.text(0, 0, `PLAYER  ${this.profile.nickname}`, labelStyle(this, '#ecf8ff')).setOrigin(0.5);
    this.ui.fighter = this.add.text(0, 0, `FIGHTER  ${this.character.name}`, labelStyle(this, '#35f7ff')).setOrigin(0.5);
    this.ui.stage = this.add.text(0, 0, `STAGE  ${this.stageName}`, labelStyle(this, '#b8ff4f')).setOrigin(0.5);
    this.ui.findButton = createButton(this, 0, 0, 'FIND MATCH', () => this.findMatch(), {
      width: 240,
      accent: 0xb8ff4f
    });
    this.ui.backButton = createButton(this, 0, 0, 'BACK TO STAGE SELECT', () => this.backToStageSelect(), {
      width: 300,
      accent: 0xff2bd6
    });
    this.ui.status = this.add.text(0, 0, 'Ready.', labelStyle(this, '#ffce3a')).setOrigin(0.5);
    this.ui.warning = this.add.text(0, 0, 'Please widen the window or use landscape mobile.', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${clampTextSize(this, 10, 12, 15)}px`,
      color: '#ffce3a',
      align: 'center',
      wordWrap: { width: 420 }
    }).setOrigin(0.5).setVisible(false);
  }

  relayout() {
    const viewport = getViewport(this);
    const safe = getSafeArea(this);
    const tiny = isTinyLandscape(this) || viewport.width < 680;
    const titleSize = clampTextSize(this, 32, viewport.height > viewport.width ? 42 : 56, 64);
    const lineSize = clampTextSize(this, 11, 14, 16);
    const titleY = safe.top + Math.max(18, Math.round(viewport.height * 0.05));
    const stackGap = tiny ? 34 : 28;
    const centerY = safe.centerY;
    const buttonTop = centerY + (tiny ? 44 : 32);
    const buttonHeight = clampTextSize(this, 13, 16, 20) + 26;
    const buttonWidth = Math.min(Math.max(190, safe.width * (tiny ? 0.48 : 0.3)), tiny ? 280 : 320);
    const buttonGap = Math.min(18, safe.width * 0.04);

    this.drawBackground();
    this.ui.title.setPosition(safe.centerX, titleY);
    this.ui.title.setFontSize(titleSize);
    this.ui.player.setPosition(safe.centerX, centerY - stackGap * 1.5);
    this.ui.fighter.setPosition(safe.centerX, centerY - stackGap * 0.5);
    this.ui.stage.setPosition(safe.centerX, centerY + stackGap * 0.5);
    this.ui.player.setFontSize(lineSize);
    this.ui.fighter.setFontSize(lineSize);
    this.ui.stage.setFontSize(lineSize);
    this.ui.status.setPosition(safe.centerX, safe.bottom - 14);
    this.ui.status.setFontSize(clampTextSize(this, 10, 13, 15));
    this.ui.status.setWordWrapWidth(Math.min(safe.width * 0.86, 520));

    if (tiny) {
      layoutButton(this.ui.findButton, safe.centerX, buttonTop - 12, Math.min(buttonWidth, safe.width * 0.68), buttonHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.backButton, safe.centerX, buttonTop + 42, Math.min(buttonWidth * 1.08, safe.width * 0.74), buttonHeight, clampTextSize(this, 12, 15, 18));
      this.ui.warning.setVisible(true);
      this.ui.warning.setPosition(safe.centerX, centerY + 106);
      this.ui.warning.setFontSize(clampTextSize(this, 10, 12, 15));
      this.ui.warning.setWordWrapWidth(Math.min(safe.width * 0.84, 420));
    } else {
      layoutButton(this.ui.findButton, safe.centerX, buttonTop, buttonWidth, buttonHeight, clampTextSize(this, 12, 16, 20));
      layoutButton(this.ui.backButton, safe.centerX, buttonTop + buttonHeight + buttonGap, Math.min(buttonWidth * 1.2, 320), buttonHeight, clampTextSize(this, 12, 16, 20));
      this.ui.warning.setVisible(false);
    }
  }

  async findMatch() {
    try {
      const client = this.getOnlineClient();
      this.ui.status.setText('Finding an opponent...');
      await client.findMatch(this.profile);
      this.ui.status.setText('Waiting for another player...');
    } catch (error) {
      this.ui.status.setText(`Matchmaking error: ${error?.message ?? error}`);
    }
  }

  getOnlineClient() {
    if (this.onlineClient) {
      return this.onlineClient;
    }
    const client = new SocketClient();
    this.onlineClient = client;
    this.unsubscribers = [
      client.onMatchStart((payload) => this.startOnlineMatch(payload)),
      client.onConnectionError((error) => this.ui.status.setText(`Server unavailable: ${error?.message ?? error}`))
    ];
    return client;
  }

  startOnlineMatch(payload) {
    const client = this.onlineClient;
    this.onlineTransfer = true;
    this.onlineClient = null;
    this.scene.start('FightScene', {
      mode: 'online',
      socketClient: client,
      roomCode: payload.roomCode ?? client.roomCode,
      playerId: payload.playerId ?? client.playerId,
      initialState: payload.snapshot,
      finalStageId: payload.finalStageId,
      players: payload.players
    });
  }

  backToStageSelect() {
    this.onlineClient?.leaveRoom();
    this.scene.start('StageSelectScene', { profile: this.profile });
  }

  cleanup() {
    this.unsubscribers.forEach((unsubscribe) => unsubscribe());
    if (this.onlineClient && !this.onlineTransfer) {
      this.onlineClient.destroy();
    }
  }

  drawBackground() {
    const viewport = getViewport(this);
    const g = this.ui.background;
    g.clear();
    g.fillGradientStyle(0x050510, 0x050510, 0x111733, 0x171029, 1);
    g.fillRect(0, 0, viewport.width, viewport.height);
  }
}

function layoutButton(buttonTuple, x, y, width, height, fontSize) {
  const [rect, text] = buttonTuple;
  rect.setPosition(x, y);
  rect.setSize(width, height);
  text.setPosition(x, y);
  text.setFontSize(fontSize);
}
