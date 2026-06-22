import Phaser from 'phaser';

const ATTACKS = {
  punch: {
    damage: 8,
    range: 72,
    vertical: 76,
    lock: 0.22,
    stun: 0.16,
    knockbackX: 210,
    knockbackY: -80,
    meterGain: 12,
    color: 0x35f7ff,
    width: 58,
    height: 30,
    guardFactor: 0.25
  },
  kick: {
    damage: 13,
    range: 92,
    vertical: 86,
    lock: 0.34,
    stun: 0.22,
    knockbackX: 290,
    knockbackY: -120,
    meterGain: 16,
    color: 0xffce3a,
    width: 76,
    height: 34,
    guardFactor: 0.35
  },
  special: {
    damage: 28,
    range: 154,
    vertical: 112,
    lock: 0.58,
    stun: 0.34,
    knockbackX: 510,
    knockbackY: -210,
    meterGain: 0,
    color: 0xb8ff4f,
    width: 132,
    height: 48,
    guardFactor: 0.48,
    meterCost: 100
  }
};

export default class CombatSystem {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.activeEffects = [];
    this.authoritative = options.authoritative ?? true;
  }

  update(delta) {
    this.activeEffects = this.activeEffects.filter((effect) => !effect.destroyed);
  }

  tryAttack(attacker, defender, type) {
    // Online matches render server snapshots only; local mode keeps the original damage path.
    if (!this.authoritative) {
      return false;
    }

    const attack = ATTACKS[type];
    if (!attack || !attacker.canAct()) {
      return false;
    }

    if (type === 'special' && !attacker.spendMeter(attack.meterCost)) {
      this.showFloatingText(attacker.x, attacker.y - 88, 'METER EMPTY', 0xffce3a);
      return false;
    }

    attacker.startAttack(attack.lock);
    this.spawnAttackEffect(attacker, attack, type);

    const hit = this.isInRange(attacker, defender, attack);
    if (!hit || defender.invulnerable > 0) {
      attacker.gainMeter(type === 'special' ? 0 : 4);
      return false;
    }

    const blocked = this.isBlocked(attacker, defender);
    const damage = blocked ? Math.ceil(attack.damage * attack.guardFactor) : attack.damage;
    const knockbackScale = blocked ? 0.42 : 1;

    defender.receiveHit({
      damage,
      stun: attack.stun,
      blocked,
      knockback: {
        x: attacker.facing * attack.knockbackX * knockbackScale,
        y: attack.knockbackY * knockbackScale
      }
    });

    attacker.gainMeter(attack.meterGain);
    defender.gainMeter(blocked ? 8 : 4);
    this.spawnImpact(defender, attack, blocked);
    this.showFloatingText(defender.x, defender.y - 86, blocked ? `-${damage} GUARD` : `-${damage}`, blocked ? 0xb8ff4f : 0xecf8ff);
    this.scene.cameras.main.shake(type === 'special' ? 150 : 80, type === 'special' ? 0.007 : 0.004);
    return true;
  }

  isInRange(attacker, defender, attack) {
    const horizontal = defender.x - attacker.x;
    const sameDirection = Math.sign(horizontal) === attacker.facing || Math.abs(horizontal) < 8;
    return sameDirection
      && Math.abs(horizontal) <= attack.range
      && Math.abs(defender.y - attacker.y) <= attack.vertical;
  }

  isBlocked(attacker, defender) {
    const defenderFacingAttacker = Math.sign(attacker.x - defender.x) === defender.facing;
    return defender.isBlocking && defenderFacingAttacker;
  }

  spawnAttackEffect(attacker, attack, type) {
    const x = attacker.x + attacker.facing * (attack.range * 0.55);
    const y = attacker.y - (type === 'kick' ? 2 : 22);
    const effect = this.scene.add.rectangle(x, y, attack.width, attack.height, attack.color, type === 'special' ? 0.38 : 0.32)
      .setStrokeStyle(2, attack.color, 0.85);

    effect.setScale(0.2, 0.7);
    this.activeEffects.push(effect);
    this.scene.tweens.add({
      targets: effect,
      scaleX: 1,
      alpha: 0,
      duration: type === 'special' ? 260 : 150,
      ease: 'Quad.easeOut',
      onComplete: () => effect.destroy()
    });
  }

  spawnImpact(defender, attack, blocked) {
    const emitter = this.scene.add.particles(defender.x, defender.y - 25, blocked ? 'spark-lime' : defender.sparkKey, {
      lifespan: 260,
      speed: { min: 120, max: blocked ? 240 : 360 },
      angle: { min: 190, max: 340 },
      gravityY: 700,
      quantity: blocked ? 9 : 16,
      scale: { start: blocked ? 0.7 : 0.9, end: 0 },
      blendMode: 'ADD',
      emitting: false
    });

    emitter.explode(blocked ? 12 : 20);
    this.scene.time.delayedCall(320, () => emitter.destroy());
  }

  showFloatingText(x, y, text, color) {
    const label = this.scene.add.text(x, y, text, {
      fontFamily: 'Arial Black, sans-serif',
      fontSize: '16px',
      color: Phaser.Display.Color.IntegerToColor(color).rgba,
      stroke: '#050510',
      strokeThickness: 4
    }).setOrigin(0.5);

    this.scene.tweens.add({
      targets: label,
      y: y - 38,
      alpha: 0,
      duration: 650,
      ease: 'Sine.easeOut',
      onComplete: () => label.destroy()
    });
  }
}
