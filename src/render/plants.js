// Every plant on the hillside. To add one: cut its picture with tools/assets/cut-plant.py, put the two
// files into assets/ and add a line here.
//   height  metres at scale 1          size  [smallest, largest] scale
//   zone    'forest' fills the slopes, 'edge' prefers the forest rim, 'verge' grows behind the
//           guardrail, 'grass' covers the strip right next to it
//   weight  share within its zone      grove true: grows in patches, absent in between
//   tint    how much the colour varies between plants
//   root    where the trunk stands in the picture, 0 left to 1 right; the middle if left out
//   turns   one card that follows the viewer, for trees too crooked for a star of cards

export const PLANTS = [
  { file: 'cedar', height: 13, size: [0.62, 1.3], zone: 'forest', weight: { touge: 10, forest: 9, coast: 2 }, tint: 0.3 },
  { file: 'pine', root: 0.354, height: 10, size: [0.65, 1.2], zone: 'forest', weight: { touge: 2.6, forest: 5, coast: 6 }, tint: 0.25 },
  { file: 'windpine', root: 0.168, turns: true, height: 8.5, size: [0.7, 1.25], zone: 'forest', weight: { touge: 0, forest: 0, coast: 6 }, tint: 0.25 },
  { file: 'beech', height: 12, size: [0.65, 1.2], zone: 'forest', weight: { touge: 2.4, forest: 4, coast: 1.2 }, tint: 0.3 },
  { file: 'momiji', height: 7, size: [0.65, 1.2], zone: 'edge', weight: { touge: 5, forest: 1.5, coast: 1.2 }, tint: 0.35 },
  { file: 'sakura', height: 7.5, size: [0.7, 1.2], zone: 'edge', weight: { touge: 5, forest: 0, coast: 6 }, grove: true, tint: 0.16 },
  { file: 'bamboo', height: 9.5, size: [0.75, 1.15], zone: 'edge', weight: { touge: 9, forest: 0, coast: 4 }, grove: true, tint: 0.2 },
  { file: 'bush', height: 1.9, size: [0.5, 1.15], zone: 'verge', weight: { touge: 3, forest: 5, coast: 5 }, tint: 0.3 },
  { file: 'azalea', height: 1.05, size: [0.6, 1.3], zone: 'verge', weight: { touge: 4, forest: 3, coast: 6 }, tint: 0.25 },
  { file: 'fern', height: 0.95, size: [0.6, 1.25], zone: 'verge', weight: { touge: 4, forest: 4, coast: 1.5 }, tint: 0.3 },
  { file: 'pampas', height: 2.1, size: [0.65, 1.15], zone: 'verge', weight: { touge: 5, forest: 2, coast: 7 }, grove: true, tint: 0.2 },
  { file: 'grass', height: 0.55, size: [0.7, 1.35], zone: 'grass', weight: { touge: 1, forest: 1, coast: 1 }, tint: 0.35 },
];
