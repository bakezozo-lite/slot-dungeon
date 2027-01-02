/** Shared data shapes. No logic, no Phaser. */

export type SymbolId = 'sword' | 'dagger' | 'shield' | 'tome' | 'heart' | 'coin' | 'relic' | 'wild' | 'skull';
export type Pool = 'sword' | 'dagger' | 'shield' | 'tome' | 'heart';

export interface Stats {
  maxHp: number; atk: number; atkPct: number; spd: number; crit: number; critDmg: number; armor: number;
  startShield: number; regen: number; lifesteal: number; thorns: number; dodge: number;
  coin: number; ap: number; cdr: number; luck: number; multi: number; poison: number;
  bossDmg: number; healAfter: number; stunHit: number;
}
export type Mods = Partial<Stats>;

export interface SymbolDef {
  id: SymbolId; name: string; blurb: string; cls: string;
  /** Tie-break when a wild could match several symbols. */
  value: number;
  /** Relative chance to be offered when adding. 0 = never offered. */
  offer: number;
  single: { mods?: Mods; heal?: number; coins?: number; shield?: number; shards?: number };
}

export interface ItemDef { id: string; name: string; pool: Pool; mods?: Mods; healPct?: number }
export interface RelicDef { id: string; name: string; desc: string; mods?: Mods; unlock?: string }

export type AbilityId = 'strike' | 'fireball' | 'frost' | 'whirl' | 'chain' | 'holy' | 'wall' | 'venom';
export interface AbilityDef {
  id: AbilityId; name: string; cd: number;
  target: 'front' | 'all' | 'self' | 'chain';
  dmg?: number; hits?: number; splash?: number; stun?: number; burn?: number; poison?: number;
  healPct?: number; shieldPct?: number;
  /** Extra power per level above 1. */
  perLvl: number;
  desc: string;
}

export type Special =
  | { kind: 'heavy'; every: number; mult: number; windup: number }
  | { kind: 'summon'; id: string; n: number; atHp: number[] }
  | { kind: 'heal'; every: number; pct: number }
  | { kind: 'spin'; every: number };

export interface EnemyDef {
  id: string; name: string; hp: number; atk: number; interval: number; coins: number;
  speed: number; range: number; armor?: number; poison?: number; steal?: number;
  boss?: boolean; specials?: Special[];
}

export type NodeKind = 'fight' | 'elite' | 'boss' | 'event' | 'shop';
export interface AreaDef {
  id: string; name: string; hp: number; atk: number; coins: number;
  route: NodeKind[]; fights: string[][]; elites: string[][]; boss: string;
}

export type PickKind = 'remove' | 'gild' | 'copy';
export type Effect =
  | { op: 'heal'; pct: number } | { op: 'hurt'; pct: number } | { op: 'coins'; n: number }
  | { op: 'mod'; mods: Mods } | { op: 'addSymbol'; id: SymbolId; gold?: boolean }
  | { op: 'pick'; kind: PickKind } | { op: 'reward'; pool: Pool | 'relic'; tier: Tier }
  | { op: 'meter'; n: number } | { op: 'spins'; n: number };
export interface EventOption {
  /** Declining or harmless: the thing in the world does not open, fill or empty. */ still?: boolean;
  label: string; desc: string; coins?: number; effects?: Effect[];
  gamble?: { p: number; win: Effect[]; lose: Effect[]; winText: string; loseText: string };
  result?: string;
}
export interface EventDef { id: string; name: string; text: string; options: EventOption[]; /** Spoken when the hero walks up. */ hail?: string }

export type Tier = 'pair' | 'triple';
export interface StripSym { id: SymbolId; gold: boolean }

export type RewardOption =
  | { kind: 'item'; id: string; potency: number }
  | { kind: 'ability'; id: AbilityId; levels: number }
  | { kind: 'relic'; id: string };
export interface Reward { title: string; tier: Tier; picks: number; options: RewardOption[] }

export interface ShopSlot { option?: RewardOption; symbol?: SymbolId; heal?: number; price: number; sold: boolean }

export interface SlotStop {
  free: number; extra: number; respins: number; freeRespins: number;
  stops: number[] | null; locks: boolean[]; result: 'none' | 'open' | 'taken';
  edited: boolean; offers: SymbolId[]; guaranteed: boolean; nudged: number;
}

export type Phase = 'walk' | 'fight' | 'slot' | 'event' | 'shop' | 'dead' | 'won';

export interface Tally {
  kills: number; spins: number; triples: number; coins: number; bestHit: number; seconds: number; /** Wall-clock seconds, menus included. */ real?: number; nodes: number; bosses: number;
}

export interface Run {
  v: number; seed: number; rng: number; loadout: string; unlocked: string[];
  area: number; node: number; phase: Phase;
  hp: number; coins: number; shards: number; stats: Stats; nextShield: number;
  items: { id: string; n: number; power: number }[];
  abilities: { id: AbilityId; lvl: number }[];
  relics: string[]; phoenixUsed: boolean;
  strip: StripSym[]; meter: number; edits: number; bonusSpins: number;
  slot: SlotStop | null; rewards: Reward[]; picks: PickKind[];
  event: { id: string; done: string | null } | null; seenEvents: string[];
  shop: { slots: ShopSlot[]; removed: number } | null;
  lastFights: string[]; tally: Tally;
}
