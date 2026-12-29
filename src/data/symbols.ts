import type { StripSym, SymbolDef, SymbolId } from '../core/types';

export const SYMBOLS: Record<SymbolId, SymbolDef> = {
  sword: { id: 'sword', name: 'Sword', cls: 'weapon', value: 5, offer: 10, blurb: 'Raw attack', single: { mods: { atk: 0.8 } } },
  dagger: { id: 'dagger', name: 'Dagger', cls: 'weapon', value: 6, offer: 10, blurb: 'Speed, crit, poison', single: { mods: { spd: 3 } } },
  shield: { id: 'shield', name: 'Shield', cls: 'armor', value: 4, offer: 10, blurb: 'Armor, block, thorns', single: { shield: 6 } },
  tome: { id: 'tome', name: 'Tome', cls: 'ability', value: 7, offer: 10, blurb: 'Abilities', single: { mods: { ap: 5 } } },
  heart: { id: 'heart', name: 'Heart', cls: 'healing', value: 3, offer: 8, blurb: 'Healing, max HP', single: { heal: 5 } },
  coin: { id: 'coin', name: 'Coin', cls: 'coins', value: 1, offer: 7, blurb: 'Coins', single: { coins: 4 } },
  relic: { id: 'relic', name: 'Relic', cls: 'relic', value: 8, offer: 5, blurb: 'Rule-changing relics', single: { shards: 1 } },
  wild: { id: 'wild', name: 'Wild', cls: 'special', value: 9, offer: 0, blurb: 'Matches anything but skulls', single: { coins: 6 } },
  skull: { id: 'skull', name: 'Skull', cls: 'curse', value: 0, offer: 0, blurb: 'Pays nothing alone. Three pay big.', single: {} },
};
export const SYMBOL_IDS = Object.keys(SYMBOLS) as SymbolId[];

const strip = (spec: Partial<Record<SymbolId, number>>): StripSym[] =>
  (Object.entries(spec) as [SymbolId, number][]).flatMap(([id, n]) => Array.from({ length: n }, () => ({ id, gold: false })));

export interface Loadout { id: string; name: string; desc: string; ability: import('../core/types').AbilityId; strip: () => StripSym[]; unlock?: string }
export const LOADOUTS: Loadout[] = [
  { id: 'knight', name: 'Knight', desc: 'Balanced reels. Power Strike.', ability: 'strike', strip: () => strip({ sword: 2, shield: 2, tome: 2, heart: 2, coin: 1, relic: 1 }) },
  { id: 'rogue', name: 'Rogue', desc: 'Dagger reels. Venom Flask.', ability: 'venom', unlock: 'rogue', strip: () => strip({ dagger: 3, sword: 1, shield: 2, heart: 2, coin: 1, relic: 1 }) },
  { id: 'mage', name: 'Mage', desc: 'Tome reels. Fireball.', ability: 'fireball', unlock: 'mage', strip: () => strip({ tome: 4, sword: 1, shield: 2, heart: 2, relic: 1 }) },
];
