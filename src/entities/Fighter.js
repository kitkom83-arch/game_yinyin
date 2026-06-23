import Phaser from 'phaser';

const MOVE_SPEED = 245;
const JUMP_SPEED = 610;
const MAX_HEALTH = 100;
const MAX_METER = 100;

export default class Fighter {
  constructor(scene, config) {
    this.scene = scene;
    this.id = config.id;
    this.name = config.name;
    this.color = config.color;
    this.darkColor = config.darkColor;
    this.sparkKey = config.sparkKey;
    this.health = MAX_HEALTH;
    this.meter = 0;
    this.facing = config.facing;
    this.isBlocking = false;
    this.hitStun = 0;
    this.attackLock = 0;
    this.invulnerable = 0;
    this.virtualInput = this.createEmptyInputState();
    this.previousInputState = this.createEmptyInputState();

    this.bodyObject = scene.add.rectangle(config.x, config.y, 48, 116, config.color, 1);
    this.bodyObject.setStrokeStyle(3, 0xecf8ff, 0.42);
    scene.physics.add.existing(this.bodyObject);

    this.physicsBody.setSize(48, 116);
    this.physicsBody.setOffset(0, 0);
    this.physicsBody.setDragX(1800);
    this.physicsBody.setMaxVelocity(360, 900);

    this.aura = scene.add.rectangle(config.x, config.y, 62, 132, config.color, 0.14)
      .setStrokeStyle(2, config.color, 0.45);
    this.faceLine = scene.add.rectangle(config.x + this.facing * 16, config.y - 20, 8, 66, 0xecf8ff, 0.88);
    this.guardShield = scene.add.rectangle(config.x + this.facing * 42, config.y, 16, 116, 0xb8ff4f, 0)
      .setStrokeStyle(2, 0xb8ff4f, 0);

    this.networkControlled = false;
    this.input = config.controls ? this.createInput(config.controls) : null;
    scene.registerFighterPhysics(this);
  }

  get x() {
    return this.bodyObject.x;
  }

  get y() {
    return this.bodyObject.y;
  }

  get physicsBody() {
    return this.bodyObject.body;
  }

  update(dt, opponent, combat) {
    if (this.networkControlled) {
      this.syncVisuals();
      return;
    }

    this.hitStun = Math.max(0, this.hitStun - dt);
    this.attackLock = Math.max(0, this.attackLock - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    const inputState = this.getInputState();

    if (this.hitStun > 0) {
      this.isBlocking = false;
      this.previousInputState = { ...inputState };
      this.syncVisuals();
      return;
    }

    const previousInput = this.previousInputState;

    const direction = Number(inputState.right) - Number(inputState.left);
    this.isBlocking = inputState.block && this.onGround() && this.attackLock <= 0;

    if (this.attackLock <= 0 && !this.isBlocking) {
      this.physicsBody.setVelocityX(direction * MOVE_SPEED);
    } else if (this.isBlocking) {
      this.physicsBody.setVelocityX(0);
    }

    if (inputState.jump && !previousInput.jump && this.onGround() && !this.isBlocking) {
      this.physicsBody.setVelocityY(-JUMP_SPEED);
    }

    if (inputState.punch && !previousInput.punch) {
      combat.tryAttack(this, opponent, 'punch');
    }

    if (inputState.kick && !previousInput.kick) {
      combat.tryAttack(this, opponent, 'kick');
    }

    if (inputState.special && !previousInput.special) {
      combat.tryAttack(this, opponent, 'special');
    }

    this.previousInputState = { ...inputState };
    this.syncVisuals();
  }

  setFacing(facing) {
    this.facing = facing;
    this.syncVisuals();
  }

  onGround() {
    return this.physicsBody.blocked.down || this.physicsBody.touching.down;
  }

  canAct() {
    return this.hitStun <= 0 && this.attackLock <= 0;
  }

  spendMeter(amount) {
    if (this.meter < amount) {
      return false;
    }

    this.meter = Math.max(0, this.meter - amount);
    return true;
  }

  gainMeter(amount) {
    this.meter = Phaser.Math.Clamp(this.meter + amount, 0, MAX_METER);
  }

  receiveHit({ damage, knockback, stun, blocked }) {
    this.health = Phaser.Math.Clamp(this.health - damage, 0, MAX_HEALTH);
    this.hitStun = blocked ? Math.min(stun, 0.12) : stun;
    this.invulnerable = 0.1;
    this.physicsBody.setVelocityX(knockback.x);
    this.physicsBody.setVelocityY(knockback.y);

    const flashColor = blocked ? 0xb8ff4f : 0xffffff;
    this.bodyObject.setFillStyle(flashColor, 1);
    this.scene.time.delayedCall(90, () => {
      this.bodyObject.setFillStyle(this.color, 1);
    });
  }

  startAttack(lockTime) {
    this.attackLock = lockTime;
    this.isBlocking = false;
  }

  stop() {
    this.physicsBody.setVelocity(0, 0);
    this.isBlocking = false;
  }

  setNetworkControlled(enabled) {
    this.networkControlled = enabled;
    this.physicsBody.moves = !enabled;
    this.physicsBody.setAllowGravity(!enabled);
    this.physicsBody.setVelocity(0, 0);
  }

  setVirtualInput(input) {
    this.virtualInput = input ? { ...this.createEmptyInputState(), ...input } : this.createEmptyInputState();
  }

  getInputState() {
    const keyboardState = this.getKeyboardInputState();
    return {
      left: keyboardState.left || this.virtualInput.left,
      right: keyboardState.right || this.virtualInput.right,
      jump: keyboardState.jump || this.virtualInput.jump,
      punch: keyboardState.punch || this.virtualInput.punch,
      kick: keyboardState.kick || this.virtualInput.kick,
      block: keyboardState.block || this.virtualInput.block,
      special: keyboardState.special || this.virtualInput.special
    };
  }

  getKeyboardInputState() {
    if (!this.input) {
      return this.createEmptyInputState();
    }

    return {
      left: this.input.left.isDown,
      right: this.input.right.isDown,
      jump: this.input.jump.isDown,
      punch: this.input.punch.isDown,
      kick: this.input.kick.isDown,
      block: this.input.guard.isDown,
      special: this.input.special.isDown
    };
  }

  applyServerState(state) {
    if (!state) {
      return;
    }

    this.health = Phaser.Math.Clamp(state.health ?? this.health, 0, MAX_HEALTH);
    this.name = state.name ?? this.name;
    this.meter = Phaser.Math.Clamp(state.meter ?? this.meter, 0, MAX_METER);
    this.facing = state.facing === -1 ? -1 : 1;
    this.isBlocking = Boolean(state.isBlocking);
    this.hitStun = state.hitStun ?? 0;
    this.attackLock = state.attackLock ?? 0;
    this.invulnerable = state.invulnerable ?? 0;

    const x = state.x ?? this.x;
    const y = state.y ?? this.y;
    this.bodyObject.setPosition(x, y);
    this.physicsBody.reset(x, y);
    this.physicsBody.setVelocity(state.vx ?? 0, state.vy ?? 0);
    this.syncVisuals();
  }

  syncVisuals() {
    this.aura.setPosition(this.x, this.y);
    this.aura.setAlpha(this.isBlocking ? 0.28 : 0.12);
    this.faceLine.setPosition(this.x + this.facing * 17, this.y - 17);
    this.guardShield.setPosition(this.x + this.facing * 43, this.y);
    this.guardShield.setAlpha(this.isBlocking ? 0.72 : 0);
    this.guardShield.setStrokeStyle(2, 0xb8ff4f, this.isBlocking ? 0.9 : 0);
  }

  createInput(controls) {
    const keyboard = this.scene.input.keyboard;

    return {
      left: keyboard.addKey(controls.left),
      right: keyboard.addKey(controls.right),
      jump: keyboard.addKey(controls.jump),
      guard: keyboard.addKey(controls.guard),
      punch: keyboard.addKey(controls.punch),
      kick: keyboard.addKey(controls.kick),
      special: keyboard.addKey(controls.special === ';' ? 186 : controls.special)
    };
  }

  createEmptyInputState() {
    return {
      left: false,
      right: false,
      jump: false,
      punch: false,
      kick: false,
      block: false,
      special: false
    };
  }
}
