import Phaser from 'phaser';
import { CHARACTERS } from '../data/characters.js';
import { loadProfile, saveProfile } from '../profile.js';
import { clampTextSize, getSafeArea, getViewport, isTinyLandscape } from '../ui/layout.js';
import { createButton, labelStyle, titleStyle } from './NameEntryScene.js';

export default class CharacterSelectScene extends Phaser.Scene {
  constructor() {
    super('CharacterSelectScene');
  }

  create(data = {}) {
    this.profile = data.profile ?? loadProfile();
    this.selectedCharacterId = this.profile.characterId ?? CHARACTERS[0].id;
    this.cards = [];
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
    this.ui.title = this.add.text(0, 0, 'SELECT FIGHTER', titleStyle(this)).setOrigin(0.5);
    this.ui.subtitle = this.add.text(0, 0, this.profile.nickname, labelStyle(this, '#b8ff4f')).setOrigin(0.5);

    this.cards = CHARACTERS.map((character) => this.createCard(character));
    this.ui.backButton = createButton(this, 0, 0, 'BACK', () => this.scene.start('LoginScene'), {
      width: 150,
      accent: 0x35f7ff
    });
    this.ui.nextButton = createButton(this, 0, 0, 'NEXT', () => this.goNext(), {
      width: 150,
      accent: 0xb8ff4f
    });
  }

  createCard(character) {
    const container = this.add.container(0, 0);
    const panel = this.add.rectangle(0, 0, 160, 128, 0x111733, 0.94).setStrokeStyle(3, character.color, 0.8).setOrigin(0.5);
    const preview = this.add.rectangle(0, -12, 56, 46, character.color, 1).setStrokeStyle(2, 0xecf8ff, 0.42).setOrigin(0.5);
    const name = this.add.text(0, 42, character.name.toUpperCase(), labelStyle(this, '#ecf8ff')).setOrigin(0.5);
    container.add([panel, preview, name]);
    panel.setInteractive({ useHandCursor: true });
    panel.on('pointerdown', () => {
      this.selectedCharacterId = character.id;
      this.refreshCards();
    });

    return { character, container, panel, preview, name };
  }

  relayout() {
    const viewport = getViewport(this);
    const safe = getSafeArea(this);
    const tiny = isTinyLandscape(this) || viewport.width < 620;
    const cols = viewport.width >= 860 ? 4 : 2;
    const rows = Math.ceil(this.cards.length / cols);
    const titleSize = clampTextSize(this, 32, viewport.height > viewport.width ? 42 : 56, 64);
    const subtitleSize = clampTextSize(this, 10, 14, 16);
    const headerTop = safe.top + Math.max(18, Math.round(viewport.height * 0.05));
    const titleY = headerTop;
    const subtitleY = titleY + titleSize * 0.82 + 16;
    const gridTop = subtitleY + subtitleSize * 2.5 + 18;
    const gridBottom = safe.bottom - (tiny ? 104 : 116);
    const gridHeight = Math.max(150, gridBottom - gridTop);
    const gapX = clamp(tiny ? 10 : 16, 10, 20);
    const gapY = clamp(tiny ? 10 : 18, 10, 22);
    const cardW = Math.floor(Math.min((safe.width - gapX * (cols - 1)) / cols, tiny ? 180 : 198));
    const cardH = Math.floor(Math.min((gridHeight - gapY * (rows - 1)) / rows, tiny ? 132 : 152));
    const totalW = cardW * cols + gapX * (cols - 1);
    const totalH = cardH * rows + gapY * (rows - 1);
    const startX = safe.centerX - totalW / 2 + cardW / 2;
    const startY = Math.max(gridTop, safe.centerY - totalH / 2);

    this.drawBackground();
    this.ui.title.setPosition(safe.centerX, titleY);
    this.ui.title.setFontSize(titleSize);
    this.ui.subtitle.setPosition(safe.centerX, subtitleY);
    this.ui.subtitle.setFontSize(subtitleSize);

    this.cards.forEach((card, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      card.container.setPosition(x, y);
      card.panel.setSize(cardW, cardH);
      card.panel.setStrokeStyle(3, card.character.color, 0.8);
      card.preview.setSize(cardW * 0.34, cardH * 0.4);
      card.preview.setPosition(0, -cardH * 0.14);
      card.name.setPosition(0, cardH * 0.3);
      card.name.setFontSize(clampTextSize(this, 11, 14, 16));
      card.container.setAlpha(card.character.id === this.selectedCharacterId ? 1 : 0.68);
    });

    const btnY = safe.bottom - (tiny ? 46 : 54);
    const btnWidth = Math.min(Math.max(150, safe.width * (tiny ? 0.26 : 0.18)), 200);
    const btnHeight = clampTextSize(this, 13, 16, 20) + 26;
    const btnGap = Math.min(18, safe.width * 0.04);
    const stack = safe.width < 520;

    if (stack) {
      layoutButton(this.ui.backButton, safe.centerX, btnY - 34, Math.min(btnWidth * 1.1, safe.width * 0.66), btnHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.nextButton, safe.centerX, btnY + 18, Math.min(btnWidth * 1.1, safe.width * 0.66), btnHeight, clampTextSize(this, 12, 15, 18));
    } else {
      layoutButton(this.ui.backButton, safe.centerX - btnWidth / 2 - btnGap / 2, btnY, btnWidth, btnHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.nextButton, safe.centerX + btnWidth / 2 + btnGap / 2, btnY, btnWidth, btnHeight, clampTextSize(this, 12, 15, 18));
    }
  }

  refreshCards() {
    this.cards.forEach((card) => {
      card.container.setAlpha(card.character.id === this.selectedCharacterId ? 1 : 0.68);
    });
  }

  goNext() {
    const profile = saveProfile({ ...this.profile, characterId: this.selectedCharacterId });
    this.scene.start('StageSelectScene', { profile });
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

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
