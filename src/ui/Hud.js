import Phaser from 'phaser';

export default class Hud {
  constructor(scene, player1, player2, roundSeconds) {
    this.scene = scene;
    this.player1 = player1;
    this.player2 = player2;

    this.drawChrome();
    this.p1Health = this.createBar(28, 34, 292, 20, 0x35f7ff);
    this.p2Health = this.createBar(932, 34, 292, 20, 0xff2bd6, true);
    this.p1Meter = this.createBar(28, 62, 178, 10, 0xb8ff4f);
    this.p2Meter = this.createBar(932, 62, 178, 10, 0xb8ff4f, true);

    this.timerText = scene.add.text(480, 40, String(roundSeconds), {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '40px',
      color: '#ecf8ff',
      stroke: '#050510',
      strokeThickness: 5,
      shadow: { color: '#35f7ff', blur: 10, fill: true }
    }).setOrigin(0.5);

    this.onlineText = scene.add.text(480, 82, '', {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '12px',
      color: '#b8ff4f',
      stroke: '#050510',
      strokeThickness: 4
    }).setOrigin(0.5);

    this.p1Label = scene.add.text(28, 12, `P1  ${player1.name}`, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '15px',
      color: '#35f7ff',
      stroke: '#050510',
      strokeThickness: 3
    });

    this.p2Label = scene.add.text(932, 12, `${player2.name}  P2`, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '15px',
      color: '#ff8bea',
      stroke: '#050510',
      strokeThickness: 3
    }).setOrigin(1, 0);

    this.p1MeterText = scene.add.text(28, 76, 'SPECIAL', {
      fontSize: '11px',
      color: '#b8ff4f',
      stroke: '#050510',
      strokeThickness: 3
    });

    this.p2MeterText = scene.add.text(932, 76, 'SPECIAL', {
      fontSize: '11px',
      color: '#b8ff4f',
      stroke: '#050510',
      strokeThickness: 3
    }).setOrigin(1, 0);

    this.message = scene.add.text(480, 176, '', {
      fontFamily: 'Arial Black, Impact, sans-serif',
      fontSize: '52px',
      color: '#ecf8ff',
      stroke: '#ff2bd6',
      strokeThickness: 4,
      shadow: { color: '#35f7ff', blur: 18, fill: true }
    }).setOrigin(0.5).setAlpha(0);
  }

  update(timeLeft) {
    this.updateBar(this.p1Health, this.player1.health / 100);
    this.updateBar(this.p2Health, this.player2.health / 100);
    this.updateBar(this.p1Meter, this.player1.meter / 100);
    this.updateBar(this.p2Meter, this.player2.meter / 100);
    this.timerText.setText(String(timeLeft).padStart(2, '0'));
    this.p1MeterText.setText(this.player1.meter >= 100 ? 'SPECIAL READY' : 'SPECIAL');
    this.p2MeterText.setText(this.player2.meter >= 100 ? 'SPECIAL READY' : 'SPECIAL');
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
    this.onlineText.setText(`ROOM ${roomCode} | YOU ARE ${playerId}`);
    const isP1 = playerId === 'P1';
    this.p1Label.setText(`${isP1 ? 'YOU' : 'P1'}  ${this.player1.name}`);
    this.p2Label.setText(`${this.player2.name}  ${playerId === 'P2' ? 'YOU' : 'P2'}`);
  }

  drawChrome() {
    const g = this.scene.add.graphics();
    g.fillStyle(0x050510, 0.72);
    g.fillRect(18, 12, 330, 82);
    g.fillRect(612, 12, 330, 82);
    g.lineStyle(2, 0x35f7ff, 0.36);
    g.strokeRect(18, 12, 330, 82);
    g.lineStyle(2, 0xff2bd6, 0.36);
    g.strokeRect(612, 12, 330, 82);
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
}
