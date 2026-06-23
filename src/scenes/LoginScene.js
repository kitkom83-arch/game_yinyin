import Phaser from 'phaser';
import { loadProfile, saveProfile } from '../profile.js';
import {
  centerX,
  clampTextSize,
  clamp,
  getSafeArea,
  getViewport,
  isPortrait,
  isTinyLandscape
} from '../ui/layout.js';

export default class LoginScene extends Phaser.Scene {
  constructor() {
    super('LoginScene');
  }

  create() {
    this.profile = loadProfile();
    this.nameValue = this.profile.nickname || '';
    this.nameFocused = true;
    this.ui = {};

    this.buildScene();
    this.relayout();

    this.resizeHandler = this.relayout.bind(this);
    this.scale.on('resize', this.resizeHandler, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.resizeHandler, this);
      this.input.keyboard.off('keydown', this.inputHandler);
    });

    this.inputHandler = (event) => this.handleNameInput(event);
    this.input.keyboard.on('keydown', this.inputHandler);
  }

  buildScene() {
    this.ui.background = this.add.graphics();
    this.ui.logo = this.add.text(0, 0, 'NEON CLASH', titleStyle(this)).setOrigin(0.5);
    this.ui.subtitle = this.add.text(0, 0, 'แตะ Enter Fullscreen ก่อนเล่น หรือ Add to Home Screen เพื่อเล่นเต็มจอ', {
      fontFamily: 'Arial, sans-serif',
      fontSize: `${clampTextSize(this, 11, 16, 18)}px`,
      color: '#ecf8ff',
      align: 'center',
      wordWrap: { width: 480 }
    }).setOrigin(0.5);
    this.ui.fullscreenButton = createButton(this, 0, 0, 'ENTER FULLSCREEN', () => this.enterFullscreen(), {
      width: 260,
      height: 50,
      accent: 0xb8ff4f
    });

    this.ui.nicknameLabel = this.add.text(0, 0, 'NICKNAME', labelStyle(this, '#35f7ff')).setOrigin(0.5);
    this.ui.nicknamePanel = this.add.rectangle(0, 0, 360, 56, 0x050510, 0.94)
      .setStrokeStyle(3, 0xb8ff4f, 0.95)
      .setInteractive({ useHandCursor: true });
    this.ui.nicknameText = this.add.text(0, 0, this.nameValue || 'PLAYER', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: `${clampTextSize(this, 17, 26, 28)}px`,
      color: '#ecf8ff'
    }).setOrigin(0.5).setAlpha(this.nameValue ? 1 : 0.42);
    this.ui.nextButton = createButton(this, 0, 0, 'NEXT', () => this.goNext(), {
      width: 180,
      height: 48,
      accent: 0x35f7ff
    });
    this.ui.status = this.add.text(0, 0, '', labelStyle(this, '#ffce3a')).setOrigin(0.5);

    this.ui.nicknamePanel.on('pointerdown', () => this.focusName());
  }

  relayout() {
    const viewport = getViewport(this);
    const safe = getSafeArea(this);
    const tiny = isTinyLandscape(this) || viewport.width < 620;
    const portrait = isPortrait(this);

    this.drawBackground();

    const logoSize = clampTextSize(this, 32, portrait ? 48 : 58, 66);
    const subtitleSize = clampTextSize(this, 11, 15, 18);
    const buttonWidth = clamp(Math.min(safe.width * (portrait ? 0.62 : 0.38), portrait ? 280 : 320), 200, portrait ? 280 : 340);
    const buttonHeight = clamp(Math.round(viewport.height * (portrait ? 0.08 : 0.09)), 40, 54);
    const inputWidth = clamp(Math.min(safe.width * (portrait ? 0.7 : 0.46), 420), tiny ? 250 : 280, 420);
    const inputHeight = clamp(Math.round(viewport.height * (portrait ? 0.085 : 0.09)), 44, 58);
    const titleY = safe.top + clamp(Math.round(viewport.height * 0.06), 30, 76);
    const subtitleY = titleY + logoSize * 0.72 + 18;
    const fullscreenY = subtitleY + subtitleSize * 1.9 + 28;
    const fieldLabelY = fullscreenY + buttonHeight + 36;
    const inputY = fieldLabelY + 34;
    const buttonY = inputY + inputHeight + 36;
    const statusY = safe.bottom - 12;

    this.ui.logo.setPosition(centerX(this), titleY);
    this.ui.logo.setFontSize(logoSize);
    this.ui.subtitle.setPosition(centerX(this), subtitleY);
    this.ui.subtitle.setFontSize(subtitleSize);
    this.ui.subtitle.setWordWrapWidth(Math.min(safe.width * 0.9, 520));

    layoutButton(this.ui.fullscreenButton, centerX(this), fullscreenY, buttonWidth, buttonHeight, clampTextSize(this, 13, 18, 22));

    this.ui.nicknameLabel.setPosition(centerX(this), fieldLabelY);
    this.ui.nicknameLabel.setFontSize(clampTextSize(this, 10, 14, 16));

    this.ui.nicknamePanel.setPosition(centerX(this), inputY);
    this.ui.nicknamePanel.setSize(inputWidth, inputHeight);
    this.ui.nicknameText.setPosition(centerX(this), inputY);
    this.ui.nicknameText.setFontSize(clampTextSize(this, 15, 24, 28));

    layoutButton(this.ui.nextButton, centerX(this), buttonY, buttonWidth * 0.72, buttonHeight, clampTextSize(this, 13, 16, 20));

    this.ui.status.setPosition(centerX(this), statusY);
    this.ui.status.setFontSize(clampTextSize(this, 10, 14, 16));
    this.ui.status.setWordWrapWidth(Math.min(safe.width * 0.86, 520));
    this.ui.status.setVisible(true);
  }

  focusName() {
    this.nameFocused = true;
    this.ui.nicknamePanel.setStrokeStyle(3, 0xb8ff4f, 0.95);
  }

  handleNameInput(event) {
    if (!this.nameFocused && event.key !== 'Enter') {
      return;
    }

    if (event.key === 'Backspace') {
      this.nameValue = this.nameValue.slice(0, -1);
      this.updateName();
      return;
    }

    if (event.key === 'Enter') {
      this.goNext();
      return;
    }

    const key = String(event.key ?? '');
    if (/^[a-zA-Z0-9 _-]$/.test(key) && this.nameValue.length < 18) {
      this.nameValue += key;
      this.updateName();
    }
  }

  updateName() {
    this.ui.nicknameText.setText(this.nameValue || 'PLAYER');
    this.ui.nicknameText.setAlpha(this.nameValue ? 1 : 0.42);
  }

  goNext() {
    const nickname = this.nameValue.trim();
    if (!nickname) {
      this.focusName();
      this.ui.status.setText('Enter a nickname first.');
      return;
    }

    const profile = saveProfile({ ...this.profile, nickname });
    this.scene.start('CharacterSelectScene', { profile });
  }

  async enterFullscreen() {
    try {
      if (!this.scale.isFullscreen) {
        this.scale.startFullscreen();
      }
      this.ui.status.setText('Fullscreen ready.');
    } catch (_error) {
      try {
        await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
        this.ui.status.setText('Fullscreen ready.');
      } catch (_fallbackError) {
        this.ui.status.setText('Fullscreen unavailable on this browser.');
      }
    }
  }

  drawBackground() {
    const viewport = getViewport(this);
    const g = this.ui.background;
    g.clear();
    g.fillStyle(0x050510, 1);
    g.fillRect(0, 0, viewport.width, viewport.height);

    const gridStep = Math.max(68, Math.round(viewport.width / 14));
    for (let x = -viewport.height * 0.2; x < viewport.width + viewport.height * 0.2; x += gridStep) {
      g.lineStyle(1, 0x35f7ff, 0.12);
      g.beginPath();
      g.moveTo(x, viewport.height);
      g.lineTo(x + viewport.height * 0.56, 0);
      g.strokePath();
    }
  }
}

export function createButton(scene, x, y, label, onClick, options = {}) {
  const width = options.width ?? 220;
  const height = options.height ?? 50;
  const accent = options.accent ?? 0x35f7ff;
  const hover = options.hover ?? 0xb8ff4f;
  const fontSize = options.fontSize ?? clampTextSize(scene, 14, 18, 22);

  const rect = scene.add.rectangle(x, y, width, height, 0x111733, 0.96)
    .setStrokeStyle(3, accent, 1)
    .setInteractive({ useHandCursor: true });
  const text = scene.add.text(x, y, label, {
    fontFamily: 'Arial Black, sans-serif',
    fontSize: `${fontSize}px`,
    color: '#ecf8ff',
    align: 'center',
    shadow: { color: '#ff2bd6', blur: 12, fill: true }
  }).setOrigin(0.5);

  rect.on('pointerdown', onClick);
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

export function titleStyle(source) {
  const size = typeof source === 'number' ? source : clampTextSize(source, 34, 56, 66);
  return {
    fontFamily: 'Arial Black, Impact, sans-serif',
    fontSize: `${size}px`,
    color: '#ecf8ff',
    stroke: '#ff2bd6',
    strokeThickness: 4,
    shadow: { color: '#35f7ff', blur: 18, fill: true },
    align: 'center'
  };
}

export function labelStyle(source, color = '#ecf8ff') {
  const size = typeof source === 'number' ? source : clampTextSize(source, 10, 14, 16);
  return {
    fontFamily: 'Arial Black, sans-serif',
    fontSize: `${size}px`,
    color,
    align: 'center'
  };
}

function layoutButton(buttonTuple, x, y, width, height, fontSize) {
  const [rect, text] = buttonTuple;
  rect.setPosition(x, y);
  rect.setSize(width, height);
  text.setPosition(x, y);
  text.setFontSize(fontSize);
}
