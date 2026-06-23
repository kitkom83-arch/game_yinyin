import Phaser from 'phaser';
import { RANDOM_STAGE_ID, STAGES } from '../data/stages.js';
import { loadProfile, saveProfile } from '../profile.js';
import { clampTextSize, getSafeArea, getViewport, isTinyLandscape } from '../ui/layout.js';
import { createButton, labelStyle, titleStyle } from './NameEntryScene.js';

export default class StageSelectScene extends Phaser.Scene {
  constructor() {
    super('StageSelectScene');
  }

  create(data = {}) {
    this.profile = data.profile ?? loadProfile();
    this.selectedStageId = this.profile.selectedStageId ?? RANDOM_STAGE_ID;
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
    this.ui.title = this.add.text(0, 0, 'SELECT STAGE', titleStyle(this)).setOrigin(0.5);
    this.ui.subtitle = this.add.text(0, 0, `${this.profile.nickname} / ${this.profile.characterId}`, labelStyle(this, '#b8ff4f')).setOrigin(0.5);
    this.ui.stageHint = this.add.text(0, 0, '', labelStyle(this, '#ffce3a')).setOrigin(0.5);

    this.cards = STAGES.map((stage) => this.createCard(stage));
    this.ui.randomButton = createButton(this, 0, 0, 'RANDOM STAGE', () => this.selectStage(RANDOM_STAGE_ID), {
      width: 230,
      accent: 0xffce3a
    });
    this.ui.backButton = createButton(this, 0, 0, 'BACK', () => this.scene.start('CharacterSelectScene', { profile: this.profile }), {
      width: 160,
      accent: 0x35f7ff
    });
    this.ui.nextButton = createButton(this, 0, 0, 'NEXT', () => this.goNext(), {
      width: 160,
      accent: 0xb8ff4f
    });
  }

  createCard(stage) {
    const container = this.add.container(0, 0);
    const panel = this.add.rectangle(0, 0, 160, 118, 0x111733, 0.94).setStrokeStyle(3, stage.colors.accent, 0.84).setOrigin(0.5);
    const preview = this.add.rectangle(0, -12, 84, 52, stage.colors.top, 1).setStrokeStyle(1, stage.colors.grid, 0.4).setOrigin(0.5);
    const label = this.add.text(0, 38, stage.name.toUpperCase(), labelStyle(this, '#ecf8ff')).setOrigin(0.5);
    container.add([panel, preview, label]);
    panel.setInteractive({ useHandCursor: true });
    panel.on('pointerdown', () => this.selectStage(stage.id));

    return { stage, container, panel, preview, label };
  }

  relayout() {
    const viewport = getViewport(this);
    const safe = getSafeArea(this);
    const tiny = isTinyLandscape(this) || viewport.width < 640;
    const cols = viewport.width >= 860 ? 4 : 2;
    const rows = Math.ceil(this.cards.length / cols);
    const titleSize = clampTextSize(this, 32, viewport.height > viewport.width ? 42 : 56, 64);
    const subtitleSize = clampTextSize(this, 10, 14, 16);
    const hintSize = clampTextSize(this, 10, 13, 15);
    const titleY = safe.top + Math.max(18, Math.round(viewport.height * 0.05));
    const subtitleY = titleY + titleSize * 0.82 + 16;
    const gridTop = subtitleY + subtitleSize * 2.5 + 18;
    const gridBottom = safe.bottom - (tiny ? 120 : 132);
    const gridHeight = Math.max(150, gridBottom - gridTop);
    const gapX = tiny ? 10 : 16;
    const gapY = tiny ? 10 : 16;
    const cardW = Math.floor(Math.min((safe.width - gapX * (cols - 1)) / cols, tiny ? 180 : 198));
    const cardH = Math.floor(Math.min((gridHeight - gapY * (rows - 1)) / rows, tiny ? 128 : 150));
    const totalW = cardW * cols + gapX * (cols - 1);
    const totalH = cardH * rows + gapY * (rows - 1);
    const startX = safe.centerX - totalW / 2 + cardW / 2;
    const startY = Math.max(gridTop, safe.centerY - totalH / 2);

    this.drawBackground();
    this.ui.title.setPosition(safe.centerX, titleY);
    this.ui.title.setFontSize(titleSize);
    this.ui.subtitle.setPosition(safe.centerX, subtitleY);
    this.ui.subtitle.setFontSize(subtitleSize);
    this.ui.subtitle.setWordWrapWidth(Math.min(safe.width * 0.92, 560));

    this.cards.forEach((card, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      card.container.setPosition(x, y);
      card.panel.setSize(cardW, cardH);
      card.preview.setSize(cardW * 0.72, cardH * 0.38);
      card.preview.setPosition(0, -cardH * 0.15);
      card.label.setPosition(0, cardH * 0.3);
      card.label.setFontSize(clampTextSize(this, 11, 13, 16));
      card.container.setAlpha(this.selectedStageId === RANDOM_STAGE_ID || card.stage.id === this.selectedStageId ? 1 : 0.58);
    });

    this.ui.stageHint.setPosition(safe.centerX, gridBottom - 12);
    this.ui.stageHint.setFontSize(hintSize);
    this.ui.stageHint.setText(this.selectedStageId === RANDOM_STAGE_ID ? 'SERVER WILL PICK FROM ALL STAGES' : getSelectedStageName(this.selectedStageId));
    this.ui.stageHint.setWordWrapWidth(Math.min(safe.width * 0.88, 560));

    const btnY = safe.bottom - (tiny ? 48 : 56);
    const btnGap = Math.min(18, safe.width * 0.04);
    const btnWidth = Math.min(Math.max(150, safe.width * 0.18), 200);
    const btnHeight = clampTextSize(this, 13, 16, 20) + 26;
    const stack = safe.width < 520;
    const randomWidth = Math.min(Math.max(200, safe.width * 0.28), 260);

    if (stack) {
      layoutButton(this.ui.randomButton, safe.centerX, btnY - 42, Math.min(randomWidth, safe.width * 0.72), btnHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.backButton, safe.centerX, btnY + 10, Math.min(btnWidth * 1.1, safe.width * 0.66), btnHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.nextButton, safe.centerX, btnY + 62, Math.min(btnWidth * 1.1, safe.width * 0.66), btnHeight, clampTextSize(this, 12, 15, 18));
    } else {
      layoutButton(this.ui.randomButton, safe.centerX, btnY - 36, randomWidth, btnHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.backButton, safe.centerX - btnWidth - btnGap / 2, btnY, btnWidth, btnHeight, clampTextSize(this, 12, 15, 18));
      layoutButton(this.ui.nextButton, safe.centerX + btnWidth + btnGap / 2, btnY, btnWidth, btnHeight, clampTextSize(this, 12, 15, 18));
    }
  }

  selectStage(stageId) {
    this.selectedStageId = stageId;
    this.profile = saveProfile({ ...this.profile, selectedStageId: stageId });
    this.relayout();
  }

  goNext() {
    const profile = saveProfile({ ...this.profile, selectedStageId: this.selectedStageId });
    this.scene.start('MatchmakingScene', { profile });
  }

  drawBackground() {
    const viewport = getViewport(this);
    const g = this.ui.background;
    g.clear();
    g.fillGradientStyle(0x050510, 0x050510, 0x121432, 0x171029, 1);
    g.fillRect(0, 0, viewport.width, viewport.height);
  }
}

function getSelectedStageName(stageId) {
  return STAGES.find((stage) => stage.id === stageId)?.name ?? 'Random Stage';
}

function layoutButton(buttonTuple, x, y, width, height, fontSize) {
  const [rect, text] = buttonTuple;
  rect.setPosition(x, y);
  rect.setSize(width, height);
  text.setPosition(x, y);
  text.setFontSize(fontSize);
}
