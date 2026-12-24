// What can be changed on a car in the garage: rims, stripes and aero parts. Looks only; nothing here
// changes how a car drives, so lap times, medals and challenges stay comparable.

export const RIM_DESIGNS = { stock: 'Original', split: 'Split', five: 'Five', six: 'Six', mesh: 'Mesh', turbine: 'Turbine', dish: 'Deep dish' };
export const RIM_COLORS = { silver: ['Silver', '#c9ccd0'], graphite: ['Graphite', '#565b61'], black: ['Black', '#1b1c1f'], gold: ['Gold', '#c8973a'], bronze: ['Bronze', '#8d5b36'], white: ['White', '#e9e7e1'], red: ['Red', '#b8271d'] };
export const STRIPES = { none: 'None', twin: 'Twin', centre: 'Centre', offset: 'Offset', side: 'Side', slash: 'Slash' };
export const STRIPE_COLORS = { auto: ['Matching', null], white: ['White', '#e8e6df'], black: ['Black', '#101114'], red: ['Red', '#c4231a'], gold: ['Gold', '#c99a2e'], blue: ['Blue', '#1f5fc4'], green: ['Green', '#2fae5e'] };
export const AERO = { stock: 'Original', sport: 'Sport', race: 'Race' };

export const STOCK = { rim: 'stock', rimColor: 'silver', stripe: 'none', stripeColor: 'auto', aero: 'stock' };
const CHOICES = { rim: RIM_DESIGNS, rimColor: RIM_COLORS, stripe: STRIPES, stripeColor: STRIPE_COLORS, aero: AERO };

/** Saved settings can come from another version: anything unknown becomes stock. */
export const cleanTune = (tune) => Object.fromEntries(Object.entries(STOCK).map(([key, stock]) => [key, Object.hasOwn(CHOICES[key], tune?.[key]) ? tune[key] : stock]));

const RIVALS = [
  {}, { stripe: 'centre', rim: 'six', rimColor: 'white' }, { aero: 'sport', rim: 'mesh', rimColor: 'gold' }, { stripe: 'side' },
  { stripe: 'twin', rim: 'five', rimColor: 'black' }, { aero: 'race', stripe: 'slash' }, { rim: 'turbine', rimColor: 'silver' },
  { stripe: 'offset', rim: 'dish', rimColor: 'graphite' }, { aero: 'sport', rim: 'five', rimColor: 'bronze' },
];
/** Every rival has a look of its own, always the same one. */
export const rivalTune = (slot) => ({ ...STOCK, ...RIVALS[slot % RIVALS.length] });
