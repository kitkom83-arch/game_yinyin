import Phaser from 'phaser';
import { clampTextSize, getViewport } from './layout.js';

export default class Hud {
  constructor(scene, player1, player2, roundSeconds, options = {}) {
    this.scene = scene;
    this.player1 = player1;
    this.player2 = player2;
    this.viewport = getViewport(scene);
    this.infoVisible = false;
    this.onlineInfo = '';
    this.stageName = options.stageName ?? '';

    this.chrome = scene.add.graphics();
    this.p1Health = this.createBar(0, 0, 1, 1, 0x35f7ff);
    this.p2Health = this.createBar(0, 0, 1, 1, 0xff2bd6, true);
    this.p1Meter = this.createBar(0, 0, 1, 1, 0xb8ff4f);
    this.p2Meter = this.createBar(0, 0, 1, 1, 0xb8ff4f, true);

    this.timerText = scene.add.text(0, 0, String(roundSeconds), timerStyle(this)).setOrigin(0.5);

    this.onlineText = scene.add.text(0, 0, '', onlineStyle(this)).setOrigin(0.5).setAlpha(0);

    this.stageText = scene.add.text(0, 0, this.stageName, stageStyle(this)).setOrigin(0.5).setAlpha(0.86);

    this.p1Label = scene.add.text(0, 0, `P1  ${player1.name}`, labelStyle(this, '#35f7ff'));

    this.p2Label = scene.add.text(0, 0, `${player2.name}  P2`, labelStyle(this, '#ff8bea')).setOrigin(1, 0);

    this.p1MeterText = scene.add.text(0, 0, 'SPECIAL', meterLabelStyle(this, '#b8ff4f'));

    this.p2MeterText = scene.add.text(0, 0, 'SPECIAL', meterLabelStyle(this, '#b8ff4f')).setOrigin(1, 0);

    this.message = scene.add.text(0, 0, '', messageStyle(this)).setOrigin(0.5).setAlpha(0);

    this.relayout();
  }

  update(timeLeft) {
    this.updateBar(this.p1Health, this.player1.health / 100);
    this.updateBar(this.p2Health, this.player2.health / 100);
    this.updateBar(this.p1Meter, this.player1.meter / 100);
    this.updateBar(this.p2Meter, this.player2.meter / 100);
    this.timerText.setText(String(timeLeft).padStart(2, '0'));
    this.p1MeterText.setText(this.player1.meter >= 100 ? 'SPECIAL READY' : 'SPECIAL');
    this.p2MeterText.setText(this.player2.meter >= 100 ? 'SPECIAL READY' : 'SPECIAL');
    this.p1Label.setText(`P1  ${this.player1.name}`);
    this.p2Label.setText(`${this.player2.name}  P2`);
  }

  relayout() {
    this.viewport = getViewport(this.scene);
    const width = this.viewport.width;
    const height = this.viewport.height;
    this.margin = Math.max(10, Math.min(18, width * 0.018));
    this.barWidth = Phaser.Math.Clamp(width * 0.27, 130, 230);
    this.healthHeight = Phaser.Math.Clamp(height * 0.034, 10, 16);
    this.meterWidth = Phaser.Math.Clamp(width * 0.16, 88, 140);

    this.drawChrome();
    this.layoutBar(this.p1Health, this.margin, this.margin + 16, this.barWidth, this.healthHeight);
    this.layoutBar(this.p2Health, width - this.margin, this.margin + 16, this.barWidth, this.healthHeight, true);
    this.layoutBar(this.p1Meter, this.margin, this.margin + 36, this.meterWidth, 7);
    this.layoutBar(this.p2Meter, width - this.margin, this.margin + 36, this.meterWidth, 7, true);

    this.timerText.setPosition(width / 2, this.margin + 20);
    this.timerText.setFontSize(clampTextSize(this.scene, 24, 34, 40));
    this.onlineText.setPosition(width / 2, this.margin + 52);
    this.onlineText.setFontSize(clampTextSize(this.scene, 8, 10, 11));
    this.stageText.setPosition(width / 2, this.margin + 38);
    this.stageText.setFontSize(clampTextSize(this.scene, 8, 10, 11));

    this.p1Label.setPosition(this.margin, this.margin);
    this.p1Label.setFontSize(clampTextSize(this.scene, 9, 11, 13));
    this.p2Label.setPosition(width - this.margin, this.margin);
    this.p2Label.setFontSize(clampTextSize(this.scene, 9, 11, 13));

    this.p1MeterText.setPosition(this.margin, this.margin + 46);
    this.p1MeterText.setFontSize(clampTextSize(this.scene, 8, 9, 10));
    this.p2MeterText.setPosition(width - this.margin, this.margin + 46);
    this.p2MeterText.setFontSize(clampTextSize(this.scene, 8, 9, 10));

    this.message.setPosition(width / 2, height * 0.32);
    this.message.setFontSize(clampTextSize(this.scene, 34, 48, 58));
  }

  showRoundMessage(text) {
    this.scene.tweens.killTweensOf(this.message);
    this.message.setColor('#ecf8ff');
    this.message.setText(text).setAlpha(1).setScale(0.86);
    this.scene.tweens.add({
      targets: this.message,
      scale: 1.04,
      alpha: 0,
      delay: 420,
      duration: 780,
      ease: 'Quad.easeIn'
    });
  }

  showPersistentMessage(text, color = '#ecf8ff') {
    this.scene.tweens.killTweensOf(this.message);
    this.message.setColor(color);
    this.message.setText(text).setAlpha(1).setScale(0.96);
  }

  setOnlineInfo(roomCode, playerId) {
    this.onlineInfo = `ROOM ${roomCode} | YOU ARE ${playerId}`;
    this.onlineText.setText(this.infoVisible ? this.onlineInfo : '');
    const isP1 = playerId === 'P1';
    this.p1Label.setText(`${isP1 ? 'YOU' : 'P1'}  ${this.player1.name}`);
    this.p2Label.setText(`${this.player2.name}  ${playerId === 'P2' ? 'YOU' : 'P2'}`);
  }

  toggleInfo() {
    this.infoVisible = !this.infoVisible;
    this.onlineText.setText(this.infoVisible ? this.onlineInfo : '');
    this.onlineText.setAlpha(this.infoVisible ? 0.9 : 0);
  }

  drawChrome() {
    const g = this.chrome;
    const width = this.viewport.width;
    const height = this.viewport.height;
    const panelHeight = Phaser.Math.Clamp(height * 0.11, 42, 58);
    const panelWidth = this.barWidth + 20;
    g.clear();
    g.fillStyle(0x050510, 0.72);
    g.fillRect(this.margin - 6, this.margin - 4, panelWidth, panelHeight);
    g.fillRect(width - this.margin - panelWidth + 6, this.margin - 4, panelWidth, panelHeight);
    g.lineStyle(2, 0x35f7ff, 0.36);
    g.strokeRect(this.margin - 6, this.margin - 4, panelWidth, panelHeight);
    g.lineStyle(2, 0xff2bd6, 0.36);
    g.strokeRect(width - this.margin - panelWidth + 6, this.margin - 4, panelWidth, panelHeight);
  }

  createBar(x, y, width, height, color, reverse = false) {
    const bg = this.scene.add.rectangle(x, y, width, height, 0x15172e, 1)
      .setOrigin(reverse ? 1 : 0, 0)
      .setStrokeStyle(2, 0xecf8ff, 0.2);
    const fill = this.scene.add.rectangle(x, y, width, height, color, 1)
      .setOrigin(reverse ? 1 : 0, 0);
    return { bg, fill, width, height, reverse };
  }

  updateBar(bar, ratio) {
    const width = Phaser.Math.Clamp(ratio, 0, 1) * bar.width;
    bar.fill.setSize(Math.max(0.001, width), bar.height);
  }

  layoutBar(bar, x, y, width, height, reverse = false) {
    bar.width = width;
    bar.height = height;
    bar.reverse = reverse;
    bar.bg.setPosition(x, y);
    bar.bg.setSize(width, height);
    bar.bg.setOrigin(reverse ? 1 : 0, 0);
    bar.fill.setPosition(x, y);
    bar.fill.setSize(width, height);
    bar.fill.setOrigin(reverse ? 1 : 0, 0);
  }
}

function timerStyle(source) {
  return {
    fontFamily: 'Arial Black, sans-serif',
    fontSize: `${clampTextSize(source.scene, 24, 34, 40)}px`,
    color: '#ecf8ff',
    stroke: '#050510',
    strokeThickness: 4,
    shadow: { color: '#35f7ff', blur: 10, fill: true }
  };
}

function onlineStyle(source) {
  return {
    fontFamily: 'Arial Black, sans-serif',
    fontSize: `${clampTextSize(source.scene, 8, 10, 11)}px`,
    color: '#b8ff4f',
    stroke: '#050510',
    strokeThickness: 4
  };
}

function stageStyle(source) {
  return {
    fontFamily: 'Arial Black, sans-serif',
    fontSize: `${clampTextSize(source.scene, 8, 10, 11)}px`,
    color: '#ffce3a',
    stroke: '#050510',
    strokeThickness: 3
  };
}

function labelStyle(source, color) {
  return {
    fontFamily: 'Arial Black, sans-serif',
    fontSize: `${clampTextSize(source.scene, 9, 11, 13)}px`,
    color,
    stroke: '#050510',
    strokeThickness: 3
  };
}

function meterLabelStyle(source, color) {
  return {
    fontSize: `${clampTextSize(source.scene, 8, 9, 10)}px`,
    color,
    stroke: '#050510',
    strokeThickness: 3
  };
}

function messageStyle(source) {
  return {
    fontFamily: 'Arial Black, Impact, sans-serif',
    fontSize: `${clampTextSize(source.scene, 34, 48, 58)}px`,
    color: '#ecf8ff',
    stroke: '#ff2bd6',
    strokeThickness: 4,
    shadow: { color: '#35f7ff', blur: 18, fill: true }
  };
}
