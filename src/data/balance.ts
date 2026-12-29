/** Every tunable number that is not tied to one item, enemy or symbol. */
export const BALANCE = {
  hero: { maxHp: 100, atk: 10, interval: 0.95, crit: 5, critDmg: 200, range: 34, speed: 62 },
  startCoins: 15,
  strip: { min: 6, max: 16 },
  slot: {
    /** Jackpot meter: size, and charge gained when taking each result. */
    meterMax: 10, meterMiss: 2, meterPair: 1,
    extraSpin: 16, extraSpinStep: 10,
    respin: 5, respinStep: 2,
    /** Added to a re-spin for one and for two held reels. */
    lockCost: [0, 2, 5],
    coinPair: 22, coinTriple: 90,
    skullPair: 12, skullTriple: 100,
    goldPotency: 0.25, triplePotency: 2.5,
    shardsPerRelic: 4, skipCoins: 8, relicFallback: 45,
  },
  edit: { add: 0, remove: 6, gild: 8, step: 0.5 },
  shop: { item: 30, relic: 80, ability: 34, heal: 18, healPct: 0.35, symbol: 14, remove: 14, gild: 18 },
  /** Item potency and most coin values grow per area. */
  areaPotency: [1, 1.3, 1.65],
  areaCoins: [1, 1.25, 1.5],
  /** Global multiplier on coins dropped by enemies. */
  coinDrop: 1.35,
  /** Global difficulty knobs on top of the per-enemy numbers. */
  enemyHp: 1.35, enemyAtk: 0.48, bossHp: 1.9, bossAtk: 0.52, summonHp: 0.4,
  /** Share of max HP recovered after every won fight. */
  restHeal: 0.08,
  /** Enemy growth for each node inside an area. */
  nodeHp: 0.09, nodeAtk: 0.05,
  eliteHp: 1.2, eliteAtk: 1, eliteCoins: 1.6,
  healOnBoss: 0.5,
  armorK: 45,
  dodgeCap: 50, cdrCap: 55, lifestealCap: 25, spdMin: -50,
  chips: { perNode: 1, perBoss: 6, win: 15 },
} as const;
