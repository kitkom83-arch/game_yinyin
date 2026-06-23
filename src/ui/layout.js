export function getViewport(scene) {
  const scale = scene?.scale ?? {};
  const gameSize = scale.gameSize ?? {};
  const width = Math.max(1, Math.round(gameSize.width ?? scale.width ?? 1));
  const height = Math.max(1, Math.round(gameSize.height ?? scale.height ?? 1));

  return {
    width,
    height,
    halfWidth: width / 2,
    halfHeight: height / 2,
    aspectRatio: width / height
  };
}

export function getSafeArea(scene) {
  const viewport = getViewport(scene);
  const smallest = Math.min(viewport.width, viewport.height);
  const padX = clamp(Math.round(smallest * 0.04), 16, 42);
  const padY = clamp(Math.round(smallest * 0.04), 14, 36);

  return {
    x: padX,
    y: padY,
    width: Math.max(1, viewport.width - padX * 2),
    height: Math.max(1, viewport.height - padY * 2),
    left: padX,
    right: viewport.width - padX,
    top: padY,
    bottom: viewport.height - padY,
    centerX: viewport.width / 2,
    centerY: viewport.height / 2
  };
}

export function centerX(scene) {
  return getViewport(scene).width / 2;
}

export function centerY(scene) {
  return getViewport(scene).height / 2;
}

export function clampTextSize(scene, min, preferred, max) {
  const viewport = getViewport(scene);
  const scale = Math.min(viewport.width, viewport.height) / 540;
  const adjusted = Math.round(preferred * clamp(scale, 0.72, 1.08));
  return clamp(adjusted, min, max);
}

export function isTinyLandscape(scene) {
  const viewport = getViewport(scene);
  return viewport.width > viewport.height && viewport.width < 760;
}

export function isPortrait(scene) {
  return getViewport(scene).height > getViewport(scene).width;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
