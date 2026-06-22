const ACTIONS = ['left', 'right', 'jump', 'block', 'punch', 'kick', 'special'];

const BUTTONS = [
  { action: 'left', label: 'Left', group: 'movement' },
  { action: 'right', label: 'Right', group: 'movement' },
  { action: 'jump', label: 'Jump', group: 'movement' },
  { action: 'block', label: 'Block', group: 'movement' },
  { action: 'punch', label: 'Punch', group: 'attack' },
  { action: 'kick', label: 'Kick', group: 'attack' },
  { action: 'special', label: 'Special', group: 'attack', wide: true }
];

export default class MobileControls {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.onChange = options.onChange ?? null;
    this.state = createEmptyState();
    this.buttons = new Map();
    this.handleWindowBlur = () => this.reset();

    this.root = document.createElement('div');
    this.root.className = 'neon-mobile-controls';
    this.root.setAttribute('aria-label', 'Mobile controls');
    this.root.innerHTML = `
      <div class="neon-mobile-controls__group neon-mobile-controls__movement"></div>
      <div class="neon-mobile-controls__group neon-mobile-controls__attack"></div>
    `;

    this.injectStyles();
    document.body.appendChild(this.root);
    this.createButtons();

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

  createButtons() {
    const movement = this.root.querySelector('.neon-mobile-controls__movement');
    const attack = this.root.querySelector('.neon-mobile-controls__attack');

    for (const config of BUTTONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `neon-mobile-controls__button${config.wide ? ' is-wide' : ''}`;
      button.textContent = config.label;
      button.setAttribute('aria-label', config.label);
      button.dataset.action = config.action;

      this.bindButton(button, config.action);
      this.buttons.set(config.action, button);
      (config.group === 'movement' ? movement : attack).appendChild(button);
    }
  }

  bindButton(button, action) {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      button.setPointerCapture?.(event.pointerId);
      this.setAction(action, true);
    });

    const release = (event) => {
      event.preventDefault();
      button.releasePointerCapture?.(event.pointerId);
      this.setAction(action, false);
    };

    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', () => this.setAction(action, false));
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

  injectStyles() {
    if (document.getElementById('neon-mobile-controls-style')) {
      return;
    }

    const style = document.createElement('style');
    style.id = 'neon-mobile-controls-style';
    style.textContent = `
      .neon-mobile-controls {
        position: fixed;
        left: 0;
        right: 0;
        bottom: max(12px, env(safe-area-inset-bottom));
        z-index: 30;
        display: flex;
        justify-content: space-between;
        align-items: flex-end;
        gap: 18px;
        padding: 0 max(18px, env(safe-area-inset-right)) 0 max(18px, env(safe-area-inset-left));
        pointer-events: none;
        user-select: none;
        -webkit-user-select: none;
      }

      .neon-mobile-controls__group {
        display: grid;
        gap: 10px;
        pointer-events: auto;
      }

      .neon-mobile-controls__movement {
        grid-template-columns: repeat(2, minmax(78px, 96px));
      }

      .neon-mobile-controls__attack {
        grid-template-columns: repeat(2, minmax(82px, 102px));
      }

      .neon-mobile-controls__button {
        min-width: 78px;
        min-height: 58px;
        border: 2px solid rgba(53, 247, 255, 0.78);
        border-radius: 8px;
        color: #ecf8ff;
        background: rgba(8, 10, 28, 0.82);
        box-shadow:
          0 0 16px rgba(53, 247, 255, 0.24),
          inset 0 0 12px rgba(255, 43, 214, 0.14);
        font: 900 14px/1 Arial, sans-serif;
        letter-spacing: 0;
        text-transform: uppercase;
        touch-action: none;
      }

      .neon-mobile-controls__button.is-wide {
        grid-column: span 2;
      }

      .neon-mobile-controls__button.is-pressed {
        border-color: #b8ff4f;
        color: #050510;
        background: #b8ff4f;
        box-shadow:
          0 0 22px rgba(184, 255, 79, 0.5),
          inset 0 0 10px rgba(5, 5, 16, 0.24);
      }

      @media (max-width: 740px), (max-height: 420px) {
        .neon-mobile-controls {
          gap: 10px;
          padding-left: max(10px, env(safe-area-inset-left));
          padding-right: max(10px, env(safe-area-inset-right));
        }

        .neon-mobile-controls__movement,
        .neon-mobile-controls__attack {
          gap: 8px;
        }

        .neon-mobile-controls__button {
          min-width: 62px;
          min-height: 50px;
          font-size: 11px;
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
