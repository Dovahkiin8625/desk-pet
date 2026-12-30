// Bind existing asset packages by id. Ownership, level and equipped state
// stay in the host catalogue. Never enumerate these as additional inventory.
const looks = new Map([
  ['ivory_sweater', { top: 'knit', bottom: 'shorts' }],
  ['ivory_sweater_2', { top: 'knit', bottom: 'shorts' }],
  ['resort_summer', { top: 'resortSet', topShape: 4, bottomShape: 1, topColor: '#fffaf5', bottomColor: '#fffaf5' }],
  ['winter_knit', { top: 'winterSet', bottom: 'winterSet' }],
  ['bunny_hoodie', { top: 'bunnySet', bottom: 'bunnySet' }],
  ['bathrobe_kimono', { full: 'kimonoSet' }],
  ['gothic_lolita', { full: 'onyxSet' }],
  ['lace_stockings_set', { top: 'laceSet', bottom: 'laceSet' }],
]);

// New packages can declare a known complete outfit in outfit.json.
// Resolve only installed presets, never URLs or arbitrary character data.
export function miyaOutfit(modelId, outfitId, config) {
  if (modelId !== 'miya' || config === false) return null;
  let values = looks.get(outfitId);
  if (config != null) {
    values = [...looks.values()].find(preset =>
      ['top', 'bottom', 'full'].every(slot => (config[slot] ?? '') === (preset[slot] ?? ''))
    );
  }
  return values ? {version: 1, avatar: 'miya', values: {...values}} : null;
}
