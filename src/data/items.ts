import type { AbilityDef, AbilityId, ItemDef, RelicDef, Stats } from '../core/types';

/** Values are for potency 1 (a pair in area 1). Triples and later areas scale them up. */
export const ITEMS: ItemDef[] = [
  { id: 'ironsword', name: 'Iron Sword', pool: 'sword', mods: { atk: 3 } },
  { id: 'waraxe', name: 'War Axe', pool: 'sword', mods: { atk: 5, spd: -8 } },
  { id: 'whetstone', name: 'Whetstone', pool: 'sword', mods: { atk: 1.5, critDmg: 20 } },
  { id: 'giantslayer', name: 'Giant Slayer', pool: 'sword', mods: { atk: 2, bossDmg: 15 } },
  { id: 'twinblades', name: 'Twin Blades', pool: 'sword', mods: { multi: 11, atk: 1 } },
  { id: 'hilt', name: 'Hilt of Fury', pool: 'sword', mods: { atk: 2, spd: 6 } },

  { id: 'quickdagger', name: 'Quick Dagger', pool: 'dagger', mods: { spd: 15 } },
  { id: 'keenedge', name: 'Keen Edge', pool: 'dagger', mods: { crit: 10, critDmg: 10 } },
  { id: 'fang', name: 'Vampire Fang', pool: 'dagger', mods: { lifesteal: 3, atk: 1.5 } },
  { id: 'venomvial', name: 'Venom Vial', pool: 'dagger', mods: { poison: 3.5 } },
  { id: 'cloak', name: 'Shadow Cloak', pool: 'dagger', mods: { crit: 6, dodge: 4 } },
  { id: 'hook', name: 'Stun Hook', pool: 'dagger', mods: { stunHit: 5, spd: 8 } },

  { id: 'chainmail', name: 'Chain Mail', pool: 'shield', mods: { armor: 7, atk: 0.8 } },
  { id: 'towershield', name: 'Tower Shield', pool: 'shield', mods: { startShield: 14, atk: 0.8 } },
  { id: 'spikes', name: 'Spiked Plate', pool: 'shield', mods: { thorns: 14, armor: 3 } },
  { id: 'stoneheart', name: 'Stone Heart', pool: 'shield', mods: { maxHp: 18 } },
  { id: 'boots', name: 'Swift Boots', pool: 'shield', mods: { dodge: 5, spd: 3 } },
  { id: 'crest', name: 'Lion Crest', pool: 'shield', mods: { armor: 4, atk: 2 } },

  { id: 'stew', name: 'Hot Stew', pool: 'heart', healPct: 0.4 },
  { id: 'vitality', name: 'Vitality', pool: 'heart', mods: { maxHp: 15 } },
  { id: 'trollblood', name: 'Troll Blood', pool: 'heart', mods: { regen: 0.6 } },
  { id: 'bandage', name: 'Bandages', pool: 'heart', mods: { healAfter: 6 } },
  { id: 'bloodvow', name: 'Blood Vow', pool: 'heart', mods: { lifesteal: 2, maxHp: 6 } },

  { id: 'focus', name: 'Focus Crystal', pool: 'tome', mods: { cdr: 8 } },
  { id: 'ember', name: 'Ember Ring', pool: 'tome', mods: { ap: 22 } },
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i])) as Record<string, ItemDef>;

export const RELICS: RelicDef[] = [
  { id: 'clover', name: 'Lucky Clover', desc: '+10% nudge luck', mods: { luck: 10 } },
  { id: 'idol', name: 'Golden Idol', desc: '+30% coins found', mods: { coin: 30 } },
  { id: 'padlock', name: 'Old Padlock', desc: 'Locking reels is free' },
  { id: 'spare', name: 'Spare Token', desc: '1 free re-spin at each stop' },
  { id: 'phoenix', name: 'Phoenix Plume', desc: 'Once per run: revive with 40% HP' },
  { id: 'hourglass', name: 'Hourglass', desc: 'Abilities start each fight ready' },
  { id: 'battery', name: 'Jackpot Coil', desc: 'Jackpot meter fills 1 faster' },
  { id: 'ring', name: 'Merchant Ring', desc: 'Shops and reel edits cost 25% less' },
  { id: 'change', name: 'Small Change', desc: 'Unmatched symbols pay double' },
  { id: 'mask', name: 'Fury Mask', desc: '+40% attack below half HP' },
  { id: 'orb', name: 'Static Orb', desc: 'Every 5th attack shocks all enemies' },
  { id: 'contract', name: 'Blood Contract', desc: '+25% attack, -15 max HP', mods: { atkPct: 25, maxHp: -15 } },
  { id: 'anvil', name: 'Gilded Anvil', desc: 'Gold symbols are twice as potent', unlock: 'anvil' },
  { id: 'loadeddie', name: 'Loaded Die', desc: 'Pairs charge the jackpot like misses', unlock: 'loadeddie' },
];
export const RELIC = Object.fromEntries(RELICS.map((r) => [r.id, r])) as Record<string, RelicDef>;

export const ABILITIES: Record<AbilityId, AbilityDef> = {
  strike: { id: 'strike', name: 'Power Strike', cd: 6, target: 'front', dmg: 2.4, perLvl: 0.55, desc: 'Heavy blow, stuns briefly', stun: 0.7 },
  fireball: { id: 'fireball', name: 'Fireball', cd: 8, target: 'front', dmg: 1.9, splash: 0.6, burn: 0.8, perLvl: 0.55, desc: 'Explodes and burns' },
  frost: { id: 'frost', name: 'Frost Nova', cd: 13, target: 'all', dmg: 0.8, stun: 1.8, perLvl: 0.55, desc: 'Freezes every enemy' },
  whirl: { id: 'whirl', name: 'Whirlwind', cd: 9, target: 'all', dmg: 0.6, hits: 3, perLvl: 0.55, desc: '3 hits on all enemies' },
  chain: { id: 'chain', name: 'Chain Bolt', cd: 7, target: 'chain', dmg: 1.1, hits: 3, perLvl: 0.55, desc: 'Lightning leaps 3 times' },
  holy: { id: 'holy', name: 'Holy Light', cd: 16, target: 'self', healPct: 0.13, perLvl: 0.3, desc: 'Heals you' },
  wall: { id: 'wall', name: 'Shield Wall', cd: 13, target: 'self', shieldPct: 0.2, perLvl: 0.3, desc: 'Raises a shield' },
  venom: { id: 'venom', name: 'Venom Flask', cd: 10, target: 'all', poison: 2.2, perLvl: 0.55, desc: 'Poisons every enemy' },
};
export const ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[];

export const STAT_LABEL: Record<keyof Stats, [string, string]> = {
  maxHp: ['max HP', ''], atk: ['attack', ''], atkPct: ['attack', '%'], spd: ['attack speed', '%'], crit: ['crit chance', '%'],
  critDmg: ['crit damage', '%'], armor: ['armor', ''], startShield: ['shield each fight', ''], regen: ['HP per second', ''],
  lifesteal: ['lifesteal', '%'], thorns: ['thorns', ''], dodge: ['dodge', '%'], coin: ['coins', '%'], ap: ['ability power', '%'],
  cdr: ['faster cooldowns', '%'], luck: ['nudge luck', '%'], multi: ['double strike', '%'], poison: ['poison per hit', ''],
  bossDmg: ['boss damage', '%'], healAfter: ['HP after fights', ''], stunHit: ['stun chance', '%'],
};
