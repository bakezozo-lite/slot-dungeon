import type { AreaDef, EnemyDef } from '../core/types';

const list: EnemyDef[] = [
  // Area 1: Forgotten Crypt
  { id: 'slime', name: 'Slime', hp: 40, atk: 5, interval: 1.9, coins: 5, speed: 30, range: 26 },
  { id: 'bat', name: 'Bat', hp: 24, atk: 4, interval: 1.2, coins: 4, speed: 60, range: 26 },
  { id: 'skeleton', name: 'Skeleton', hp: 52, atk: 7, interval: 1.8, coins: 6, speed: 34, range: 28, specials: [{ kind: 'heavy', every: 4, mult: 2.2, windup: 1.3 }] },
  { id: 'archer', name: 'Bone Archer', hp: 30, atk: 6, interval: 2, coins: 6, speed: 34, range: 112 },
  { id: 'boneking', name: 'Bone King', hp: 300, atk: 10, interval: 1.9, coins: 45, speed: 26, range: 38, boss: true, armor: 5,
    specials: [{ kind: 'heavy', every: 3, mult: 2.4, windup: 1.5 }, { kind: 'summon', id: 'skeleton', n: 1, atHp: [0.66, 0.33] }] },
  // Area 2: Fungal Hollow
  { id: 'shroom', name: 'Sporecap', hp: 56, atk: 5, interval: 2, coins: 6, speed: 26, range: 26, poison: 1.5 },
  { id: 'spider', name: 'Cave Spider', hp: 34, atk: 5, interval: 1.1, coins: 5, speed: 66, range: 27 },
  { id: 'goblin', name: 'Goblin Thief', hp: 42, atk: 5, interval: 1.5, coins: 9, speed: 52, range: 27, steal: 2 },
  { id: 'brood', name: 'Broodmother', hp: 370, atk: 10, interval: 1.7, coins: 60, speed: 28, range: 40, boss: true, poison: 1,
    specials: [{ kind: 'heavy', every: 4, mult: 2.4, windup: 1.4 }, { kind: 'summon', id: 'spider', n: 2, atHp: [0.7, 0.35] }] },
  // Area 3: Gilded Vault
  { id: 'imp', name: 'Vault Imp', hp: 34, atk: 7, interval: 1.8, coins: 6, speed: 44, range: 112 },
  { id: 'knight', name: 'Cursed Knight', hp: 74, atk: 9, interval: 2.1, coins: 9, speed: 30, range: 30, armor: 14, specials: [{ kind: 'heavy', every: 3, mult: 2.3, windup: 1.3 }] },
  { id: 'mimic', name: 'Mimic', hp: 64, atk: 8, interval: 1.6, coins: 16, speed: 30, range: 28 },
  { id: 'cultist', name: 'Card Cultist', hp: 40, atk: 5, interval: 2.2, coins: 8, speed: 34, range: 104, specials: [{ kind: 'heal', every: 5, pct: 0.1 }] },
  { id: 'bandit', name: 'One-Armed Bandit', hp: 560, atk: 12, interval: 1.8, coins: 100, speed: 24, range: 42, boss: true, armor: 8,
    specials: [{ kind: 'spin', every: 6 }] },
];
export const ENEMIES = Object.fromEntries(list.map((e) => [e.id, e])) as Record<string, EnemyDef>;
export const ENEMY_IDS = list.map((e) => e.id);

/** What the final boss's own reels can land on. */
export const BANDIT_SPINS = {
  sword: { weight: 4, name: 'TRIPLE SLASH', hits: 3, mult: 0.8, windup: 1.2 },
  skull: { weight: 3, name: 'DEATH SPIN', hits: 1, mult: 3, windup: 1.8 },
  heart: { weight: 2, name: 'HOUSE EDGE', healPct: 0.05 },
  coin: { weight: 2, name: 'PAY UP', steal: 12 },
} as const;

const route: AreaDef['route'] = ['fight', 'fight', 'event', 'fight', 'fight', 'shop', 'elite', 'boss'];
export const AREAS: AreaDef[] = [
  { id: 'crypt', name: 'Forgotten Crypt', hp: 1, atk: 1, coins: 1, route, boss: 'boneking',
    fights: [['slime', 'slime'], ['bat', 'bat', 'slime'], ['skeleton', 'slime'], ['skeleton', 'archer'], ['bat', 'bat', 'archer']],
    elites: [['skeleton', 'skeleton', 'archer'], ['slime', 'slime', 'skeleton', 'bat']] },
  { id: 'hollow', name: 'Fungal Hollow', hp: 2.5, atk: 1.8, coins: 1.25, route, boss: 'brood',
    fights: [['shroom', 'spider'], ['spider', 'spider', 'spider'], ['goblin', 'shroom'], ['goblin', 'goblin', 'spider'], ['shroom', 'shroom']],
    elites: [['goblin', 'goblin', 'shroom'], ['spider', 'spider', 'spider', 'shroom']] },
  { id: 'vault', name: 'Gilded Vault', hp: 6.4, atk: 4.5, coins: 1.5, route, boss: 'bandit',
    fights: [['knight', 'imp'], ['mimic', 'mimic'], ['imp', 'imp', 'knight'], ['mimic', 'cultist'], ['knight', 'cultist']],
    elites: [['knight', 'knight', 'cultist'], ['mimic', 'imp', 'imp', 'cultist']] },
];
