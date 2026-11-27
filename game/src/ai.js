// Enemy AI system: Farmer, Carving Chef, and scent-tracking Farm Dog with patrol, search, chase, stun, and knife throws.
import { THREE } from '../vendor/three-bundle.min.js';
import { HALF_WIDTH } from './config.js';

export const AI_PATROL = 'patrol';
export const AI_SEARCH = 'search';
export const AI_CHASE = 'chase';
export const AI_STUNNED = 'stunned';

export class ChaserManager {
  constructor(scene, assets, sound, particles) {
    this.scene = scene;
    this.assets = assets;
    this.sound = sound;
    this.particles = particles;
    this.chasers = [];
    this.thrownKnives = [];
  }

  clear() {
    for (const c of this.chasers) this.scene.remove(c.group);
    for (const k of this.thrownKnives) {
      this.scene.remove(k.group);
      this.scene.remove(k.telegraph);
    }
    this.chasers = [];
    this.thrownKnives = [];
  }

  spawnChaser({ kind, waypoints, sightRange = 13.5, patrolSpeed = 3.2, chaseSpeed = 6.2, throwsKnives = false }) {
    const modelKey = kind === 'chef' ? 'chef' : kind === 'dog' ? 'dog' : 'farmer';
    const anim = this.assets.instantiateAnimated(modelKey);
    const group = new THREE.Group();
    group.add(anim.mesh);

    if (kind === 'farmer') this.assets.attachWeapon(anim.mesh, 'knife');
    else if (kind === 'chef') this.assets.attachWeapon(anim.mesh, 'cleaver');

    const coneGeo = new THREE.CircleGeometry(sightRange, 22, -Math.PI * 0.3, Math.PI * 0.6);
    coneGeo.rotateX(-Math.PI / 2);
    coneGeo.rotateY(Math.PI / 2);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.y = 0.05;
    group.add(cone);

    const badge = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    );
    badge.position.y = kind === 'dog' ? 1.38 : 2.6;
    badge.visible = false;
    group.add(badge);

    const start = waypoints[0];
    group.position.set(start.x, 0, start.z);
    this.scene.add(group);

    this.chasers.push({
      kind,
      group,
      anim,
      coneMat,
      badge,
      waypoints,
      wpIndex: 1 % waypoints.length,
      state: AI_PATROL,
      sightRange,
      patrolSpeed,
      chaseSpeed,
      throwsKnives,
      yaw: 0,
      targetPos: waypoints[1 % waypoints.length].clone(),
      stateTimer: 0,
      stunTimer: 0,
      throwCooldown: 1.5 + Math.random() * 1.1,
    });
  }

  onGobbleDecoy(pos) {
    for (const c of this.chasers) {
      if (c.stunTimer > 0 || c.state === AI_CHASE) continue;
      if (c.group.position.distanceTo(pos) <= 18) {
        c.state = AI_SEARCH;
        c.targetPos.copy(pos);
        c.stateTimer = 4.2;
      }
    }
  }

  throwKnife(origin, dir, isCleaver) {
    const group = new THREE.Group();
    const blade = this.assets.instantiate(isCleaver ? 'cleaver' : 'knife');
    blade.scale.setScalar(1.35);
    blade.position.y = -0.35;
    group.add(blade);
    group.position.set(origin.x, 0.96, origin.z);
    this.scene.add(group);

    const laneGeo = new THREE.PlaneGeometry(0.58, 14);
    laneGeo.rotateX(-Math.PI / 2);
    const laneMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const telegraph = new THREE.Mesh(laneGeo, laneMat);
    telegraph.position.set(origin.x + dir.x * 7, 0.06, origin.z + dir.z * 7);
    telegraph.rotation.y = Math.atan2(dir.x, dir.z);
    this.scene.add(telegraph);

    this.sound.playKnifeWhoosh();
    this.thrownKnives.push({
      group,
      blade,
      telegraph,
      vel: dir.clone().multiplyScalar(isCleaver ? 12.6 : 14.2),
      life: 1.45,
      radius: isCleaver ? 0.7 : 0.56,
    });
  }

  update(dt, player, world) {
    let highestAlert = AI_PATROL;
    const pPos = player.pos;
    const diff = player.difficulty;

    for (const c of this.chasers) {
      const pos = c.group.position;

      if (c.stunTimer > 0) {
        c.stunTimer -= dt;
        c.state = AI_STUNNED;
        c.coneMat.color.setHex(0x94a3b8);
        c.coneMat.opacity = 0.08;
        c.badge.visible = true;
        c.badge.material.color.setHex(0x38bdf8);
        c.badge.rotation.y += 8 * dt;
        c.anim.play('idle', 1.0);
        c.anim.mixer?.update(dt);
        if (c.stunTimer <= 0) {
          c.state = AI_SEARCH;
          c.stateTimer = 2.0;
        }
        continue;
      }

      const toPlayer = new THREE.Vector3(pPos.x - pos.x, 0, pPos.z - pos.z);
      const dist = toPlayer.length();
      const forward = new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw));

      let seesPlayer = false;
      if (player.alive && !player.escaped && dist < c.sightRange) {
        const dirToP = toPlayer.clone().normalize();
        const dot = forward.dot(dirToP);
        // Farm Dog has scent tracking even behind partial cover unless player crouches still.
        const dogScentBonus = c.kind === 'dog' && !player.hidden ? 2.5 : 0;
        const effRange = player.hidden ? 2.3 : (player.crouching ? c.sightRange * 0.65 : c.sightRange) + dogScentBonus;
        if (dist < effRange && (dot > 0.34 || dist < 3.5 + dogScentBonus) && world.hasLineOfSight(pos, pPos)) {
          seesPlayer = true;
        }
      }

      if (seesPlayer) {
        if (c.state !== AI_CHASE) {
          this.sound.playAlert();
          player.timesSpotted += 1;
          const callout = c.kind === 'chef' ? 'INTO THE OVEN!' : c.kind === 'dog' ? 'WOOF! FOUND!' : 'GET BACK HERE!';
          this.particles.spawnPopup(pos, callout, '#f87171');
        }
        c.state = AI_CHASE;
        c.targetPos.copy(pPos);
        c.targetPos.x += player.vel.x * 0.25;
        c.targetPos.z += player.vel.z * 0.25;
        c.stateTimer = 3.3;
      } else if (c.state === AI_CHASE) {
        c.stateTimer -= dt;
        if (c.stateTimer <= 0) {
          c.state = AI_SEARCH;
          c.stateTimer = 3.5;
          this.particles.spawnPopup(pos, "WHERE'D IT GO?", '#fbbf24');
        }
      } else if (c.state === AI_SEARCH) {
        c.stateTimer -= dt;
        if (c.stateTimer <= 0) {
          c.state = AI_PATROL;
          c.targetPos.copy(c.waypoints[c.wpIndex]);
        }
      }

      if (c.state === AI_CHASE) highestAlert = AI_CHASE;
      else if (c.state === AI_SEARCH && highestAlert !== AI_CHASE) highestAlert = AI_SEARCH;

      const toTarget = new THREE.Vector3(c.targetPos.x - pos.x, 0, c.targetPos.z - pos.z);
      const tDist = toTarget.length();
      let speed = 0;

      if (c.state === AI_PATROL && tDist < 0.7) {
        c.wpIndex = (c.wpIndex + 1) % c.waypoints.length;
        c.targetPos.copy(c.waypoints[c.wpIndex]);
      } else if (tDist > 0.35) {
        toTarget.normalize();
        const baseSpd = c.state === AI_CHASE ? c.chaseSpeed : c.state === AI_SEARCH ? c.patrolSpeed * 1.15 : c.patrolSpeed;
        speed = baseSpd * diff.speedMul;
        pos.x += toTarget.x * speed * dt;
        pos.x = Math.max(-HALF_WIDTH + 1.2, Math.min(HALF_WIDTH - 1.2, pos.x));
        world.resolveHorizontal(pos, 0.52, true);
        pos.z += toTarget.z * speed * dt;
        world.resolveHorizontal(pos, 0.52, false);

        const desiredYaw = Math.atan2(toTarget.x, toTarget.z);
        let angleDiff = desiredYaw - c.yaw;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        c.yaw += angleDiff * Math.min(1, 9 * dt);
      } else if (c.state === AI_SEARCH) {
        c.yaw += Math.sin(performance.now() * 0.005) * 2.2 * dt;
      }

      c.group.rotation.y = c.yaw;
      if (c.state === AI_CHASE) {
        c.anim.play('run', 1.28);
        c.coneMat.color.setHex(0xef4444);
        c.coneMat.opacity = 0.25;
        c.badge.visible = true;
        c.badge.material.color.setHex(0xef4444);
      } else if (c.state === AI_SEARCH) {
        c.anim.play('walk', 1.1);
        c.coneMat.color.setHex(0xfbbf24);
        c.coneMat.opacity = 0.2;
        c.badge.visible = true;
        c.badge.material.color.setHex(0xfbbf24);
      } else {
        c.anim.play(speed > 0.2 ? 'walk' : 'idle', 1.0);
        c.coneMat.color.setHex(0xf59e0b);
        c.coneMat.opacity = 0.12;
        c.badge.visible = false;
      }
      c.badge.rotation.y += 3.5 * dt;
      c.anim.mixer?.update(dt);

      if (c.throwsKnives && c.state === AI_CHASE && dist > 3.2 && dist < 16.0) {
        c.throwCooldown -= dt;
        if (c.throwCooldown <= 0) {
          c.throwCooldown = (c.kind === 'chef' ? 2.0 : 2.8) * diff.throwMul;
          const throwDir = new THREE.Vector3(pPos.x - pos.x, 0, pPos.z - pos.z).normalize();
          this.throwKnife(pos, throwDir, c.kind === 'chef');
        }
      }

      const catchRad = c.kind === 'dog' ? 0.95 : 1.05;
      if (player.alive && !player.escaped && Math.hypot(pPos.x - pos.x, pPos.z - pos.z) < catchRad && pPos.y < 1.35) {
        const knock = new THREE.Vector3(pPos.x - pos.x, 0, pPos.z - pos.z).normalize();
        const label = c.kind === 'chef' ? 'The Carving Chef caught you!' : c.kind === 'dog' ? 'The Farm Dog cornered you!' : 'The Farmer grabbed you!';
        player.damage(label, knock);
      }
    }

    for (let i = this.thrownKnives.length - 1; i >= 0; i--) {
      const k = this.thrownKnives[i];
      k.life -= dt;
      k.group.position.addScaledVector(k.vel, dt);
      k.blade.rotation.x += 16 * dt;
      k.telegraph.material.opacity = Math.max(0.08, k.life * 0.26);

      if (player.alive && !player.escaped && player.pos.y < 1.45) {
        const d = Math.hypot(player.pos.x - k.group.position.x, player.pos.z - k.group.position.z);
        if (d < k.radius + 0.42) {
          player.damage('Sliced by a flying carving knife!', k.vel.clone().normalize());
          k.life = 0;
        }
      }

      if (k.life <= 0) {
        this.scene.remove(k.group);
        this.scene.remove(k.telegraph);
        k.telegraph.geometry.dispose();
        k.telegraph.material.dispose();
        this.thrownKnives.splice(i, 1);
      }
    }

    return highestAlert;
  }
}
