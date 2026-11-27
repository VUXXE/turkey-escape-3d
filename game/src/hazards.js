// Hazard manager: roasting ovens with embers, sweeping carving knives, overhead falling cleavers, and kickable barrels.
import { THREE } from '../vendor/three-bundle.min.js';

export class HazardManager {
  constructor(scene, assets, sound, particles) {
    this.scene = scene;
    this.assets = assets;
    this.sound = sound;
    this.particles = particles;

    this.ovens = [];
    this.bladeTraps = [];
    this.fallingKnives = [];
    this.barrels = [];
    this.time = 0;
  }

  clear() {
    for (const o of this.ovens) {
      this.scene.remove(o.glow);
      this.scene.remove(o.ring);
    }
    for (const b of this.bladeTraps) {
      this.scene.remove(b.mesh);
      this.scene.remove(b.telegraph);
    }
    for (const f of this.fallingKnives) {
      this.scene.remove(f.mesh);
      this.scene.remove(f.shadow);
    }
    for (const r of this.barrels) {
      this.scene.remove(r.mesh);
    }
    this.ovens = [];
    this.bladeTraps = [];
    this.fallingKnives = [];
    this.barrels = [];
    this.time = 0;
  }

  addOven(mesh, x, z, maxRadius, period, stageId) {
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff5500, transparent: true, opacity: 0.88 }),
    );
    glow.position.set(x, 0.72, z);
    this.scene.add(glow);

    const ringGeo = new THREE.RingGeometry(0.8, 1.0, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xff6b1a,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(x, 0.06, z);
    this.scene.add(ring);

    this.ovens.push({
      mesh,
      glow,
      ring,
      ringMat,
      x,
      z,
      maxRadius,
      period,
      phase: Math.random() * period,
      emberTick: 0,
      stageId,
    });
  }

  addSweepingBlade(key, z, startX, endX, speed, phase) {
    const blade = this.assets.instantiate(key);
    blade.scale.setScalar(1.4);
    blade.position.set(startX, 0.74, z);
    this.scene.add(blade);

    const width = Math.abs(endX - startX);
    const telegraph = new THREE.Mesh(
      new THREE.PlaneGeometry(width, 0.54),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }),
    );
    telegraph.rotation.x = -Math.PI / 2;
    telegraph.position.set((startX + endX) / 2, 0.04, z);
    this.scene.add(telegraph);

    this.bladeTraps.push({
      mesh: blade,
      telegraph,
      startX,
      endX,
      z,
      speed,
      phase,
      radius: key === 'cleaver' ? 0.74 : 0.6,
    });
  }

  addFallingKnife(x, z, period = 3.6, phase = 0) {
    const mesh = this.assets.instantiate('cleaver');
    mesh.scale.setScalar(1.3);
    mesh.rotation.x = Math.PI;
    mesh.position.set(x, 6.5, z);
    this.scene.add(mesh);

    const shadowGeo = new THREE.RingGeometry(0.15, 0.95, 24);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.set(x, 0.05, z);
    this.scene.add(shadow);

    this.fallingKnives.push({ mesh, shadow, shadowMat, x, z, period, phase, hitChecked: false });
  }

  addKickableBarrel(x, z) {
    const mesh = this.assets.instantiate('barrel');
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);
    this.barrels.push({
      mesh,
      pos: mesh.position,
      vel: new THREE.Vector3(),
      rolling: false,
      used: false,
      radius: 0.58,
    });
  }

  kickNearestBarrel(playerPos, aimDir) {
    let best = null;
    let bestDist = 2.4;
    for (const b of this.barrels) {
      if (b.used || b.rolling) continue;
      const d = Math.hypot(b.pos.x - playerPos.x, b.pos.z - playerPos.z);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    if (!best) return false;
    best.rolling = true;
    best.vel.copy(aimDir).normalize().multiplyScalar(13.5);
    this.sound.playDash();
    this.particles.spawnPopup(best.pos, 'BARREL ROLL!', '#fb923c');
    return true;
  }

  update(dt, player, chasers) {
    this.time += dt;

    // 1. Roasting Ovens
    for (const o of this.ovens) {
      const cycle = ((this.time + o.phase) % o.period) / o.period;
      const pulse = Math.sin(cycle * Math.PI);
      const radius = 0.85 + pulse * (o.maxRadius - 0.85);
      o.ring.scale.setScalar(radius);
      o.ringMat.opacity = 0.16 + pulse * 0.58;
      o.glow.scale.setScalar(0.85 + pulse * 0.58);

      o.emberTick += dt;
      if (o.emberTick > 0.25 && Math.abs(player.pos.z - o.z) < 28) {
        o.emberTick = 0;
        this.particles.spawnEmber(o.x, o.z);
      }

      if (player.alive && !player.escaped && pulse > 0.72 && player.pos.y < 1.15) {
        const dist = Math.hypot(player.pos.x - o.x, player.pos.z - o.z);
        if (dist < radius) {
          const knock = new THREE.Vector3(player.pos.x - o.x, 0, player.pos.z - o.z).normalize();
          player.damage('Scorched by a roaring roasting oven!', knock);
        }
      }
    }

    // 2. Sweeping Carving Knives & Cleavers
    for (const b of this.bladeTraps) {
      const span = b.endX - b.startX;
      const distLen = Math.abs(span);
      const t = (Math.sin((this.time * b.speed) / Math.max(1, distLen) + b.phase) + 1) * 0.5;
      const x = b.startX + span * t;
      b.mesh.position.x = x;
      b.mesh.rotation.y += 9 * dt;
      b.mesh.rotation.z = Math.sin(this.time * 8 + b.phase) * 0.25;

      if (player.alive && !player.escaped && player.pos.y < 1.28) {
        const d = Math.hypot(player.pos.x - x, player.pos.z - b.z);
        if (d < b.radius + 0.44) {
          player.damage('Hit by a sweeping carving knife!', new THREE.Vector3(0, 0, 1));
        } else if (d < b.radius + 1.2 && player.dashTimer > 0) {
          player.unlockFeat('Close Shave');
        }
      }
    }

    // 3. Overhead Falling Butcher Knives (telegraphed floor circle)
    for (const f of this.fallingKnives) {
      const c = ((this.time + f.phase) % f.period) / f.period;
      if (c < 0.6) {
        f.hitChecked = false;
        const warn = c / 0.6;
        f.mesh.position.y = 7.0 - warn * 1.2;
        f.shadowMat.opacity = 0.14 + warn * 0.48;
        f.shadow.scale.setScalar(0.55 + warn * 0.45);
      } else if (c < 0.78) {
        const drop = (c - 0.6) / 0.18;
        f.mesh.position.y = 5.8 * (1 - drop) + 0.45;
        f.shadowMat.opacity = 0.75;
        if (drop > 0.75 && !f.hitChecked && player.alive && !player.escaped && player.pos.y < 1.3) {
          f.hitChecked = true;
          if (Math.hypot(player.pos.x - f.x, player.pos.z - f.z) < 1.05) {
            player.damage('Pinned by a falling butcher cleaver!', new THREE.Vector3(0, 0, 1));
          }
        }
      } else {
        const lift = (c - 0.78) / 0.22;
        f.mesh.position.y = 0.45 + lift * 6.55;
        f.shadowMat.opacity = 0.15;
      }
    }

    // 4. Kickable Barrels rolling into chasers
    for (const r of this.barrels) {
      if (!r.rolling || r.used) continue;
      r.pos.addScaledVector(r.vel, dt);
      r.mesh.rotation.x += 10 * dt;
      r.vel.multiplyScalar(0.97);

      for (const c of chasers.chasers) {
        if (c.stunTimer <= 0 && Math.hypot(r.pos.x - c.group.position.x, r.pos.z - c.group.position.z) < 1.35) {
          c.stunTimer = 3.2;
          r.used = true;
          r.rolling = false;
          r.mesh.visible = false;
          player.score += 200;
          player.unlockFeat('Barrel Bowler');
          this.sound.playHit();
          this.particles.spawnPopup(c.group.position, 'STUNNED! +200', '#38bdf8');
          break;
        }
      }
      if (r.vel.lengthSq() < 1.2) {
        r.rolling = false;
      }
    }
  }
}
