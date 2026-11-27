// 3-stage 3D world builder: Farmyard, Harvest Barn Alley, Thanksgiving Kitchen, hazards, stealth cover, and gates.
import { THREE } from '../vendor/three-bundle.min.js';
import { HALF_WIDTH, STAGES, TOTAL_LENGTH } from './config.js';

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
  constructor(scene, assets, sound) {
    this.scene = scene;
    this.assets = assets;
    this.sound = sound;

    this.root = new THREE.Group();
    scene.add(this.root);

    this.colliders = []; // { minX, maxX, minZ, maxZ, height, climbable, blocksSight }
    this.covers = [];    // { x, z, radius }
    this.pickups = [];   // { mesh, x, y, z, kind, stageId, collected, phase }
    this.ovens = [];     // { mesh, ring, glow, x, z, maxRadius, period, phase, stageId }
    this.bladeTraps = []; // { mesh, telegraph, axis, startX, endX, z, speed, phase, radius }
    this.gates = [];     // { stageId, z, group, doorLeft, doorRight, beaconMat, open }
    this.time = 0;
  }

  clear() {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.colliders = [];
    this.covers = [];
    this.pickups = [];
    this.ovens = [];
    this.bladeTraps = [];
    this.gates = [];
    this.time = 0;
  }

  build(seed = 1, chasers) {
    this.clear();
    chasers.clear();
    const rng = mulberry32(seed);

    this.buildGroundAndWalls();
    this.buildStageScenery(rng);
    this.buildPickupsAndKeys();
    this.buildOvensAndKnives();
    this.buildGates();
    this.spawnChasers(chasers);
  }

  buildGroundAndWalls() {
    // Stage 1 ground (Autumn Farmyard)
    this.addGroundBand(0, -88, 0x6f7d3a, 0x9c6b43);
    // Stage 2 ground (Barn Alley)
    this.addGroundBand(-88, -176, 0x5c5338, 0x7c5033);
    // Stage 3 ground (Thanksgiving Kitchen checkered floor)
    this.addGroundBand(-176, -264, 0x3b2820, 0xc29b72);
    // Freedom Meadow beyond final gate
    this.addGroundBand(-264, -296, 0x4b8f48, 0xd4a359);

    // Kitchen interior walls around Stage 3.
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.78 });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.5, 88), wallMat);
    leftWall.position.set(-HALF_WIDTH - 0.2, 2.75, -220);
    leftWall.receiveShadow = true;
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.5, 88), wallMat);
    rightWall.position.set(HALF_WIDTH + 0.2, 2.75, -220);
    rightWall.receiveShadow = true;
    this.root.add(leftWall, rightWall);

    // Farm border fences along Stage 1 & 2.
    for (let z = -2; z > -176; z -= 4.2) {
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
      new THREE.PlaneGeometry(9.5, len),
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
      const oz = (i % 2 === 0 ? 0.3 : -0.3);
      this.placeProp(key, x + ox, z + oz, i * 0.7, 1.05);
    }
    this.covers.push({ x, z, radius: 1.75 });
  }

  buildStageScenery(rng) {
    // Stage 1: Autumn Farmyard landmarks & stealth cover
    this.placeProp('barn', -10.5, -24, Math.PI * 0.48, 1.0, { hw: 2.9, hd: 3.3, h: 6.5, blocksSight: true });
    this.placeProp('silo', -10.5, -34, 0, 1.0, { hw: 1.5, hd: 1.5, h: 6.5, blocksSight: true });
    this.placeProp('coop', 9.5, -18, -Math.PI * 0.45, 1.0, { hw: 1.6, hd: 1.6, h: 2.5, blocksSight: true });
    this.placeProp('scarecrow', -5.5, -42, 0.4, 1.0);
    this.placeProp('scarecrow', 6.2, -62, -0.35, 1.0);

    // Autumn trees framing Stage 1 & 2
    const treePositions = [
      [-11, -10, 'mapleTree'], [11.2, -12, 'appleTree'], [10.8, -40, 'mapleTree'],
      [-11.5, -56, 'appleTree'], [11.0, -74, 'mapleTree'], [-11.2, -98, 'mapleTree'],
      [11.4, -118, 'appleTree'], [-11.0, -142, 'mapleTree'], [11.2, -162, 'mapleTree'],
      [-6.5, -276, 'mapleTree'], [6.5, -278, 'appleTree'],
    ];
    for (const [tx, tz, tKey] of treePositions) {
      this.placeProp(tKey, tx, tz, rng() * Math.PI * 2, 0.95 + rng() * 0.25, { hw: 0.7, hd: 0.7, h: 4.5, blocksSight: false });
    }

    // Hay bales (jumpable obstacles + stealth cover) & Corn crops (stealth cover)
    const stage1Covers = [
      [-4.2, -16], [4.5, -26], [-4.8, -36], [4.0, -48], [-3.8, -60], [5.2, -72],
    ];
    for (const [cx, cz] of stage1Covers) {
      this.addCoverPatch('cornCrop', cx, cz, 3);
    }

    const hayBales = [
      [0.2, -19], [-2.5, -31], [2.4, -44], [0, -56], [-3.2, -68], [3.0, -78],
      [-2.2, -102], [2.6, -116], [0, -132], [-3.4, -148], [3.2, -162],
    ];
    for (const [hx, hz] of hayBales) {
      this.placeProp('hayBale', hx, hz, 0, 1.25, { hw: 0.75, hd: 0.55, h: 0.92, climbable: true, blocksSight: true });
      this.covers.push({ x: hx, z: hz + 0.9, radius: 1.35 });
    }

    // Low wooden fences in path to jump/flutter over
    const fenceHurdles = [
      [-1.5, -24], [1.8, -51], [-1.2, -74], [1.4, -110], [-1.6, -142],
    ];
    for (const [fx, fz] of fenceHurdles) {
      this.placeProp('fence', fx, fz, 0, 1.0, { hw: 1.1, hd: 0.28, h: 1.15, climbable: false, blocksSight: false });
    }

    // Stage 2: Barn Alley crates, barrels, corn cover, barn/coop structures
    this.placeProp('barn', 10.2, -124, -Math.PI * 0.5, 1.0, { hw: 2.9, hd: 3.3, h: 6.5, blocksSight: true });
    this.placeProp('coop', -9.8, -148, Math.PI * 0.5, 1.0, { hw: 1.6, hd: 1.6, h: 2.5, blocksSight: true });

    const stage2Covers = [
      [4.4, -98], [-4.8, -112], [5.0, -128], [-4.6, -144], [4.5, -160],
    ];
    for (const [cx, cz] of stage2Covers) {
      this.addCoverPatch('cornCrop', cx, cz, 3);
    }

    const crateClusters = [
      [-5.5, -96], [5.8, -108], [-2.2, -124], [2.8, -138], [-5.2, -154], [5.2, -166],
    ];
    for (const [bx, bz] of crateClusters) {
      this.placeProp('crate', bx, bz, 0.2, 1.15, { hw: 0.52, hd: 0.52, h: 1.1, climbable: true, blocksSight: true });
      this.placeProp('barrel', bx + 1.05, bz + 0.2, 0, 1.0, { hw: 0.52, hd: 0.52, h: 1.1, climbable: true, blocksSight: true });
    }

    // Stage 3: Thanksgiving Kitchen islands, prep tables, dining table
    const islands = [
      [-4.8, -190], [4.8, -204], [-4.6, -220], [4.8, -236], [0, -248],
    ];
    for (const [ix, iz] of islands) {
      this.placeProp('kitchenIsland', ix, iz, 0, 1.25, { hw: 1.3, hd: 0.68, h: 1.15, climbable: true, blocksSight: true });
      this.covers.push({ x: ix, z: iz + 1.1, radius: 1.45 });
      this.covers.push({ x: ix, z: iz - 1.1, radius: 1.45 });
    }

    const prepTables = [
      [9.4, -196], [-9.4, -212], [9.4, -228], [-9.4, -244],
    ];
    for (const [px, pz] of prepTables) {
      this.placeProp('prepTable', px, pz, Math.PI / 2, 1.2, { hw: 0.65, hd: 1.1, h: 1.25, blocksSight: true });
    }

    // Grand Thanksgiving Dining Table centerpiece in Stage 3!
    this.placeProp('diningTable', 0, -228, 0, 1.35, { hw: 1.5, hd: 0.8, h: 1.05, climbable: true, blocksSight: true });
  }

  buildPickupsAndKeys() {
    // 2 Golden Stage Keys per stage (placed along exciting side/main routes with glowing beacons)
    const keys = [
      { x: -4.2, z: -34, stageId: 0 },
      { x: 4.5, z: -66, stageId: 0 },
      { x: 4.2, z: -116, stageId: 1 },
      { x: -4.4, z: -152, stageId: 1 },
      { x: -4.8, z: -202, stageId: 2 },
      { x: 4.8, z: -240, stageId: 2 },
    ];
    for (const k of keys) {
      this.spawnPickup(k.x, k.z, 'key', k.stageId);
    }

    // Corn Cobs & Bonus Pumpkins along the route
    const cornPoints = [
      [0, -10], [0, -14], [-2.5, -22], [2.5, -28], [0, -38], [-3.5, -46], [3.2, -54], [0, -64], [0, -76],
      [-2.8, -96], [2.6, -104], [0, -114], [-3.5, -126], [3.5, -134], [0, -146], [-2.4, -158], [2.4, -168],
      [-2.2, -184], [2.2, -194], [0, -208], [-3.2, -216], [3.2, -224], [0, -236], [-2.5, -244], [2.5, -254],
    ];
    cornPoints.forEach(([cx, cz], idx) => {
      const stageId = cz > -88 ? 0 : cz > -176 ? 1 : 2;
      const kind = idx % 5 === 3 ? 'pumpkin' : 'corn';
      this.spawnPickup(cx, cz, kind, stageId);
    });
  }

  spawnPickup(x, z, kind, stageId) {
    const group = new THREE.Group();
    if (kind === 'key') {
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.11, 10, 20),
        new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xb45309, emissiveIntensity: 0.7, metalness: 0.65, roughness: 0.25 }),
      );
      const cornCore = this.assets.instantiate('cornCob');
      cornCore.position.y = -0.25;
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.42, 3.6, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
      );
      beam.position.y = 1.6;
      group.add(torus, cornCore, beam);
    } else {
      const model = this.assets.instantiate(kind === 'pumpkin' ? 'pumpkin' : 'cornCob');
      model.scale.setScalar(kind === 'pumpkin' ? 1.05 : 1.25);
      group.add(model);
    }

    group.position.set(x, 0.55, z);
    this.root.add(group);
    this.pickups.push({ mesh: group, x, y: 0.55, z, kind, stageId, collected: false, phase: Math.random() * Math.PI * 2 });
  }

  buildOvensAndKnives() {
    // Roasting Ovens (glowing fiery ovens that pulse heat-wave danger rings!)
    const ovenSpecs = [
      { key: 'ovenClay', x: 5.5, z: -38, maxRadius: 3.1, period: 3.2, stageId: 0 },
      { key: 'ovenClay', x: -5.2, z: -64, maxRadius: 3.2, period: 3.0, stageId: 0 },
      { key: 'dutchOven', x: 0, z: -120, maxRadius: 3.0, period: 2.7, stageId: 1 },
      { key: 'ovenClay', x: -5.8, z: -146, maxRadius: 3.4, period: 2.8, stageId: 1 },
      { key: 'ovenBuiltIn', x: -7.5, z: -196, maxRadius: 3.6, period: 2.5, stageId: 2 },
      { key: 'ovenRange', x: 6.2, z: -214, maxRadius: 3.7, period: 2.4, stageId: 2 },
      { key: 'ovenBuiltIn', x: -6.2, z: -234, maxRadius: 3.7, period: 2.3, stageId: 2 },
      { key: 'ovenRange', x: 5.8, z: -252, maxRadius: 3.8, period: 2.2, stageId: 2 },
    ];

    for (const spec of ovenSpecs) {
      const mesh = this.placeProp(spec.key, spec.x, spec.z, spec.x < 0 ? Math.PI / 2 : -Math.PI / 2, 1.05, {
        hw: 0.72,
        hd: 0.72,
        h: 1.5,
        blocksSight: true,
      });

      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.45, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.85 }),
      );
      glow.position.set(spec.x, 0.65, spec.z);
      this.root.add(glow);

      const ringGeo = new THREE.RingGeometry(0.82, 1.0, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xff6b1a,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(spec.x, 0.06, spec.z);
      this.root.add(ring);

      this.ovens.push({
        mesh,
        glow,
        ring,
        ringMat,
        x: spec.x,
        z: spec.z,
        maxRadius: spec.maxRadius,
        period: spec.period,
        phase: Math.random() * spec.period,
        stageId: spec.stageId,
      });
    }

    // Sweeping Carving Knives & Cleavers across lanes with floor telegraph ribbons!
    const traps = [
      { key: 'knife', z: -29, startX: -7.5, endX: 7.5, speed: 6.5 },
      { key: 'knife', z: -58, startX: 7.5, endX: -7.5, speed: 7.6 },
      { key: 'cleaver', z: -106, startX: -8, endX: 8, speed: 8.2 },
      { key: 'knife', z: -136, startX: 8, endX: -8, speed: 9.0 },
      { key: 'cleaver', z: -164, startX: -8.5, endX: 8.5, speed: 9.5 },
      { key: 'cleaver', z: -188, startX: 8.5, endX: -8.5, speed: 10.2 },
      { key: 'knife', z: -206, startX: -8.5, endX: 8.5, speed: 10.8 },
      { key: 'cleaver', z: -224, startX: 8.5, endX: -8.5, speed: 11.4 },
      { key: 'cleaver', z: -242, startX: -8.5, endX: 8.5, speed: 12.0 },
    ];

    traps.forEach((t, idx) => {
      const blade = this.assets.instantiate(t.key);
      blade.scale.setScalar(1.35);
      blade.position.set(t.startX, 0.72, t.z);
      this.root.add(blade);

      const width = Math.abs(t.endX - t.startX);
      const telegraph = new THREE.Mesh(
        new THREE.PlaneGeometry(width, 0.5),
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }),
      );
      telegraph.rotation.x = -Math.PI / 2;
      telegraph.position.set((t.startX + t.endX) / 2, 0.04, t.z);
      this.root.add(telegraph);

      this.bladeTraps.push({
        mesh: blade,
        telegraph,
        startX: t.startX,
        endX: t.endX,
        z: t.z,
        speed: t.speed,
        phase: idx * 0.85,
        radius: t.key === 'cleaver' ? 0.72 : 0.58,
      });
    });
  }

  buildGates() {
    for (const stage of STAGES) {
      const gz = stage.zEnd;
      const group = new THREE.Group();
      group.position.set(0, 0, gz);

      // Left and right fence wings leaving a 6-unit center gate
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

      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.55 });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.16, 8, 24, Math.PI), beaconMat);
      arch.position.set(0, 0.4, 0);
      group.add(arch);

      this.root.add(group);
      this.gates.push({ stageId: stage.id, z: gz, group, doorLeft, doorRight, beaconMat, open: false });
    }
  }

  spawnChasers(chasers) {
    // Stage 1: Farmer + Farm Dog
    chasers.spawnChaser({
      kind: 'farmer',
      waypoints: [new THREE.Vector3(-4, 0, -24), new THREE.Vector3(4, 0, -34), new THREE.Vector3(0, 0, -48)],
      sightRange: 13,
      patrolSpeed: 3.1,
      chaseSpeed: 6.1,
      throwsKnives: true,
    });
    chasers.spawnChaser({
      kind: 'dog',
      waypoints: [new THREE.Vector3(5, 0, -56), new THREE.Vector3(-5, 0, -68), new THREE.Vector3(3, 0, -80)],
      sightRange: 12,
      patrolSpeed: 4.0,
      chaseSpeed: 6.8,
      throwsKnives: false,
    });

    // Stage 2: Farmer + Carving Chef
    chasers.spawnChaser({
      kind: 'farmer',
      waypoints: [new THREE.Vector3(-5, 0, -104), new THREE.Vector3(5, 0, -118), new THREE.Vector3(-3, 0, -132)],
      sightRange: 14,
      patrolSpeed: 3.4,
      chaseSpeed: 6.4,
      throwsKnives: true,
    });
    chasers.spawnChaser({
      kind: 'chef',
      waypoints: [new THREE.Vector3(4, 0, -142), new THREE.Vector3(-5, 0, -156), new THREE.Vector3(4, 0, -168)],
      sightRange: 14.5,
      patrolSpeed: 3.6,
      chaseSpeed: 6.6,
      throwsKnives: true,
    });

    // Stage 3: Kitchen Carving Chef + Farmer cornering team
    chasers.spawnChaser({
      kind: 'chef',
      waypoints: [new THREE.Vector3(-5, 0, -194), new THREE.Vector3(5, 0, -208), new THREE.Vector3(-4, 0, -222)],
      sightRange: 15.5,
      patrolSpeed: 3.8,
      chaseSpeed: 6.9,
      throwsKnives: true,
    });
    chasers.spawnChaser({
      kind: 'farmer',
      waypoints: [new THREE.Vector3(5, 0, -234), new THREE.Vector3(-5, 0, -248), new THREE.Vector3(0, 0, -258)],
      sightRange: 15,
      patrolSpeed: 3.7,
      chaseSpeed: 6.8,
      throwsKnives: true,
    });
  }

  getStageId(z) {
    if (z > -88) return 0;
    if (z > -176) return 1;
    return 2;
  }

  getSupportHeight(x, z, currentY, radius) {
    let support = 0;
    for (const c of this.colliders) {
      if (!c.climbable) continue;
      if (x + radius * 0.7 > c.minX && x - radius * 0.7 < c.maxX && z + radius * 0.7 > c.minZ && z - radius * 0.7 < c.maxZ) {
        if (currentY >= c.height - 0.35) {
          support = Math.max(support, c.height);
        }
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

    // Closed stage gates block passage until stage keys are collected.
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

    // Animate pickups & collect
    for (const p of this.pickups) {
      if (p.collected) continue;
      p.mesh.rotation.y += (p.kind === 'key' ? 2.4 : 1.7) * dt;
      p.mesh.position.y = p.y + Math.sin(this.time * 3.2 + p.phase) * 0.14;

      if (player.alive && !player.escaped && Math.hypot(player.pos.x - p.x, player.pos.z - p.z) < 1.15 && Math.abs(player.pos.y - p.y) < 1.4) {
        p.collected = true;
        p.mesh.visible = false;
        player.pickups += 1;
        player.combo = Math.min(5, player.combo + 1);
        player.comboTimer = 4.5;
        player.dashEnergy = Math.min(100, player.dashEnergy + 22);

        if (p.kind === 'key') {
          player.keysInStage += 1;
          player.totalKeys += 1;
          player.score += 250 * player.combo;
          this.sound.playPickup('key');
          hud.flashBanner(`KEY ${player.keysInStage} / ${STAGES[p.stageId].keysNeeded} FOUND!`, 1.4);
        } else if (p.kind === 'pumpkin') {
          player.score += 120 * player.combo;
          this.sound.playPickup('pumpkin');
        } else {
          player.score += 50 * player.combo;
          this.sound.playPickup('corn');
        }
      }
    }

    // Unlock gate once stage keys collected (or if player advances past gate on stage clear)
    for (const g of this.gates) {
      if (!g.open && player.keysInStage >= STAGES[g.stageId].keysNeeded && g.stageId === currentStageId) {
        g.open = true;
        g.beaconMat.color.setHex(0x22c55e);
        this.sound.playStageClear();
        hud.flashBanner('ESCAPE GATE UNLOCKED!', 1.8);
      }
      if (g.open) {
        g.doorLeft.rotation.y += (-1.35 - g.doorLeft.rotation.y) * Math.min(1, 5 * dt);
        g.doorRight.rotation.y += (Math.PI + 1.35 - g.doorRight.rotation.y) * Math.min(1, 5 * dt);
      }
    }

    // Reset keysInStage counter cleanly when crossing into the next stage
    if (player.pos.z < -88.5 && currentStageId === 1 && !this.gates[0].cleared) {
      this.gates[0].cleared = true;
      player.keysInStage = 0;
      hud.flashBanner('STAGE 2 · HARVEST BARN ALLEY', 1.8);
    }
    if (player.pos.z < -176.5 && currentStageId === 2 && !this.gates[1].cleared) {
      this.gates[1].cleared = true;
      player.keysInStage = 0;
      hud.flashBanner('STAGE 3 · THANKSGIVING KITCHEN!', 1.8);
    }

    // Victory past final Freedom Gate!
    if (player.pos.z <= -265.5 && player.alive && !player.escaped) {
      player.escaped = true;
      player.score += 1000 + player.lives * 300;
      this.sound.playWin();
    }

    // Animate Oven Heat Pulses
    for (const o of this.ovens) {
      const cycle = ((this.time + o.phase) % o.period) / o.period;
      const pulse = Math.sin(cycle * Math.PI);
      const radius = 0.8 + pulse * (o.maxRadius - 0.8);
      o.ring.scale.setScalar(radius);
      o.ringMat.opacity = 0.16 + pulse * 0.58;
      o.glow.scale.setScalar(0.85 + pulse * 0.55);

      if (player.alive && !player.escaped && pulse > 0.72 && player.pos.y < 1.1) {
        const dist = Math.hypot(player.pos.x - o.x, player.pos.z - o.z);
        if (dist < radius) {
          const knock = new THREE.Vector3(player.pos.x - o.x, 0, player.pos.z - o.z).normalize();
          player.damage('Scorched by a roaring roasting oven!', knock);
        }
      }
    }

    // Animate Sweeping Carving Knives & Cleavers
    for (const b of this.bladeTraps) {
      const span = b.endX - b.startX;
      const distLen = Math.abs(span);
      const t = (Math.sin((this.time * b.speed) / Math.max(1, distLen) + b.phase) + 1) * 0.5;
      const x = b.startX + span * t;
      b.mesh.position.x = x;
      b.mesh.rotation.y += 9 * dt;
      b.mesh.rotation.z = Math.sin(this.time * 8 + b.phase) * 0.25;

      if (player.alive && !player.escaped && player.pos.y < 1.25) {
        const d = Math.hypot(player.pos.x - x, player.pos.z - b.z);
        if (d < b.radius + 0.44) {
          player.damage('Hit by a sweeping carving knife!', new THREE.Vector3(0, 0, 1));
        }
      }
    }

    return currentStageId;
  }
}
