/** Permanent unlock track. Chips are earned by playing; each step opens once the total is reached. */
export interface Unlock { id: string; chips: number; name: string; desc: string }
export const UNLOCKS: Unlock[] = [
  { id: 'pocket', chips: 6, name: 'Pocket Change', desc: 'Start runs with +15 coins' },
  { id: 'rogue', chips: 18, name: 'Rogue', desc: 'New loadout: dagger reels' },
  { id: 'loadeddie', chips: 35, name: 'Loaded Die', desc: 'New relic can appear' },
  { id: 'wildshop', chips: 55, name: 'Wild Trade', desc: 'Shops can sell Wild symbols' },
  { id: 'mage', chips: 80, name: 'Mage', desc: 'New loadout: tome reels' },
  { id: 'anvil', chips: 110, name: 'Gilded Anvil', desc: 'New relic can appear' },
  { id: 'headstart', chips: 145, name: 'Head Start', desc: 'Jackpot meter starts half full' },
];
