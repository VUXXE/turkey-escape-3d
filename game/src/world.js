// 5-zone 3D world builder: Farmyard Coop, Autumn Corn Maze, Harvest Barn, Butcher Prep Porch, Thanksgiving Kitchen.
import { THREE } from '../vendor/three-bundle.min.js';
import { HALF_WIDTH, PLAYER_CFG, STAGES, TOTAL_LENGTH } from './config.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class GameWorld {
  constructor(scene, assets, sound, particles, hazards) {
    this.scene = scene;
    this.assets = assets;
    this.sound = sound;
    this.particles = particles;
    this.hazards = hazards;

    this.root = new THREE.Group();
    scene.add(this.root);

    this.colliders = [];
    this.covers = [];
    this.pickups = [];
    this.gates = [];
    this.time = 0;
  }

  clear() {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.colliders = [];
    this.covers = [];
    this.pickups = [];
    this.gates = [];
    this.time = 0;
  }

  build(seed = 1, chasers) {
    this.clear();
    chasers.clear();
    this.hazards.clear();
    this.particles.clear();
    this.particles.seedAmbientLeaves(42);
    const rng = mulberry32(seed);

    this.buildGroundAndWalls();
    this.buildZones(rng);
    this.buildPickupsAndKeys();
    this.buildHazards();
    this.buildGates();
    this.spawnChasers(chasers);
  }

  buildGroundAndWalls() {
    for (const s of STAGES) {
      this.addGroundBand(s.zStart, s.zEnd, s.groundHex, s.pathHex);
    }
    // Freedom Meadow beyond final gate
    this.addGroundBand(-TOTAL_LENGTH, -TOTAL_LENGTH - 36, 0x4b8f48, 0xd4a359);

    // Checkered kitchen tiles across Zone 5
    const tileDark = new THREE.MeshStandardMaterial({ color: 0xb8865c, roughness: 0.72 });
    const tileGeo = new THREE.PlaneGeometry(2.3, 2.3);
    tileGeo.rotateX(-Math.PI / 2);
    for (let z = -290; z > -358; z -= 4.8) {
      for (let x = -4.2; x <= 4.2; x += 4.2) {
        const tile = new THREE.Mesh(tileGeo, tileDark);
        tile.position.set(x + ((Math.round(z) % 2) * 1.4), 0.018, z);
        tile.receiveShadow = true;
        this.root.add(tile);
      }
    }

    // Warm wood-paneled kitchen walls + cabinets along Zone 5
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.78 });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.5, 72), wallMat);
    leftWall.position.set(-HALF_WIDTH - 0.2, 2.75, -324);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.5, 72), wallMat);
    rightWall.position.set(HALF_WIDTH + 0.2, 2.75, -324);
    this.root.add(leftWall, rightWall);

    for (let z = -294; z > -354; z -= 11) {
      this.placeProp('baseCabinet', -HALF_WIDTH + 1.0, z, Math.PI / 2, 1.35);
      this.placeProp('wallCabinet', -HALF_WIDTH + 0.7, z, Math.PI / 2, 1.35).position.y = 2.0;
      this.placeProp('baseCabinet', HALF_WIDTH - 1.0, z - 4, -Math.PI / 2, 1.35);
    }
    this.placeProp('fridgeFreezer', -HALF_WIDTH + 1.1, -304, Math.PI / 2, 1.25);
    this.placeProp('fridgeFreezer', HALF_WIDTH - 1.1, -334, -Math.PI / 2, 1.25);

    // Border fences across Zones 1-4
    for (let z = -2; z > -288; z -= 4.2) {
      this.placeProp('fence', -HALF_WIDTH + 0.35, z, Math.PI / 2, 1.0);
      this.placeProp('fence', HALF_WIDTH - 0.35, z, Math.PI / 2, 1.0);
    }
  }

  addGroundBand(zStart, zEnd, baseHex, pathHex) {
    const len = Math.abs(zEnd - zStart);
    const zMid = (zStart + zEnd) / 2;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(HALF_WIDTH * 2 + 12, len),
      new THREE.MeshStandardMaterial({ color: baseHex, roughness: 0.94 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, zMid);
    ground.receiveShadow = true;
    this.root.add(ground);

    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(10.0, len),
      new THREE.MeshStandardMaterial({ color: pathHex, roughness: 0.88 }),
    );
    path.rotation.x = -Math.PI / 2;
    path.position.set(0, 0.012, zMid);
    path.receiveShadow = true;
    this.root.add(path);
  }

  placeProp(key, x, z, rotY = 0, scale = 1, colliderSpec = null) {
    const mesh = this.assets.instantiate(key);
    mesh.position.set(x, 0, z);
    mesh.rotation.y = rotY;
    if (scale !== 1) mesh.scale.setScalar(scale);
    this.root.add(mesh);

    if (colliderSpec) {
      this.colliders.push({
        minX: x - colliderSpec.hw,
        maxX: x + colliderSpec.hw,
        minZ: z - colliderSpec.hd,
        maxZ: z + colliderSpec.hd,
        height: colliderSpec.h,
        climbable: Boolean(colliderSpec.climbable),
        blocksSight: Boolean(colliderSpec.blocksSight),
      });
    }
    return mesh;
  }

  addCoverPatch(key, x, z, count = 3) {
    for (let i = 0; i < count; i++) {
      const ox = (i - (count - 1) / 2) * 0.95;
      const oz = i % 2 === 0 ? 0.3 : -0.3;
      this.placeProp(key, x + ox, z + oz, i * 0.7, 1.05);
    }
    this.covers.push({ x, z, radius: 1.8 });
  }

  buildZones(rng) {
    // Zone 1: Farmyard Coop (0 to -72)
    this.placeProp('coop', 9.2, -16, -Math.PI * 0.45, 1.0, { hw: 1.6, hd: 1.6, h: 2.5, blocksSight: true });
    this.placeProp('tractor', -9.4, -22, Math.PI * 0.38, 1.05, { hw: 1.4, hd: 1.6, h: 2.2, blocksSight: true });
    this.placeProp('wheelbarrow', 5.4, -26, -0.5, 1.1);
    this.placeProp('pottedMums', -3.6, -12, 0, 1.1);
    this.placeProp('pottedMums', 3.6, -12, 0.4, 1.1);

    // Zone 2: Autumn Corn Maze (-72 to -144)
    this.placeProp('scarecrow', -5.4, -84, 0.4, 1.0);
    this.placeProp('scarecrow', 5.8, -124, -0.35, 1.0);
    const mazeWalls = [
      [-4.2, -88, 0], [4.4, -104, 0], [-4.0, -120, 0], [4.2, -134, 0],
    ];
    for (const [mx, mz, mr] of mazeWalls) {
      this.placeProp('cornMazeWall', mx, mz, mr, 1.0, { hw: 2.1, hd: 0.42, h: 2.35, blocksSight: true });
    }

    // Zone 3: Harvest Barn (-144 to -216)
    this.placeProp('barn', -10.2, -166, Math.PI * 0.48, 1.0, { hw: 2.9, hd: 3.3, h: 6.5, blocksSight: true });
    this.placeProp('silo', -10.2, -177, 0, 1.0, { hw: 1.5, hd: 1.5, h: 6.5, blocksSight: true });
    this.placeProp('barn', 10.2, -196, -Math.PI * 0.5, 1.0, { hw: 2.9, hd: 3.3, h: 6.5, blocksSight: true });
    this.placeProp('wheelbarrow', 6.0, -158, 0.8, 1.1);

    // Autumn trees across Zones 1-3 + Freedom Meadow
    const treePositions = [
      [-11, -10, 'mapleTree'], [11.2, -12, 'appleTree'], [10.8, -42, 'mapleTree'],
      [-11.5, -56, 'appleTree'], [11.0, -78, 'mapleTree'], [-11.2, -102, 'appleTree'],
      [11.4, -122, 'mapleTree'], [-11.0, -148, 'appleTree'], [11.2, -176, 'mapleTree'],
      [-6.2, -372, 'mapleTree'], [6.2, -374, 'appleTree'], [0, -384, 'mapleTree'],
    ];
    for (const [tx, tz, tKey] of treePositions) {
      this.placeProp(tKey, tx, tz, rng() * Math.PI * 2, 0.95 + rng() * 0.25, { hw: 0.7, hd: 0.7, h: 4.5, blocksSight: false });
    }

    // Corn Cover Patches
    const coverSpots = [
      [-4.2, -18], [4.6, -34], [-4.8, -54], [4.5, -96], [-4.6, -112], [4.8, -138], [-4.5, -160], [4.4, -186],
    ];
    for (const [cx, cz] of coverSpots) {
      this.addCoverPatch('cornCrop', cx, cz, 3);
    }

    // Climbable Hay Bales & Crates
    const hayBales = [
      [0.2, -21], [-2.5, -42], [2.4, -60], [0, -98], [-3.0, -130], [2.8, -156], [-2.5, -182], [2.8, -202],
    ];
    for (const [hx, hz] of hayBales) {
      this.placeProp('hayBale', hx, hz, 0, 1.25, { hw: 0.75, hd: 0.55, h: 0.92, climbable: true, blocksSight: true });
      this.covers.push({ x: hx, z: hz + 0.9, radius: 1.35 });
    }

    const fenceHurdles = [[-1.5, -28], [1.8, -50], [-1.4, -108], [1.6, -170]];
    for (const [fx, fz] of fenceHurdles) {
      this.placeProp('fence', fx, fz, 0, 1.0, { hw: 1.1, hd: 0.28, h: 1.15, climbable: false, blocksSight: false });
    }

    // Zone 4: Butcher Prep Porch (-216 to -288)
    const prepClusters = [[-4.8, -230], [4.8, -246], [-4.6, -264], [4.6, -278]];
    for (const [px, pz] of prepClusters) {
      this.placeProp('prepTable', px, pz, 0, 1.2, { hw: 0.95, hd: 0.65, h: 1.25, blocksSight: true });
      this.placeProp('crockerySet', px, pz, 0, 1.2).position.y = 1.25;
      this.covers.push({ x: px, z: pz + 1.05, radius: 1.35 });
    }
    this.placeProp('crate', -1.8, -238, 0.2, 1.15, { hw: 0.52, hd: 0.52, h: 1.1, climbable: true, blocksSight: true });
    this.placeProp('crate', 1.8, -258, -0.2, 1.15, { hw: 0.52, hd: 0.52, h: 1.1, climbable: true, blocksSight: true });

    // Zone 5: Thanksgiving Kitchen (-288 to -360)
    const islands = [[-4.6, -300], [4.8, -316], [-4.6, -334], [4.8, -348]];
    for (const [ix, iz] of islands) {
      this.placeProp('kitchenIsland', ix, iz, 0, 1.25, { hw: 1.3, hd: 0.68, h: 1.15, climbable: true, blocksSight: true });
      this.placeProp('kitchenSink', ix + 0.4, iz, 0, 1.0).position.y = 1.15;
      this.covers.push({ x: ix, z: iz + 1.1, radius: 1.45 });
      this.covers.push({ x: ix, z: iz - 1.1, radius: 1.45 });
    }
    // Grand Thanksgiving Dining Table centerpiece + crockery
    this.placeProp('diningTable', 0, -326, 0, 1.38, { hw: 1.5, hd: 0.8, h: 1.05, climbable: true, blocksSight: true });
    this.placeProp('crockerySet', -0.5, -326, 0.3, 1.3).position.y = 1.08;
    this.placeProp('pottedMums', 0.6, -326, 0, 0.7).position.y = 1.08;
  }

  buildPickupsAndKeys() {
    // 2 Golden Stage Keys per zone (10 keys total)
    const keys = [
      { x: -4.2, z: -32, stageId: 0 }, { x: 4.2, z: -58, stageId: 0 },
      { x: 4.0, z: -96, stageId: 1 }, { x: -4.0, z: -130, stageId: 1 },
      { x: -4.2, z: -168, stageId: 2 }, { x: 4.4, z: -202, stageId: 2 },
      { x: 4.2, z: -240, stageId: 3 }, { x: -4.2, z: -272, stageId: 3 },
      { x: -4.4, z: -308, stageId: 4 }, { x: 4.4, z: -344, stageId: 4 },
    ];
    for (const k of keys) this.spawnPickup(k.x, k.z, 'key', k.stageId);

    // 3 Secret Golden Feathers (bonus feats + 500 pts)
    this.spawnPickup(-7.4, -112, 'feather', 1);
    this.spawnPickup(7.2, -236, 'feather', 3);
    this.spawnPickup(-7.0, -330, 'feather', 4);

    // Cranberry Speed Boosts
    this.spawnPickup(0, -82, 'boost', 1);
    this.spawnPickup(0, -222, 'boost', 3);
    this.spawnPickup(0, -310, 'boost', 4);

    // Corn Cobs & Pumpkins
    for (let z = -12; z > -354; z -= 11) {
      const stageId = this.getStageId(z);
      const x = Math.sin(z * 0.17) * 3.1;
      const kind = Math.abs(Math.round(z)) % 4 === 0 ? 'pumpkin' : 'corn';
      this.spawnPickup(x, z, kind, stageId);
    }
  }

  spawnPickup(x, z, kind, stageId) {
    const group = new THREE.Group();
    if (kind === 'key') {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.11, 10, 20),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.75, metalness: 0.65, roughness: 0.25 }),
      );
      const cornCore = this.assets.instantiate('cornCob');
      cornCore.position.y = -0.25;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.42, 3.6, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
      );
      beam.position.y = 1.6;
      group.add(torus, cornCore, beam);
    } else if (kind === 'feather') {
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85, roughness: 0.2 }),
      );
      group.add(gem);
    } else if (kind === 'boost') {
      const orb = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.38, 0),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.75, roughness: 0.25 }),
      );
      group.add(orb);
    } else {
      const model = this.assets.instantiate(kind === 'pumpkin' ? 'pumpkin' : 'cornCob');
      model.scale.setScalar(kind === 'pumpkin' ? 1.05 : 1.25);
      group.add(model);
    }

    group.position.set(x, 0.55, z);
    this.root.add(group);
    this.pickups.push({ mesh: group, x, y: 0.55, z, kind, stageId, collected: false, phase: Math.random() * Math.PI * 2 });
  }

  buildHazards() {
    // Roasting Ovens
    const ovenSpecs = [
      { key: 'ovenClay', x: 5.0, z: -36, maxRadius: 3.0, period: 3.2, stageId: 0 },
      { key: 'dutchOven', x: -4.2, z: -102, maxRadius: 2.9, period: 2.8, stageId: 1 },
      { key: 'ovenClay', x: 4.8, z: -176, maxRadius: 3.3, period: 2.8, stageId: 2 },
      { key: 'ovenClay', x: -5.0, z: -206, maxRadius: 3.3, period: 2.6, stageId: 2 },
      { key: 'ovenRange', x: -5.4, z: -242, maxRadius: 3.4, period: 2.5, stageId: 3 },
      { key: 'ovenBuiltIn', x: 5.6, z: -268, maxRadius: 3.5, period: 2.4, stageId: 3 },
      { key: 'ovenBuiltIn', x: -6.2, z: -306, maxRadius: 3.7, period: 2.3, stageId: 4 },
      { key: 'ovenRange', x: 5.8, z: -322, maxRadius: 3.8, period: 2.2, stageId: 4 },
      { key: 'ovenBuiltIn', x: -5.6, z: -340, maxRadius: 3.8, period: 2.1, stageId: 4 },
      { key: 'ovenRange', x: 5.2, z: -352, maxRadius: 3.8, period: 2.0, stageId: 4 },
    ];
    for (const spec of ovenSpecs) {
      const mesh = this.placeProp(spec.key, spec.x, spec.z, spec.x < 0 ? Math.PI / 2 : -Math.PI / 2, 1.05, {
        hw: 0.72,
        hd: 0.72,
        h: 1.5,
        blocksSight: true,
      });
      if (spec.stageId === 4) {
        this.placeProp('extractorHood', spec.x, spec.z, spec.x < 0 ? Math.PI / 2 : -Math.PI / 2, 1.1).position.y = 2.0;
      }
      this.hazards.addOven(mesh, spec.x, spec.z, spec.maxRadius, spec.period, spec.stageId);
    }

    // Sweeping Knives & Cleavers
    const sweeps = [
      ['knife', -26, -7.5, 7.5, 6.4],
      ['knife', -56, 7.5, -7.5, 7.4],
      ['cleaver', -114, -8, 8, 8.2],
      ['knife', -154, 8, -8, 8.8],
      ['cleaver', -192, -8.5, 8.5, 9.4],
      ['cleaver', -234, 8.5, -8.5, 10.0],
      ['knife', -262, -8.5, 8.5, 10.6],
      ['cleaver', -298, 8.5, -8.5, 11.2],
      ['cleaver', -332, -8.5, 8.5, 11.8],
    ];
    sweeps.forEach(([key, z, sx, ex, spd], idx) => this.hazards.addSweepingBlade(key, z, sx, ex, spd, idx * 0.85));

    // Overhead Falling Butcher Cleavers (Zones 3-5)
    const drops = [
      [-1.5, -184, 3.6, 0.2], [2.0, -252, 3.2, 1.1], [-2.2, -276, 3.0, 2.0],
      [1.8, -312, 2.8, 0.6], [-1.8, -346, 2.7, 1.4],
    ];
    for (const [dx, dz, per, ph] of drops) this.hazards.addFallingKnife(dx, dz, per, ph);

    // Kickable Barrels placed near patrols!
    const barrels = [
      [1.6, -34], [-1.8, -106], [1.4, -162], [-1.6, -244], [1.8, -304],
    ];
    for (const [bx, bz] of barrels) this.hazards.addKickableBarrel(bx, bz);
  }

  buildGates() {
    for (const stage of STAGES) {
      const gz = stage.zEnd;
      const group = new THREE.Group();
      group.position.set(0, 0, gz);

      for (const xOff of [-9.5, -6.5, 6.5, 9.5]) {
        const wing = this.assets.instantiate('fence');
        wing.position.set(xOff, 0, 0);
        group.add(wing);
      }

      const doorLeft = this.assets.instantiate('gate');
      doorLeft.position.set(-1.7, 0, 0);
      const doorRight = this.assets.instantiate('gate');
      doorRight.position.set(1.7, 0, 0);
      doorRight.rotation.y = Math.PI;
      group.add(doorLeft, doorRight);

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.6 });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.16, 8, 24, Math.PI), beaconMat);
      arch.position.set(0, 0.4, 0);
      group.add(arch);

      this.root.add(group);
      this.gates.push({ stageId: stage.id, z: gz, group, doorLeft, doorRight, beaconMat, open: false, cleared: false });
    }
  }

  spawnChasers(chasers) {
    chasers.spawnChaser({
      kind: 'farmer',
      waypoints: [new THREE.Vector3(-4, 0, -24), new THREE.Vector3(4, 0, -38), new THREE.Vector3(0, 0, -54)],
      sightRange: 13,
      patrolSpeed: 3.1,
      chaseSpeed: 6.1,
      throwsKnives: true,
    });
    chasers.spawnChaser({
      kind: 'dog',
      waypoints: [new THREE.Vector3(4.5, 0, -84), new THREE.Vector3(-4.5, 0, -104), new THREE.Vector3(3.5, 0, -128)],
      sightRange: 12.5,
      patrolSpeed: 4.1,
      chaseSpeed: 6.8,
      throwsKnives: false,
    });
    chasers.spawnChaser({
      kind: 'farmer',
      waypoints: [new THREE.Vector3(-4.5, 0, -158), new THREE.Vector3(4.5, 0, -178), new THREE.Vector3(-3, 0, -198)],
      sightRange: 14,
      patrolSpeed: 3.4,
      chaseSpeed: 6.4,
      throwsKnives: true,
    });
    chasers.spawnChaser({
      kind: 'chef',
      waypoints: [new THREE.Vector3(4.5, 0, -230), new THREE.Vector3(-4.5, 0, -252), new THREE.Vector3(3.5, 0, -274)],
      sightRange: 14.8,
      patrolSpeed: 3.7,
      chaseSpeed: 6.7,
      throwsKnives: true,
    });
    chasers.spawnChaser({
      kind: 'chef',
      waypoints: [new THREE.Vector3(-4.5, 0, -304), new THREE.Vector3(4.5, 0, -324), new THREE.Vector3(-4, 0, -346)],
      sightRange: 15.5,
      patrolSpeed: 3.9,
      chaseSpeed: 7.0,
      throwsKnives: true,
    });
    chasers.spawnChaser({
      kind: 'farmer',
      waypoints: [new THREE.Vector3(4.5, 0, -314), new THREE.Vector3(-4.5, 0, -338), new THREE.Vector3(0, 0, -352)],
      sightRange: 15,
      patrolSpeed: 3.7,
      chaseSpeed: 6.8,
      throwsKnives: true,
    });
  }

  getStageId(z) {
    for (const s of STAGES) {
      if (z > s.zEnd) return s.id;
    }
    return STAGES.length - 1;
  }

  getSupportHeight(x, z, currentY, radius) {
    let support = 0;
    for (const c of this.colliders) {
      if (!c.climbable) continue;
      if (x + radius * 0.7 > c.minX && x - radius * 0.7 < c.maxX && z + radius * 0.7 > c.minZ && z - radius * 0.7 < c.maxZ) {
        if (currentY >= c.height - 0.35) support = Math.max(support, c.height);
      }
    }
    return support;
  }

  resolveHorizontal(pos, radius, isXAxis) {
    for (const c of this.colliders) {
      if (pos.y >= c.height - 0.15) continue;
      if (pos.x + radius > c.minX && pos.x - radius < c.maxX && pos.z + radius > c.minZ && pos.z - radius < c.maxZ) {
        if (isXAxis) {
          const leftDist = Math.abs((pos.x + radius) - c.minX);
          const rightDist = Math.abs(c.maxX - (pos.x - radius));
          pos.x = leftDist < rightDist ? c.minX - radius : c.maxX + radius;
        } else {
          const frontDist = Math.abs((pos.z + radius) - c.minZ);
          const backDist = Math.abs(c.maxZ - (pos.z - radius));
          pos.z = frontDist < backDist ? c.minZ - radius : c.maxZ + radius;
        }
      }
    }

    for (const g of this.gates) {
      if (g.open) continue;
      if (Math.abs(pos.z - g.z) < 0.75 + radius && pos.y < 1.8) {
        pos.z = pos.z > g.z ? g.z + 0.75 + radius : g.z - 0.75 - radius;
      }
    }
  }

  isInCover(pos, crouching) {
    if (!crouching) return false;
    for (const c of this.covers) {
      if (Math.hypot(pos.x - c.x, pos.z - c.z) <= c.radius) return true;
    }
    return false;
  }

  hasLineOfSight(from, to) {
    const steps = 6;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = from.x + (to.x - from.x) * t;
      const sz = from.z + (to.z - from.z) * t;
      for (const c of this.colliders) {
        if (!c.blocksSight) continue;
        if (sx > c.minX && sx < c.maxX && sz > c.minZ && sz < c.maxZ) return false;
      }
    }
    return true;
  }

  update(dt, player, hud) {
    this.time += dt;
    const currentStageId = this.getStageId(player.pos.z);

    for (const p of this.pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += (p.kind === 'key' || p.kind === 'feather' ? 2.4 : 1.7) * dt;
      p.mesh.position.y = p.y + Math.sin(this.time * 3.2 + p.phase) * 0.14;

      if (player.alive && !player.escaped && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 1.2 && Math.abs(player.pos.y - p.y) < 1.4) {
        p.collected = true;
        p.mesh.visible = false;
        player.pickups += 1;
        player.combo = Math.min(5, player.combo + 1);
        player.comboTimer = 4.5;
        player.dashEnergy = Math.min(100, player.dashEnergy + 24);

        if (p.kind === 'key') {
          player.keysInStage += 1;
          player.totalKeys += 1;
          const pts = 250 * player.combo;
          player.score += pts;
          this.sound.playPickup('key');
          this.particles.spawnPopup(p.mesh.position, `KEY +${pts}`, '#facc15');
          hud.flashBanner(`KEY ${player.keysInStage} / ${STAGES[p.stageId].keysNeeded} FOUND!`, 1.4);
        } else if (p.kind === 'feather') {
          player.goldenFeathers += 1;
          player.score += 500;
          this.sound.playPickup('key');
          this.particles.spawnPopup(p.mesh.position, 'GOLDEN FEATHER +500!', '#38bdf8');
          if (player.goldenFeathers >= 3) player.unlockFeat('Feather Collector');
        } else if (p.kind === 'boost') {
          player.boostTimer = PLAYER_CFG.boostDuration;
          player.score += 180;
          this.sound.playPickup('pumpkin');
          this.particles.spawnPopup(p.mesh.position, 'CRAN-BOOST SPEED!', '#fb7185');
        } else if (p.kind === 'pumpkin') {
          const pts = 120 * player.combo;
          player.score += pts;
          this.sound.playPickup('pumpkin');
          this.particles.spawnPopup(p.mesh.position, `+${pts} PUMPKIN`, '#fb923c');
        } else {
          const pts = 50 * player.combo;
          player.score += pts;
          this.sound.playPickup('corn');
        }
        if (player.pickups >= 15) player.unlockFeat('Corn Connoisseur');
      }
    }

    for (const g of this.gates) {
      if (!g.open && player.keysInStage >= STAGES[g.stageId].keysNeeded && g.stageId === currentStageId) {
        g.open = true;
        g.beaconMat.color.setHex(0x22c55e);
        this.sound.playStageClear();
        hud.flashBanner('ESCAPE GATE UNLOCKED!', 1.6);
      }
      if (g.open) {
        g.doorLeft.rotation.y += (-1.35 - g.doorLeft.rotation.y) * Math.min(1, 5 * dt);
        g.doorRight.rotation.y += (Math.PI + 1.35 - g.doorRight.rotation.y) * Math.min(1, 5 * dt);
      }
      if (!g.cleared && player.pos.z < g.z - 0.8 && g.stageId < STAGES.length - 1) {
        g.cleared = true;
        player.keysInStage = 0;
        hud.flashBanner(STAGES[g.stageId + 1].name, 1.8);
      }
    }

    if (player.pos.z <= -TOTAL_LENGTH - 1.5 && player.alive && !player.escaped) {
      player.escaped = true;
      if (player.timesSpotted === 0) player.unlockFeat('Ghost Turkey');
      player.score += 1000 + player.lives * 300;
      this.sound.playWin();
    }

    return currentStageId;
  }
}
