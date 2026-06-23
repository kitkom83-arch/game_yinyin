export const STAGES = [
  {
    id: 'neon_rooftop',
    name: 'Neon Rooftop',
    colors: { top: 0x071225, bottom: 0x241038, grid: 0x35f7ff, accent: 0xff2bd6, floor: 0x0c1024 }
  },
  {
    id: 'cyber_arena',
    name: 'Cyber Arena',
    colors: { top: 0x050711, bottom: 0x102f33, grid: 0xb8ff4f, accent: 0x35f7ff, floor: 0x071d21 }
  },
  {
    id: 'moon_temple',
    name: 'Moon Temple',
    colors: { top: 0x090a18, bottom: 0x242033, grid: 0xecf8ff, accent: 0xffce3a, floor: 0x151421 }
  },
  {
    id: 'toy_room',
    name: 'Toy Room',
    colors: { top: 0x0a1022, bottom: 0x2b1736, grid: 0xff8bea, accent: 0xb8ff4f, floor: 0x191326 }
  }
];

export const RANDOM_STAGE_ID = 'random';

export function getStageById(stageId) {
  return STAGES.find((stage) => stage.id === stageId) ?? STAGES[0];
}

