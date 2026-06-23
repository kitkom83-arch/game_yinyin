import Phaser from 'phaser';
import './styles.css';
import BootScene from './scenes/BootScene.js';
import LoginScene from './scenes/LoginScene.js';
import CharacterSelectScene from './scenes/CharacterSelectScene.js';
import StageSelectScene from './scenes/StageSelectScene.js';
import MatchmakingScene from './scenes/MatchmakingScene.js';
import MenuScene from './scenes/MenuScene.js';
import FightScene from './scenes/FightScene.js';
import GameOverScene from './scenes/GameOverScene.js';

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: document.getElementById('game')?.clientWidth ?? window.innerWidth,
  height: document.getElementById('game')?.clientHeight ?? window.innerHeight,
  backgroundColor: '#050711',
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { y: 1300 },
      debug: false
    }
  },
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: '100%',
    height: '100%'
  },
  pixelArt: true,
  scene: [BootScene, LoginScene, CharacterSelectScene, StageSelectScene, MatchmakingScene, MenuScene, FightScene, GameOverScene]
};

new Phaser.Game(config);
