import Phaser from 'phaser';

export default class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene');
  }

  create() {
    this.createPixelTexture('spark-cyan', '#35f7ff');
    this.createPixelTexture('spark-magenta', '#ff2bd6');
    this.createPixelTexture('spark-lime', '#b8ff4f');
    this.scene.start('LoginScene');
  }

  createPixelTexture(key, color) {
    if (this.textures.exists(key)) {
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 8;
    canvas.height = 8;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 6;
    ctx.fillRect(1, 1, 6, 6);
    this.textures.addCanvas(key, canvas);
  }
}
