import type { EventDef } from '../core/types';

/** What the trader calls out when you walk up. */
export const SHOP_HAILS = ['Psst! Fresh wares!', 'Coins for a friend?', 'Everything must go!'];
export const EVENTS: EventDef[] = [
  { id: 'fountain', name: 'Moonlit Fountain', text: 'Clear water glows in a cracked basin.', options: [
    { label: 'Drink', desc: 'Heal 40% HP', effects: [{ op: 'heal', pct: 0.4 }], result: 'Cool, clean, slightly magical.' },
    { label: 'Make a wish', desc: 'Pay 15: +5% nudge luck', coins: 15, effects: [{ op: 'mod', mods: { luck: 5 } }], result: 'The coin winks at you.' },
  ] },
  { id: 'chest', name: 'Cursed Chest', text: 'Something precious inside. Something angry, too.', options: [
    { label: 'Open it', desc: 'Pick a relic, add a Skull to the reels', effects: [{ op: 'addSymbol', id: 'skull' }, { op: 'reward', pool: 'relic', tier: 'pair' }], result: 'A skull rattles into your reels.' },
    { still: true, label: 'Walk away', desc: 'Gain 10 coins from the floor', effects: [{ op: 'coins', n: 10 }], result: 'Wise. Boring, but wise.' },
  ] },
  { id: 'smith', hail: 'Ah. A warm one.', name: 'Ghost Smith', text: '"Bring me something to hammer, warm one."', options: [
    { label: 'Offer a symbol', desc: 'Gild one reel symbol', effects: [{ op: 'pick', kind: 'gild' }], result: 'It gleams.' },
    { label: 'Offer your blade', desc: '+3 attack', effects: [{ op: 'mod', mods: { atk: 3 } }], result: 'Sharper than sin.' },
  ] },
  { id: 'gambler', hail: 'Care for a game?', name: 'Dead Gambler', text: 'A skeleton shuffles cards that are not there.', options: [
    { label: 'Bet 25', desc: '55%: win 65 coins', coins: 25, gamble: { p: 0.55, win: [{ op: 'coins', n: 65 }], lose: [], winText: 'You win! He looks pale.', loseText: 'The house always wins.' } },
    { label: 'Ask for tips', desc: 'Jackpot meter +4', effects: [{ op: 'meter', n: 4 }], result: '"It is due. It is always due."' },
  ] },
  { id: 'altar', name: 'Blood Altar', text: 'The bowl is empty. It would rather not be.', options: [
    { label: 'Give blood', desc: 'Lose 25% HP, add a Wild to the reels', effects: [{ op: 'hurt', pct: 0.25 }, { op: 'addSymbol', id: 'wild' }], result: 'The reels shiver with colour.' },
    { still: true, label: 'Pray', desc: '+10 max HP', effects: [{ op: 'mod', mods: { maxHp: 10 } }], result: 'A small, warm feeling.' },
  ] },
  { id: 'tinker', hail: 'Oh! A customer!', name: 'Lost Tinker', text: '"Loose reel, eh? I can fix that. Or copy it!"', options: [
    { label: 'Remove', desc: 'Remove one reel symbol', effects: [{ op: 'pick', kind: 'remove' }], result: 'Clunk. Gone.' },
    { label: 'Copy', desc: 'Duplicate one reel symbol', effects: [{ op: 'pick', kind: 'copy' }], result: 'Now there are two of them.' },
  ] },
  { id: 'library', name: 'Drowned Library', text: 'Most of the books are soup. Not all.', options: [
    { label: 'Read', desc: 'Choose an ability reward', effects: [{ op: 'reward', pool: 'tome', tier: 'pair' }], result: 'You feel smarter and damper.' },
    { label: 'Take shelves', desc: 'Add a golden Tome to the reels', effects: [{ op: 'addSymbol', id: 'tome', gold: true }], result: 'It hums on the strip.' },
  ] },
  { id: 'token', name: 'Token Pile', text: 'Old slot tokens, still warm.', options: [
    { label: 'Pocket them', desc: '2 extra free spins at the next stop', effects: [{ op: 'spins', n: 2 }], result: 'Jingle jingle.' },
    { label: 'Melt them', desc: 'Gain 30 coins', effects: [{ op: 'coins', n: 30 }], result: 'Hot money.' },
  ] },
];
export const EVENT = Object.fromEntries(EVENTS.map((e) => [e.id, e])) as Record<string, EventDef>;
