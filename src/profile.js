import { CHARACTERS } from './data/characters.js';
import { RANDOM_STAGE_ID } from './data/stages.js';

const STORAGE_KEY = 'neonClash.profile.v1';

export function loadProfile() {
  const fallback = {
    nickname: '',
    characterId: CHARACTERS[0].id,
    selectedStageId: RANDOM_STAGE_ID
  };

  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return { ...fallback, ...stored };
  } catch (_error) {
    return fallback;
  }
}

export function saveProfile(profile) {
  const next = {
    nickname: String(profile.nickname ?? '').trim().slice(0, 18),
    characterId: profile.characterId ?? CHARACTERS[0].id,
    selectedStageId: profile.selectedStageId ?? RANDOM_STAGE_ID
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  return next;
}

