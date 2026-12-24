// Authored circuits. Vertex format: [x, z, height, cornerRadius, { half, bank }?] in metres.
// `half` is half the asphalt width, `bank` adds banking (radians) toward the inside of that corner.
// Zone and start positions are fractional vertex indices (2.5 = halfway between vertices 2 and 3).

export const TRACKS = [
  {
    id: 'kurokami',
    name: 'Kurokami Pass',
    tagline: 'Five stacked hairpins down a wet mountain at night',
    hero: true,
    stop: 'KUROKAMI DRIVE-IN',
    half: 5.2,
    railGap: 1.3,
    transition: 4,
    bankGain: 1.6,
    bankMax: 0.06,
    start: 0.42,
    laps: 3,
    scenery: 'touge',
    vertices: [
      [0, 300, 4, 30],            // 0  final corner, onto the start straight
      [0, 66, 12, 70],            // 1  flat-out kink left
      [-74, -26, 19, 48],         // 2  climb begins
      [-58, -122, 26, 42],        // 3
      [-150, -182, 34, 34],       // 4  tightening left-right
      [-146, -278, 42, 36],       // 5
      [-52, -318, 49, 42],        // 6
      [26, -250, 55, 44],         // 7
      [112, -284, 60, 60],        // 8
      [204, -262, 64, 70],        // 9  rock shed
      [288, -318, 69, 42],        // 10
      [384, -300, 74, 17],        // 11 hairpin 1 in
      [388, -262, 74, 17],        // 12 hairpin 1 out
      [226, -246, 62, 17],        // 13 hairpin 2 in
      [222, -207, 60, 17],        // 14 hairpin 2 out
      [382, -212, 48, 17],        // 15 hairpin 3 in
      [386, -171, 46, 17],        // 16 hairpin 3 out
      [212, -158, 33, 17],        // 17 hairpin 4 in
      [208, -118, 31, 17],        // 18 hairpin 4 out
      [352, -107, 20, 18],        // 19 hairpin 5 in
      [356, -71, 18, 18],         // 20 hairpin 5 out
      [254, -34, 12, 48],         // 21 valley esses
      [226, 62, 9, 46],           // 22
      [292, 138, 7, 46],          // 23
      [262, 236, 5, 42],          // 24
      [166, 258, 4, 44],          // 25
      [108, 190, 3, 32],          // 26
      [58, 298, 3, 34],           // 27
    ],
    zones: [
      { type: 'shed', from: 8.55, to: 9.75 },
      { type: 'cliff', side: 'left', from: 4.6, to: 6.6 },
      { type: 'cliff', side: 'right', from: 22.2, to: 23.25 },
      { type: 'wall', side: 'right', from: 1.7, to: 2.7 },
      { type: 'drivein', side: 'right', from: 0.5, to: 0.72 },
      { type: 'torii', side: 'left', from: 21.45, to: 21.55 },
      { type: 'vending', side: 'left', from: 12.4, to: 12.5 },
      { type: 'petrol', side: 'left', from: 16.36, to: 16.42 },
      { type: 'vending', side: 'right', from: 23.45, to: 23.55 },
      { type: 'poles', side: 'left', from: 24.4, to: 27.6 },
      { type: 'poles', side: 'left', from: 0.12, to: 0.95 },
    ],
  },
  {
    id: 'shiomi',
    name: 'Shiomi Coast',
    tagline: 'Sea cliffs, a red bridge, a tunnel and the lighthouse cape',
    half: 5.4,
    railGap: 1.4,
    transition: 5,
    bankGain: 2,
    bankMax: 0.07,
    start: 0.42,
    laps: 2,
    scenery: 'coast',
    stop: 'SHIOMI HARBOUR',
    port: [486, 262],           // middle of the container quay
    vertices: [
      [318, -300, 7, 60],          // 0  onto the harbour straight
      [336, 110, 9, 110],          // 1  flat-out kink
      [284, 232, 13, 70],          // 2  fast esses out of town
      [330, 352, 20, 58],          // 3
      [246, 446, 27, 50],          // 4  turns onto the bridge
      [30, 430, 33, 80],           // 5  end of the red bridge
      [-70, 500, 38, 62],          // 6  into the tunnel
      [-196, 462, 43, 74],         // 7  out of the tunnel, sea ahead
      [-262, 372, 47, 44],         // 8  tightens
      [-410, 395, 55, 18],         // 9  hairpin 1 in
      [-415, 357, 57, 18],         // 10 hairpin 1 out
      [-268, 318, 63, 18],         // 11 hairpin 2 in
      [-268, 277, 64, 18],         // 12 hairpin 2 out
      [-436, 246, 61, 42],         // 13 lighthouse cape, highest corner
      [-476, 116, 52, 70],         // 14 downhill sweepers
      [-404, 6, 43, 58],           // 15
      [-458, -114, 34, 62],        // 16 gallery above the water
      [-392, -232, 25, 50],        // 17
      [-434, -342, 18, 44],        // 18
      [-336, -432, 13, 56],        // 19 back at sea level
      [-186, -396, 10, 76],        // 20
      [-58, -462, 8, 64],          // 21
      [62, -386, 7, 40],           // 22 old village, slow right-left
      [152, -458, 6, 38],          // 23
      [250, -428, 6, 46],          // 24
    ],
    zones: [
      { type: 'drivein', side: 'right', from: 0.5, to: 0.72 },
      { type: 'harbour', side: 'left', from: 0.12, to: 0.95 },
      { type: 'poles', side: 'right', from: 0.12, to: 0.95 },
      { type: 'bridge', from: 4.27, to: 4.8 },
      { type: 'tunnel', from: 5.75, to: 6.85 },
      { type: 'cliff', side: 'right', from: 8.15, to: 8.8 },
      { type: 'lighthouse', side: 'left', from: 12.98, to: 13.02 },
      { type: 'cliff', side: 'right', from: 13.5, to: 14.6 },
      { type: 'shed', from: 15.4, to: 16.5 },
      { type: 'wall', side: 'right', from: 17.2, to: 17.9 },
      { type: 'seafront', side: 'left', from: 19.5, to: 21.3 },
      { type: 'seatorii', side: 'left', from: 20.55, to: 20.6 },
      { type: 'village', side: 'right', from: 21.15, to: 24.97 },
      { type: 'vending', side: 'right', from: 22.45, to: 22.55 },
      { type: 'poles', side: 'right', from: 21.3, to: 24.6 },
    ],
  },
  {
    id: 'nordwald',
    name: 'Nordwald Ring',
    tagline: 'Fast wooded sweepers and a banked carousel',
    half: 5.6,
    railGap: 1.8,
    transition: 7,
    bankGain: 5,
    bankMax: 0.09,
    start: 0.5,
    laps: 2,
    scenery: 'forest',
    kerbs: true,
    vertices: [
      [0, 470, 20, 99],            // 0
      [0, -45, 26, 165],           // 1
      [123, -258, 36, 143],        // 2
      [78, -482, 30, 132],         // 3
      [213, -672, 16, 121],        // 4
      [448, -717, 8, 132],         // 5  compression
      [627, -605, 24, 77],         // 6
      [784, -683, 34, 88],         // 7
      [896, -582, 38, 38, { bank: 0.22 }], // 8 carousel in
      [842, -493, 36, 38, { bank: 0.22 }], // 9 carousel out
      [683, -470, 32, 121],        // 10
      [560, -325, 40, 110],        // 11
      [694, -146, 48, 121],        // 12
      [627, 67, 40, 143],          // 13
      [717, 291, 30, 121],         // 14
      [605, 470, 20, 77],          // 15
      [426, 403, 16, 88],          // 16
      [280, 526, 17, 77],          // 17
      [146, 448, 19, 51],          // 18
      [74, 582, 20, 51],           // 19
    ],
    zones: [
      { type: 'pits', side: 'right', from: 0.375, to: 0.55 },
      { type: 'grandstand', side: 'left', from: 0.4, to: 0.59 },
      { type: 'vending', side: 'right', from: 0.6, to: 0.7 },
      { type: 'timbered', side: 'left', from: 4.24, to: 4.77 },
      { type: 'timbered', side: 'right', from: 4.29, to: 4.72 },
    ],
  },
  {
    id: 'ardenne',
    name: 'Ardenne GT',
    tagline: 'Wide asphalt, a compression climb and one long straight',
    half: 7,
    railGap: 3,
    transition: 7,
    bankGain: 3,
    bankMax: 0.06,
    start: 0.55,
    laps: 2,
    scenery: 'forest',
    kerbs: true,
    vertices: [
      [0, 0, 12, 50],              // 0  onto the pit straight
      [0, -330, 14, 20],           // 1  tight right hairpin
      [62, -316, 12, 24],          // 2
      [92, 20, -10, 120],          // 3  downhill to the compression
      [150, 150, -12, 75],         // 4  left
      [130, 260, 8, 80],           // 5  right, climbing
      [190, 400, 26, 160],         // 6
      [260, 960, 38, 48],          // 7  end of the long straight
      [330, 1000, 38, 46],         // 8
      [352, 1110, 36, 52],         // 9
      [470, 1140, 32, 60],         // 10
      [545, 1010, 20, 62],         // 11 long right
      [440, 850, 10, 120],         // 12
      [500, 640, 0, 90],           // 13 double apex
      [400, 480, -6, 95],          // 14
      [440, 280, -8, 120],         // 15
      [330, 40, -4, 160],          // 16 flat-out left
      [250, -330, 6, 90],          // 17
      [120, -470, 11, 70],         // 18
      [-60, -440, 13, 50],         // 19
      [-90, -250, 13, 60],         // 20
      [-60, -110, 12, 30],         // 21 last chicane
      [-92, -40, 12, 26],          // 22
      [-70, 70, 12, 40],           // 23
    ],
    zones: [
      { type: 'vending', side: 'left', from: 0.3, to: 0.4 },
      { type: 'pits', side: 'right', from: 0.4, to: 0.68 },
      { type: 'grandstand', side: 'left', from: 0.43, to: 0.72 },
    ],
  },
];

export const getTrackDef = (id) => TRACKS.find((t) => t.id === id) ?? TRACKS[0];
