export const CHARACTERS = [
  { id: 'cyan_striker', name: 'Cyan Striker', color: 0x35f7ff, darkColor: 0x0e5364, sparkKey: 'spark-cyan' },
  { id: 'magenta_viper', name: 'Magenta Viper', color: 0xff2bd6, darkColor: 0x65104f, sparkKey: 'spark-magenta' },
  { id: 'lime_guard', name: 'Lime Guard', color: 0xb8ff4f, darkColor: 0x3f5f1f, sparkKey: 'spark-lime' },
  { id: 'gold_byte', name: 'Gold Byte', color: 0xffce3a, darkColor: 0x6a4b12, sparkKey: 'spark-lime' }
];

export function getCharacterById(characterId) {
  return CHARACTERS.find((character) => character.id === characterId) ?? CHARACTERS[0];
}

