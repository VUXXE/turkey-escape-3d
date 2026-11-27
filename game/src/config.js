// Game constants, stage parameters, and Polyfork 3D asset manifest for Gobble Breakout.

export const STEP = 1 / 60;
export const WORLD_WIDTH = 28;
export const HALF_WIDTH = WORLD_WIDTH / 2;
export const TOTAL_LENGTH = 264;

export const PLAYER_CFG = {
  radius: 0.55,
  walkSpeed: 7.4,
  crouchSpeed: 4.1,
  dashSpeed: 15.8,
  dashDuration: 0.28,
  dashCost: 34,
  dashRegen: 22,
  jumpVelocity: 9.6,
  gravity: 24,
  flutterGravity: 7.5,
  maxLives: 3,
  invulnDuration: 1.45,
  decoyCooldown: 2.2,
  decoyRadius: 16,
};

export const STAGES = [
  {
    id: 0,
    name: 'STAGE 1 · AUTUMN FARMYARD',
    zStart: 0,
    zEnd: -88,
    skyHex: 0xf4a261,
    fogHex: 0xe9a46b,
    groundHex: 0x6f7d3a,
    pathHex: 0x9c6b43,
    keysNeeded: 2,
  },
  {
    id: 1,
    name: 'STAGE 2 · HARVEST BARN ALLEY',
    zStart: -88,
    zEnd: -176,
    skyHex: 0xd97736,
    fogHex: 0xc96c38,
    groundHex: 0x5c5338,
    pathHex: 0x7c5033,
    keysNeeded: 2,
  },
  {
    id: 2,
    name: 'STAGE 3 · THANKSGIVING KITCHEN',
    zStart: -176,
    zEnd: -264,
    skyHex: 0x6b3e26,
    fogHex: 0x6e4129,
    groundHex: 0x734b34,
    pathHex: 0xd4b08c,
    keysNeeded: 2,
  },
];

// All GLB models sourced from lucas-martinic/polyfork-catalog (CC BY 4.0) and bundled locally.
export const MODEL_MANIFEST = {
  turkeyBase: { file: './assets/models/chicken-base.glb', targetHeight: 1.05 },
  farmer: { file: './assets/models/farmer-304a43.glb', targetHeight: 2.15 },
  chef: { file: './assets/models/carving-chef-102bf5.glb', targetHeight: 2.25 },
  dog: { file: './assets/models/farm-dog-723730.glb', targetHeight: 0.95 },
  knife: { file: './assets/models/knife-3d7947.glb', targetHeight: 1.05 },
  cleaver: { file: './assets/models/orcish-cleaver-7117ab.glb', targetHeight: 1.25 },
  ovenBuiltIn: { file: './assets/models/built-in-oven-housing-d292c6.glb', targetHeight: 2.4 },
  ovenRange: { file: './assets/models/commercial-range-a3b2d8.glb', targetHeight: 1.65 },
  ovenClay: { file: './assets/models/clay-bread-oven-860b06.glb', targetHeight: 1.95 },
  dutchOven: { file: './assets/models/camp-dutch-oven-843dda.glb', targetHeight: 0.72 },
  cornCob: { file: './assets/models/corn-cob-769fd8.glb', targetHeight: 0.65 },
  pumpkin: { file: './assets/models/pumpkin-5f977e.glb', targetHeight: 0.78 },
  cornCrop: { file: './assets/models/corn-crop-b71f2f.glb', targetHeight: 2.1 },
  hayBale: { file: './assets/models/hay-bale-079e8c.glb', targetHeight: 0.92 },
  fence: { file: './assets/models/wooden-fence-section-d72055.glb', targetHeight: 1.25 },
  gate: { file: './assets/models/farm-gate-8ab320.glb', targetHeight: 1.65 },
  barn: { file: './assets/models/red-barn-d41683.glb', targetHeight: 6.5 },
  coop: { file: './assets/models/chicken-coop-371f97.glb', targetHeight: 2.6 },
  silo: { file: './assets/models/grain-silo-58ca67.glb', targetHeight: 6.8 },
  scarecrow: { file: './assets/models/scarecrow-334079.glb', targetHeight: 2.2 },
  appleTree: { file: './assets/models/apple-tree-ef0ba0.glb', targetHeight: 4.1 },
  mapleTree: { file: './assets/models/maple-tree-65fa12.glb', targetHeight: 5.5 },
  crate: { file: './assets/models/wooden-crate-e46521.glb', targetHeight: 1.05 },
  barrel: { file: './assets/models/barrel-aadc94.glb', targetHeight: 1.15 },
  kitchenIsland: { file: './assets/models/kitchen-island-47f4c8.glb', targetHeight: 1.15 },
  prepTable: { file: './assets/models/stainless-prep-table-5254d2.glb', targetHeight: 1.3 },
  diningTable: { file: './assets/models/dining-table-7af83a.glb', targetHeight: 1.1 },
};
