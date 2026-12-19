// Ember Coast Courier — shared constants and course definitions.
// World units are metres-ish: x east, z north, y up. The island is centred
// near the origin; the runway runs north-south on the flat south shore.

export const W = 1280;
export const H = 800;

export const RUNWAY = {
  x: -260,          // centreline x
  z0: -1500,        // south threshold
  z1: -760,         // north end
  halfWidth: 26,
  heading: 0,       // land flying north (heading 0 = north)
};

export const TOWN = { x: 120, z: -1080 };
export const LIGHTHOUSE = { x: -720, z: -1320 };
export const WINDMILL = { x: 640, z: -260 };

// Checkpoint rings per course: [x, y(altitude metres), z]. Every course ends
// by lining the pilot up south of the runway for a northbound landing.
export const COURSES = [
  {
    name: 'Dawn Run', sub: '6 rings · gentle intro', time: 150, wind: 0,
    start: { x: -260, y: 300, z: -2300, heading: 0 },
    rings: [
      [-260, 260, -1750], [180, 300, -1250], [620, 340, -760],
      [420, 380, -180], [-160, 340, 60], [-560, 300, -520],
    ],
  },
  {
    name: 'Harbour Circuit', sub: '9 rings · around the coast', time: 180, wind: 0.35,
    start: { x: -260, y: 320, z: -2350, heading: 0 },
    rings: [
      [-640, 240, -1560], [-980, 300, -760], [-760, 420, 60],
      [-180, 480, 520], [520, 440, 460], [980, 340, -60],
      [860, 280, -820], [300, 300, -1330], [-420, 280, -1830],
    ],
  },
  {
    name: 'Ember Final', sub: '12 rings · crosswind gusts', time: 200, wind: 1,
    start: { x: -260, y: 340, z: -2400, heading: 0 },
    rings: [
      [-260, 220, -1800], [340, 260, -1420], [820, 330, -980],
      [1080, 420, -320], [760, 520, 300], [120, 560, 640],
      [-560, 520, 420], [-1020, 430, -140], [-900, 330, -860],
      [-420, 280, -1330], [140, 300, -1720], [-300, 260, -2050],
    ],
  },
];

export const PLANE = {
  minSpeed: 38,      // knots; below this the wing stalls
  maxSpeed: 175,     // knots at full throttle + boost
  cruiseSpeed: 112,
  ringRadius: 58,    // metres
};
