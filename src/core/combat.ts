import { BALANCE as B } from '../data/balance';
import { BANDIT_SPINS, ENEMIES } from '../data/enemies';
import { ABILITIES } from '../data/items';
import { Rng } from './rng';
import { enemyScale, fightGroup, gainCoins, nodeKind } from './run';
import { abilityPower, attackInterval, cooldown, has, totalAtk } from './stats';
import type { AbilityId, EnemyDef, Run } from './types';

export type HitKind = 'attack' | 'ability' | 'poison' | 'burn' | 'thorns' | 'shock';
export type CombatEvent =
  | { t: 'spawn'; uid: number }
  | { t: 'swing' }
  | { t: 'hit'; uid: number; dmg: number; crit: boolean; kind: HitKind; ability?: AbilityId }
  | { t: 'die'; uid: number; coins: number }
  | { t: 'enemySwing'; uid: number; heavy: boolean }
  | { t: 'windup'; uid: number; dur: number; label?: string }
  | { t: 'interrupt'; uid: number }
  | { t: 'heroHit'; uid: number; dmg: number; blocked: number; dodged: boolean; heavy: boolean; kind?: 'poison' }
  | { t: 'cast'; id: AbilityId; targets: number[] }
  | { t: 'heal'; n: number }
  | { t: 'shield'; n: number }
  | { t: 'enemyHeal'; uid: number; n: number }
  | { t: 'steal'; n: number; uid: number }
  | { t: 'stun'; uid: number; dur: number }
  | { t: 'shock' }
  | { t: 'bossSpin'; uid: number; result: keyof typeof BANDIT_SPINS }
  | { t: 'revive' }
  | { t: 'win' } | { t: 'lose' };

export interface Enemy {
  uid: number; def: EnemyDef; x: number; hp: number; maxHp: number; atk: number; coins: number;
  timer: number; attacks: number; impact: { at: number; mult: number; heavy: boolean; hits: number } | null;
  stun: number; stunLock: number; poison: number; poisonT: number; burn: number; burnT: number;
  summons: number[]; specialT: number; stolen: number; dead: boolean;
}

export const STEP = 0.05;
const SPACING = 21;
const POISON_TIME = 5;
/** Damage dealt to leftover minions when their boss dies. Not a real hit, so it is kept out of the stats. */
const MINION_WIPE = 1e6;

/** Real-time fight in fixed steps. The view reads `events` after each step and never changes state. */
export class Combat {
  events: CombatEvent[] = [];
  enemies: Enemy[] = [];
  hero = { x: 0, shield: 0, timer: 0.4, impact: 0, attacks: 0, poison: 0, poisonT: 0, moving: false };
  cds: number[];
  time = 0;
  done: 'win' | 'lose' | null = null;
  auto = false;
  private uid = 1;
  private rng: Rng;
  private scale: { hp: number; atk: number; coins: number };
  private dotClock = 0;
  readonly boss: boolean;

  constructor(readonly run: Run) {
    this.rng = new Rng((run.rng ^ 0x9e3779b9) >>> 0);
    this.scale = enemyScale(run);
    this.boss = nodeKind(run) === 'boss';
    fightGroup(run).forEach((id, i) => this.spawn(id, 200 + i * 26));
    this.hero.shield = run.stats.startShield + run.nextShield;
    this.cds = run.abilities.map((a) => (has(run, 'hourglass') ? 0 : cooldown(a.id, run.stats) * 0.35));
  }

  get alive(): Enemy[] { return this.enemies.filter((e) => !e.dead); }
  private front(): Enemy | undefined { return this.alive.sort((a, b) => a.x - b.x)[0]; }

  private spawn(id: string, x: number, weak = 1): void {
    const def = ENEMIES[id], hp = Math.round(def.hp * this.scale.hp * weak);
    const e: Enemy = {
      uid: this.uid++, def, x, hp, maxHp: hp, atk: def.atk * this.scale.atk, coins: Math.round(def.coins * this.scale.coins * weak),
      timer: def.interval * (0.4 + this.rng.next() * 0.5), attacks: 0, impact: null, stun: 0, stunLock: 0,
      poison: 0, poisonT: 0, burn: 0, burnT: 0, summons: [], specialT: 0, stolen: 0, dead: false,
    };
    this.enemies.push(e);
    this.events.push({ t: 'spawn', uid: e.uid });
  }

  drain(): CombatEvent[] { const e = this.events; this.events = []; return e; }

  ready(slot: number): boolean {
    return !this.done && slot < this.cds.length && this.cds[slot] <= 0 && this.inReach();
  }
  private inReach(): boolean { return this.alive.some((e) => e.x - this.hero.x < 150); }

  cast(slot: number): boolean {
    if (!this.ready(slot)) return false;
    const { run } = this, a = run.abilities[slot], d = ABILITIES[a.id];
    this.cds[slot] = cooldown(a.id, run.stats);
    const pow = abilityPower(a.id, a.lvl, run.stats), atk = this.attackPower();
    const byX = this.alive.sort((p, q) => p.x - q.x);
    const targets = d.target === 'front' ? byX.slice(0, 1) : d.target === 'self' ? [] : byX;
    this.events.push({ t: 'cast', id: a.id, targets: targets.map((e) => e.uid) });
    const strike = (e: Enemy, mult: number) => { if (!e.dead) this.hurt(e, d.dmg! * pow * atk * mult, 'ability', this.rng.chance(run.stats.crit), a.id); };
    if (d.dmg) {
      if (d.target === 'chain') for (let i = 0; i < d.hits!; i++) { const live = byX.filter((e) => !e.dead); if (live.length) strike(live[i % live.length], 1); }
      else for (let i = 0; i < (d.hits ?? 1); i++) targets.forEach((e) => strike(e, 1));
      if (d.splash) byX.slice(1).forEach((e) => strike(e, d.splash!));
      if (d.burn) byX.forEach((e) => { e.burn = Math.max(e.burn, (d.burn! * pow * atk) / 3); e.burnT = 3; });
    }
    if (d.stun) targets.forEach((e) => this.stun(e, d.stun!));
    if (d.poison) targets.forEach((e) => { e.poison += (d.poison! * pow * atk) / POISON_TIME; e.poisonT = POISON_TIME; });
    if (d.healPct) this.heal(run.stats.maxHp * d.healPct * pow);
    if (d.shieldPct) { const n = Math.round(run.stats.maxHp * d.shieldPct * pow); this.hero.shield += n; this.events.push({ t: 'shield', n }); }
    return true;
  }

  private attackPower(): number {
    const { run } = this;
    return totalAtk(run.stats) * (has(run, 'mask') && run.hp < run.stats.maxHp / 2 ? 1.4 : 1);
  }
  private heal(n: number): void {
    const before = this.run.hp;
    this.run.hp = Math.min(this.run.stats.maxHp, before + n);
    if (this.run.hp - before >= 1) this.events.push({ t: 'heal', n: Math.round(this.run.hp - before) });
  }
  private stun(e: Enemy, dur: number): void {
    // Bosses shrug off repeated stuns, but a wind-up can always be interrupted.
    if (e.impact?.heavy) { e.impact = null; e.timer = e.def.interval * 0.6; this.events.push({ t: 'interrupt', uid: e.uid }); }
    if (e.def.boss) { if (e.stunLock > 0) return; dur *= 0.5; e.stunLock = 6; }
    e.stun = Math.max(e.stun, dur);
    this.events.push({ t: 'stun', uid: e.uid, dur });
  }
  private hurt(e: Enemy, raw: number, kind: HitKind, crit = false, ability?: AbilityId): number {
    if (e.dead) return 0;
    const s = this.run.stats;
    let dmg = raw * (crit ? s.critDmg / 100 : 1) * (e.def.boss ? 1 + s.bossDmg / 100 : 1);
    if (kind !== 'poison' && kind !== 'burn') dmg *= B.armorK / (B.armorK + (e.def.armor ?? 0));
    dmg = Math.max(1, Math.round(dmg));
    e.hp -= dmg;
    if (raw < MINION_WIPE) this.run.tally.bestHit = Math.max(this.run.tally.bestHit, dmg);
    this.events.push({ t: 'hit', uid: e.uid, dmg, crit, kind, ability });
    if (e.hp <= 0) {
      e.dead = true;
      const coins = gainCoins(this.run, e.coins) + e.stolen;
      this.run.coins += e.stolen;
      this.run.tally.kills++;
      this.events.push({ t: 'die', uid: e.uid, coins });
      if (e.def.boss) this.alive.forEach((m) => this.hurt(m, MINION_WIPE, 'shock'));
    }
    return dmg;
  }

  private heroAttack(): void {
    const { run } = this, s = run.stats, target = this.front();
    if (!target) return;
    const swings = this.rng.chance(s.multi % 100) ? 2 + Math.floor(s.multi / 100) : 1 + Math.floor(s.multi / 100);
    for (let i = 0; i < swings && !target.dead; i++) {
      const dmg = this.hurt(target, this.attackPower() * (0.9 + this.rng.next() * 0.2), 'attack', this.rng.chance(s.crit));
      if (s.lifesteal) this.heal((dmg * Math.min(B.lifestealCap, s.lifesteal)) / 100);
      if (s.poison) { target.poison += s.poison / POISON_TIME * 2; target.poisonT = POISON_TIME; }
      if (!target.dead && s.stunHit && this.rng.chance(Math.min(40, s.stunHit))) this.stun(target, 0.8);
    }
    if (++this.hero.attacks % 5 === 0 && has(run, 'orb')) {
      this.events.push({ t: 'shock' });
      this.alive.forEach((e) => this.hurt(e, this.attackPower() * 0.7, 'shock'));
    }
  }

  private hitHero(e: Enemy, mult: number, heavy: boolean): void {
    const { run, hero } = this, s = run.stats;
    if (this.done) return;
    if (this.rng.chance(Math.min(B.dodgeCap, s.dodge))) { this.events.push({ t: 'heroHit', uid: e.uid, dmg: 0, blocked: 0, dodged: true, heavy }); return; }
    const raw = Math.max(1, Math.round((e.atk * mult * (0.9 + this.rng.next() * 0.2) * B.armorK) / (B.armorK + s.armor)));
    const blocked = Math.min(hero.shield, raw);
    hero.shield -= blocked;
    run.hp -= raw - blocked;
    this.events.push({ t: 'heroHit', uid: e.uid, dmg: raw - blocked, blocked, dodged: false, heavy });
    if (raw > blocked) {
      if (e.def.poison) { hero.poison = Math.min(e.def.poison * 3, hero.poison + e.def.poison) * 1; hero.poisonT = 4; }
      if (e.def.steal) this.steal(e, e.def.steal);
    }
    if (s.thorns) this.hurt(e, s.thorns * (heavy ? 2 : 1), 'thorns');
    this.checkDeath();
  }
  private steal(e: Enemy, n: number): void {
    const got = Math.min(this.run.coins, n);
    if (!got) return;
    this.run.coins -= got; e.stolen += got;
    this.events.push({ t: 'steal', n: got, uid: e.uid });
  }
  private checkDeath(): void {
    const { run } = this;
    if (run.hp > 0 || this.done) return;
    if (has(run, 'phoenix') && !run.phoenixUsed) {
      run.phoenixUsed = true;
      run.hp = Math.round(run.stats.maxHp * 0.4);
      this.events.push({ t: 'revive' });
      return;
    }
    run.hp = 0;
    this.done = 'lose';
    this.events.push({ t: 'lose' });
  }

  step(dt = STEP): void {
    if (this.done) return;
    const { hero, run } = this, s = run.stats;
    this.time += dt; run.tally.seconds += dt;
    this.cds = this.cds.map((c) => Math.max(0, c - dt));
    if (s.regen) run.hp = Math.min(s.maxHp, run.hp + s.regen * dt);

    const front = this.front();
    const gap = front ? front.x - hero.x : 0;
    hero.moving = !!front && gap > B.hero.range + (front.def.boss ? 8 : 0) && (gap > 160 || front.x - hero.x <= front.def.range + 4);
    if (hero.moving) hero.x += B.hero.speed * dt;
    if (hero.impact > 0) {
      hero.impact -= dt;
      if (hero.impact <= 0) this.heroAttack();
    }
    hero.timer -= dt;
    if (hero.timer <= 0 && hero.impact <= 0 && front && !front.dead && gap <= B.hero.range + (front.def.boss ? 14 : 6)) {
      hero.timer = attackInterval(s);
      hero.impact = Math.min(0.15, hero.timer * 0.4);
      this.events.push({ t: 'swing' });
    }
    if (this.auto) this.autoCast();

    this.dotClock += dt;
    const tick = this.dotClock >= 0.5;
    if (tick) this.dotClock -= 0.5;
    let rank = 0;
    for (const e of this.alive.sort((a, b) => a.x - b.x)) this.stepEnemy(e, dt, tick, e.def.range > 60 ? 0 : rank++);
    if (hero.poisonT > 0) {
      hero.poisonT -= dt;
      if (tick) {
        const dmg = Math.max(1, Math.round(hero.poison * 0.5 * this.scale.atk));
        run.hp -= dmg;
        this.events.push({ t: 'heroHit', uid: 0, dmg, blocked: 0, dodged: false, heavy: false, kind: 'poison' });
        this.checkDeath();
      }
      if (hero.poisonT <= 0) hero.poison = 0;
    }
    if (!this.done && !this.alive.length) { this.done = 'win'; run.hp = Math.max(1, Math.round(run.hp)); this.events.push({ t: 'win' }); }
  }

  private stepEnemy(e: Enemy, dt: number, tick: boolean, rank: number): void {
    if (tick) {
      if (e.poisonT > 0) this.hurt(e, e.poison * 0.5, 'poison');
      if (e.burnT > 0) this.hurt(e, e.burn * 0.5, 'burn');
    }
    if (e.poisonT > 0 && (e.poisonT -= dt) <= 0) e.poison = 0;
    if (e.burnT > 0) e.burnT -= dt;
    if (e.dead || this.done) return;
    e.stunLock = Math.max(0, e.stunLock - dt);
    if (e.stun > 0) { e.stun -= dt; return; }
    const reach = e.def.range + rank * SPACING;
    const dist = e.x - this.hero.x;
    if (dist > reach) { e.x -= Math.min(e.def.speed * dt, dist - reach); if (dist > reach + 8) return; }

    if (e.impact) {
      e.impact.at -= dt;
      if (e.impact.at <= 0) {
        const im = e.impact;
        this.hitHero(e, im.mult, im.heavy);
        if (--im.hits > 0) im.at = 0.25; else e.impact = null;
      }
      return;
    }
    for (const sp of e.def.specials ?? []) {
      if (sp.kind === 'summon') sp.atHp.forEach((h, i) => {
        if (e.hp / e.maxHp <= h && !e.summons.includes(i)) {
          e.summons.push(i);
          for (let k = 0; k < sp.n; k++) this.spawn(sp.id, e.x + 30 + k * 22, B.summonHp);
        }
      });
      if (sp.kind === 'heal' && (e.specialT += dt) >= sp.every) {
        e.specialT = 0;
        this.alive.forEach((a) => {
          const n = Math.min(a.maxHp - a.hp, Math.round(a.maxHp * sp.pct));
          if (n > 0) { a.hp += n; this.events.push({ t: 'enemyHeal', uid: a.uid, n }); }
        });
      }
      if (sp.kind === 'spin' && (e.specialT += dt) >= sp.every * (e.hp < e.maxHp * 0.4 ? 0.7 : 1)) {
        e.specialT = 0;
        this.banditSpin(e);
        return;
      }
    }
    e.timer -= dt;
    if (e.timer > 0) return;
    e.timer = e.def.interval;
    e.attacks++;
    const heavy = e.def.specials?.find((x) => x.kind === 'heavy');
    if (heavy?.kind === 'heavy' && e.attacks % heavy.every === 0) {
      e.impact = { at: heavy.windup, mult: heavy.mult, heavy: true, hits: 1 };
      this.events.push({ t: 'windup', uid: e.uid, dur: heavy.windup });
    } else {
      e.impact = { at: e.def.range > 60 ? 0.45 : 0.25, mult: 1, heavy: false, hits: 1 };
      this.events.push({ t: 'enemySwing', uid: e.uid, heavy: false });
    }
  }

  private banditSpin(e: Enemy): void {
    const result = this.rng.weighted(Object.keys(BANDIT_SPINS) as (keyof typeof BANDIT_SPINS)[], (k) => BANDIT_SPINS[k].weight);
    this.events.push({ t: 'bossSpin', uid: e.uid, result });
    const r = BANDIT_SPINS[result];
    if ('mult' in r) {
      e.impact = { at: r.windup, mult: r.mult, heavy: true, hits: r.hits };
      this.events.push({ t: 'windup', uid: e.uid, dur: r.windup, label: r.name });
    } else if ('healPct' in r) {
      const n = Math.min(e.maxHp - e.hp, Math.round(e.maxHp * r.healPct));
      e.hp += n;
      this.events.push({ t: 'enemyHeal', uid: e.uid, n });
    } else this.steal(e, r.steal);
  }

  /** Simple on purpose: fires whatever is ready, only holding heals until hurt. */
  private autoCast(): void {
    for (let i = 0; i < this.cds.length; i++) {
      if (!this.ready(i)) continue;
      const id = this.run.abilities[i].id;
      if (id === 'holy' && this.run.hp > this.run.stats.maxHp * 0.7) continue;
      this.cast(i);
      return;
    }
  }
}
