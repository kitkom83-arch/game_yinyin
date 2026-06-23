const ACTIONS = ['left', 'right', 'jump', 'block', 'punch', 'kick', 'special'];

const BUTTONS = [
  { action: 'jump', label: 'UP', group: 'dpad', className: 'dpad-up' },
  { action: 'left', label: 'LEFT', group: 'dpad', className: 'dpad-left' },
  { action: 'right', label: 'RIGHT', group: 'dpad', className: 'dpad-right' },
  { action: 'block', label: 'BLOCK', group: 'dpad', className: 'dpad-down' },
  { action: 'punch', label: 'P', group: 'attack', className: 'action-punch' },
  { action: 'kick', label: 'K', group: 'attack', className: 'action-kick' },
  { action: 'special', label: 'S', group: 'attack', className: 'action-special' }
];

const META_BUTTONS = [
  { key: 'start', label: 'START' },
  { key: 'room', label: 'ROOM' },
  { key: 'back', label: 'BACK' }
];

export default class MobileControls {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.onChange = options.onChange ?? null;
    this.onStart = options.onStart ?? null;
    this.onRoom = options.onRoom ?? null;
    this.onBack = options.onBack ?? null;
    this.state = createEmptyState();
    this.buttons = new Map();
    this.handleWindowBlur = () => this.reset();

    this.root = document.createElement('div');
    this.root.className = 'neon-mobile-controls';
    this.root.setAttribute('aria-label', 'Mobile fight controls');
    this.root.innerHTML = `
      <div class="neon-mobile-controls__dpad" aria-label="Movement pad"></div>
      <div class="neon-mobile-controls__meta" aria-label="Match menu"></div>
      <div class="neon-mobile-controls__attack" aria-label="Action buttons"></div>
    `;

    this.injectStyles();
    this.preventBrowserGestures(this.root);
    document.body.appendChild(this.root);
    this.createButtons();
    this.relayout();

    window.addEventListener('blur', this.handleWindowBlur);
    this.scene.events.once('shutdown', () => this.destroy());
  }

  getInputState() {
    return { ...this.state };
  }

  reset() {
    let changed = false;

    for (const action of ACTIONS) {
      if (this.state[action]) {
        this.state[action] = false;
        changed = true;
      }
    }

    this.buttons.forEach((button) => button.classList.remove('is-pressed'));

    if (changed) {
      this.emitChange();
    }
  }

  destroy() {
    this.reset();
    window.removeEventListener('blur', this.handleWindowBlur);
    this.root?.remove();
    this.root = null;
    this.buttons.clear();
  }

  relayout() {
    if (!this.root || !this.scene?.scale) {
      return;
    }

    const width = this.scene.scale.width ?? this.scene.scale.gameSize?.width ?? 0;
    const height = this.scene.scale.height ?? this.scene.scale.gameSize?.height ?? 0;
    const tinyLandscape = width > height && width < 760;
    const narrow = width < 620;
    const controlBottom = Math.max(12, Math.round(Math.min(width, height) * 0.02));
    const padLeft = Math.max(12, Math.round(width * 0.016));
    const padRight = Math.max(12, Math.round(width * 0.016));

    this.root.style.setProperty('--controls-bottom', `${controlBottom}px`);
    this.root.style.setProperty('--controls-left', `${padLeft}px`);
    this.root.style.setProperty('--controls-right', `${padRight}px`);
    this.root.style.setProperty('--dpad-size', tinyLandscape ? '168px' : narrow ? '156px' : '196px');
    this.root.style.setProperty('--attack-size', tinyLandscape ? '176px' : narrow ? '164px' : '204px');
    this.root.style.setProperty('--button-size', tinyLandscape ? '56px' : narrow ? '54px' : '68px');
    this.root.classList.toggle('is-tiny-landscape', tinyLandscape);
  }

  createButtons() {
    const dpad = this.root.querySelector('.neon-mobile-controls__dpad');
    const attack = this.root.querySelector('.neon-mobile-controls__attack');
    const meta = this.root.querySelector('.neon-mobile-controls__meta');

    for (const config of BUTTONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `neon-mobile-controls__button ${config.className}`;
      button.textContent = config.label;
      button.setAttribute('aria-label', config.label);
      button.dataset.action = config.action;

      this.bindButton(button, config.action);
      this.buttons.set(config.action, button);
      (config.group === 'dpad' ? dpad : attack).appendChild(button);
    }

    for (const config of META_BUTTONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'neon-mobile-controls__meta-button';
      button.textContent = config.label;
      button.setAttribute('aria-label', config.label);
      this.bindMetaButton(button, config.key);
      meta.appendChild(button);
    }
  }

  bindButton(button, action) {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.setPointerCapture?.(event.pointerId);
      this.setAction(action, true);
    }, { passive: false });

    const release = (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.releasePointerCapture?.(event.pointerId);
      this.setAction(action, false);
    };

    button.addEventListener('pointerup', release, { passive: false });
    button.addEventListener('pointercancel', release, { passive: false });
    button.addEventListener('lostpointercapture', () => this.setAction(action, false));
  }

  bindMetaButton(button, key) {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.classList.add('is-pressed');
    }, { passive: false });

    button.addEventListener('pointerup', (event) => {
      event.preventDefault();
      event.stopPropagation();
      button.classList.remove('is-pressed');

      if (key === 'start') {
        this.onStart?.();
      } else if (key === 'room') {
        this.onRoom?.();
      } else if (key === 'back') {
        this.onBack?.();
      }
    }, { passive: false });

    button.addEventListener('pointercancel', () => button.classList.remove('is-pressed'), { passive: false });
  }

  setAction(action, pressed) {
    if (!(action in this.state) || this.state[action] === pressed) {
      return;
    }

    this.state[action] = pressed;
    this.buttons.get(action)?.classList.toggle('is-pressed', pressed);
    this.emitChange();
  }

  emitChange() {
    this.onChange?.(this.getInputState());
  }

  preventBrowserGestures(element) {
    const prevent = (event) => event.preventDefault();
    element.addEventListener('contextmenu', prevent);
    element.addEventListener('gesturestart', prevent);
    element.addEventListener('touchstart', prevent, { passive: false });
    element.addEventListener('touchmove', prevent, { passive: false });
  }

  injectStyles() {
    if (document.getElementById('neon-mobile-controls-style')) {
      return;
    }

    const style = document.createElement('style');
    style.id = 'neon-mobile-controls-style';
    style.textContent = `
      .neon-mobile-controls {
        --controls-bottom: max(12px, env(safe-area-inset-bottom));
        --controls-left: max(14px, env(safe-area-inset-left));
        --controls-right: max(14px, env(safe-area-inset-right));
        --dpad-size: 196px;
        --attack-size: 204px;
        --button-size: 68px;
        position: fixed;
        left: 0;
        right: 0;
        bottom: var(--controls-bottom);
        z-index: 30;
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
        align-items: end;
        justify-content: space-between;
        gap: 8px;
        padding: 0 var(--controls-right) 0 var(--controls-left);
        pointer-events: none;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
      }

      .neon-mobile-controls button {
        appearance: none;
        border: 2px solid rgba(53, 247, 255, 0.78);
        color: #ecf8ff;
        background: rgba(5, 7, 17, 0.68);
        box-shadow:
          0 0 14px rgba(53, 247, 255, 0.22),
          inset 0 0 10px rgba(255, 43, 214, 0.16);
        font: 900 11px/1 Arial, sans-serif;
        letter-spacing: 0;
        text-align: center;
        touch-action: none;
        pointer-events: auto;
      }

      .neon-mobile-controls__dpad {
        position: relative;
        width: var(--dpad-size);
        height: clamp(126px, 24vh, 166px);
        pointer-events: none;
      }

      .neon-mobile-controls__dpad::before {
        content: '';
        position: absolute;
        left: 50%;
        top: 50%;
        width: clamp(48px, 6.3vw, 60px);
        height: clamp(48px, 6.3vw, 60px);
        transform: translate(-50%, -50%);
        border-radius: 14px;
        border: 1px solid rgba(236, 248, 255, 0.16);
        background: rgba(236, 248, 255, 0.05);
      }

      .neon-mobile-controls__button {
        position: absolute;
        width: var(--button-size);
        height: var(--button-size);
        border-radius: 50%;
        opacity: 0.76;
      }

      .dpad-up {
        left: 50%;
        top: 0;
        transform: translateX(-50%);
      }

      .dpad-left {
        left: 0;
        top: 50%;
        transform: translateY(-50%);
      }

      .dpad-right {
        right: 0;
        top: 50%;
        transform: translateY(-50%);
      }

      .dpad-down {
        left: 50%;
        bottom: 0;
        transform: translateX(-50%);
        border-color: rgba(184, 255, 79, 0.78);
      }

      .neon-mobile-controls__attack {
        position: relative;
        justify-self: end;
        width: var(--attack-size);
        height: clamp(126px, 24vh, 164px);
        pointer-events: none;
      }

      .neon-mobile-controls__attack .neon-mobile-controls__button {
        width: clamp(58px, 8vw, 72px);
        height: clamp(58px, 8vw, 72px);
        border-color: rgba(255, 43, 214, 0.82);
        font-size: clamp(14px, 2.1vw, 18px);
      }

      .action-punch {
        left: 0;
        bottom: 14px;
      }

      .action-kick {
        left: 50%;
        top: 0;
        transform: translateX(-50%);
      }

      .action-special {
        right: 0;
        bottom: 14px;
        border-color: rgba(184, 255, 79, 0.82) !important;
      }

      .neon-mobile-controls__meta {
        align-self: end;
        justify-self: center;
        display: flex;
        gap: 6px;
        padding-bottom: 2px;
        pointer-events: auto;
      }

      .neon-mobile-controls__meta-button {
        min-width: clamp(38px, 6vw, 54px);
        height: clamp(24px, 4.4vh, 30px);
        padding: 0 7px;
        border-radius: 999px;
        border-color: rgba(236, 248, 255, 0.42);
        opacity: 0.7;
        font-size: clamp(8px, 1.4vw, 10px);
      }

      .neon-mobile-controls__button.is-pressed,
      .neon-mobile-controls__meta-button.is-pressed {
        opacity: 0.92;
        border-color: #b8ff4f;
        color: #050711;
        background: #b8ff4f;
        box-shadow:
          0 0 22px rgba(184, 255, 79, 0.5),
          inset 0 0 10px rgba(5, 7, 17, 0.24);
      }

      @media (max-height: 420px) {
        .neon-mobile-controls {
          --controls-bottom: max(8px, env(safe-area-inset-bottom));
          --dpad-size: 164px;
          --attack-size: 170px;
          --button-size: 56px;
          gap: 6px;
        }
      }

      @media (max-width: 620px) {
        .neon-mobile-controls {
          gap: 6px;
        }
      }
    `;
    document.head.appendChild(style);
  }
}

function createEmptyState() {
  return {
    left: false,
    right: false,
    jump: false,
    block: false,
    punch: false,
    kick: false,
    special: false
  };
}
