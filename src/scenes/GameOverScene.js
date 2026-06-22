import Phaser from 'phaser';

export default class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOverScene');
  }

  create(data = {}) {
    this.data = data;
    this.drawBackground();

    const title = data.winnerId === 'DRAW' ? 'DRAW' : `${data.winnerId} WINS`;
    this.add.text(480, 98, 'GAME OVER', {
      fontFamily: 'Arial Black, Impact, sans-serif',
      fontSize: '54px',
      color: '#ecf8ff',
      stroke: '#35f7ff',
      strokeThickness: 4,
      shadow: { color: '#ff2bd6', blur: 18, fill: true }
    }).setOrigin(0.5);

    this.add.text(480, 170, title, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '42px',
      color: data.winnerId === 'P2' ? '#ff8bea' : '#b8ff4f',
      stroke: '#050510',
      strokeThickness: 5
    }).setOrigin(0.5);

    this.add.text(480, 222, data.reason ?? 'ROUND END', {
      fontSize: '20px',
      color: '#35f7ff'
    }).setOrigin(0.5);

    this.add.text(480, 270, `P1 HP ${data.p1Health ?? 0}  |  P2 HP ${data.p2Health ?? 0}`, {
      fontSize: '22px',
      color: '#ecf8ff'
    }).setOrigin(0.5);

    const rematchButton = this.createButton(480, 352, 'REMATCH');
    rematchButton.on('pointerdown', () => this.rematch());

    const backButton = this.createButton(480, 432, 'BACK TO ONLINE MENU', 340, 60, 20, 0x35f7ff);
    backButton.on('pointerdown', () => this.scene.start('MenuScene'));
  }

  rematch() {
    if (this.data.mode === 'local-dev') {
      this.scene.start('FightScene', { mode: 'local-dev' });
      return;
    }

    this.scene.start('MenuScene');
  }

  drawBackground() {
    const g = this.add.graphics();
    g.fillStyle(0x050510, 1);
    g.fillRect(0, 0, 960, 540);
    g.lineStyle(3, 0xff2bd6, 0.18);
    for (let i = 0; i < 11; i += 1) {
      g.strokeRect(160 + i * 14, 68 + i * 10, 640 - i * 28, 408 - i * 20);
    }
  }

  createButton(x, y, label, width = 278, height = 64, fontSize = 25, accent = 0xff2bd6) {
    const rect = this.add.rectangle(x, y, width, height, 0x111733, 0.96)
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

    return rect;
  }
}
