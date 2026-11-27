// Turkey player controller: 3D movement, jump/flutter, feather dash, crouch stealth, gobble decoy, particles.
import { THREE } from '../vendor/three-bundle.min.js';
import { HALF_WIDTH, PLAYER_CFG, TOTAL_LENGTH } from './config.js';

export class TurkeyPlayer {
  constructor(scene, heroAnim, sound) {
    this.scene = scene;
    this.anim = heroAnim;
    this.mesh = heroAnim.mesh;
    this.sound = sound;

    this.group = new THREE.Group();
    this.group.add(this.mesh);
    scene.add(this.group);

    // Shadow / stealth ring under turkey.
    const ringGeo = new THREE.RingGeometry(0.46, 0.62, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.statusRingMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    });
    this.statusRing = new THREE.Mesh(ringGeo, this.statusRingMat);
    this.statusRing.position.y = 0.04;
    this.group.add(this.statusRing);

    this.feathers = [];
    this.decoyWaves = [];
    this.featherGeo = new THREE.BoxGeometry(0.14, 0.04, 0.28);
    this.featherColors = [0xd96b27, 0xf59e0b, 0x8b261d, 0xfef08a];

    this.reset();
  }

  reset() {
    this.pos = new THREE.Vector3(0, 0, -4);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = Math.PI; // facing -Z toward freedom
    this.onGround = true;
    this.lives = PLAYER_CFG.maxLives;
    this.dashEnergy = 100;
    this.dashTimer = 0;
    this.dashDir = new THREE.Vector3(0, 0, -1);
    this.invulnTimer = 0;
    this.crouching = false;
    this.hidden = false;
    this.decoyTimer = 0;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.pickups = 0;
    this.furthestZ = 0;
    this.keysInStage = 0;
    this.totalKeys = 0;
    this.alive = true;
    this.escaped = false;
    this.causeOfLoss = '';

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.mesh.scale.set(1, 1, 1);
    this.mesh.visible = true;
  }

  spawnFeathers(count = 10, burstSpeed = 4.5) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: this.featherColors[i % this.featherColors.length],
        transparent: true,
        opacity: 0.95,
      });
      const p = new THREE.Mesh(this.featherGeo, mat);
      p.position.copy(this.pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.45, (Math.random() - 0.5) * 0.4));
      const angle = Math.random() * Math.PI * 2;
      const spd = burstSpeed * (0.4 + Math.random() * 0.8);
      const vel = new THREE.Vector3(Math.cos(angle) * spd, 2.2 + Math.random() * 3.4, Math.sin(angle) * spd);
      this.scene.add(p);
      this.feathers.push({ mesh: p, vel, life: 0.75 + Math.random() * 0.35 });
    }
  }

  emitGobbleDecoy() {
    if (this.decoyTimer > 0 || !this.alive || this.escaped) return null;
    this.decoyTimer = PLAYER_CFG.decoyCooldown;
    this.sound.playGobble();

    const geo = new THREE.RingGeometry(0.4, 0.65, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(geo, mat);
    ring.position.set(this.pos.x, 0.08, this.pos.z);
    this.scene.add(ring);
    this.decoyWaves.push({ mesh: ring, age: 0, maxAge: 0.7 });

    return this.pos.clone();
  }

  triggerDash(moveDir) {
    if (this.dashTimer > 0 || this.dashEnergy < PLAYER_CFG.dashCost || !this.alive) return false;
    this.dashEnergy -= PLAYER_CFG.dashCost;
    this.dashTimer = PLAYER_CFG.dashDuration;
    this.invulnTimer = Math.max(this.invulnTimer, PLAYER_CFG.dashDuration + 0.08);
    if (moveDir.lengthSq() > 0.01) {
      this.dashDir.copy(moveDir).normalize();
    } else {
      this.dashDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();
    }
    this.sound.playDash();
    this.spawnFeathers(12, 5.2);
    return true;
  }

  damage(reason, knockDir) {
    if (this.invulnTimer > 0 || !this.alive || this.escaped) return false;
    this.lives -= 1;
    this.combo = 1;
    this.comboTimer = 0;
    this.invulnTimer = PLAYER_CFG.invulnDuration;
    this.sound.playHit();
    this.spawnFeathers(18, 6.2);

    if (knockDir) {
      this.vel.x = knockDir.x * 7.5;
      this.vel.z = knockDir.z * 7.5;
    }
    this.vel.y = 5.4;
    this.onGround = false;

    if (this.lives <= 0) {
      this.alive = false;
      this.causeOfLoss = reason;
      this.sound.playCaught();
    }
    return true;
  }

  update(dt, input, cameraYaw, world) {
    this.updateParticles(dt);
    if (!this.alive || this.escaped) {
      this.anim.mixer?.update(dt);
      return;
    }

    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.decoyTimer > 0) this.decoyTimer = Math.max(0, this.decoyTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    this.crouching = Boolean(input.crouch && this.onGround && this.dashTimer <= 0);

    // Camera-relative planar movement vector.
    const fwdX = -Math.sin(cameraYaw);
    const fwdZ = -Math.cos(cameraYaw);
    const rightX = Math.cos(cameraYaw);
    const rightZ = -Math.sin(cameraYaw);

    const moveDir = new THREE.Vector3(
      rightX * input.moveX + fwdX * input.moveZ,
      0,
      rightZ * input.moveX + fwdZ * input.moveZ,
    );
    if (moveDir.lengthSq() > 1) moveDir.normalize();

    if (input.dashPressed) {
      this.triggerDash(moveDir);
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vel.x = this.dashDir.x * PLAYER_CFG.dashSpeed;
      this.vel.z = this.dashDir.z * PLAYER_CFG.dashSpeed;
    } else {
      this.dashEnergy = Math.min(100, this.dashEnergy + PLAYER_CFG.dashRegen * dt);
      const maxSpd = this.crouching ? PLAYER_CFG.crouchSpeed : PLAYER_CFG.walkSpeed;
      const targetVx = moveDir.x * maxSpd;
      const targetVz = moveDir.z * maxSpd;
      const accel = this.onGround ? 18 : 9;
      this.vel.x += (targetVx - this.vel.x) * Math.min(1, accel * dt);
      this.vel.z += (targetVz - this.vel.z) * Math.min(1, accel * dt);
    }

    if (input.jumpPressed && this.onGround) {
      this.vel.y = PLAYER_CFG.jumpVelocity;
      this.onGround = false;
      this.crouching = false;
      this.sound.playJump();
      this.spawnFeathers(4, 2.5);
    }

    const grav = !this.onGround && input.jumpHeld && this.vel.y < 0 ? PLAYER_CFG.flutterGravity : PLAYER_CFG.gravity;
    this.vel.y -= grav * dt;

    // Integrate X, then Z with obstacle collision resolution.
    this.pos.x += this.vel.x * dt;
    this.pos.x = Math.max(-HALF_WIDTH + 0.9, Math.min(HALF_WIDTH - 0.9, this.pos.x));
    world.resolveHorizontal(this.pos, PLAYER_CFG.radius, true);

    this.pos.z += this.vel.z * dt;
    this.pos.z = Math.min(2, Math.max(-TOTAL_LENGTH - 6, this.pos.z));
    world.resolveHorizontal(this.pos, PLAYER_CFG.radius, false);

    // Vertical floor / climbable prop support.
    const supportY = world.getSupportHeight(this.pos.x, this.pos.z, this.pos.y, PLAYER_CFG.radius);
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= supportY) {
      this.pos.y = supportY;
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    // Check stealth hiding cover.
    this.hidden = world.isInCover(this.pos, this.crouching);

    // Distance progress score.
    const distForward = Math.max(0, -this.pos.z);
    if (distForward > this.furthestZ) {
      this.score += Math.floor((distForward - this.furthestZ) * 4);
      this.furthestZ = distForward;
    }

    // Rotate turkey smoothly toward movement direction.
    const speedSq = this.vel.x * this.vel.x + this.vel.z * this.vel.z;
    if (speedSq > 0.25) {
      const targetYaw = Math.atan2(this.vel.x, this.vel.z);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, 14 * dt);
    }

    // Animate turkey rig & tail fan.
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    const squash = this.crouching ? 0.64 : this.dashTimer > 0 ? 0.85 : 1.0;
    const stretch = this.crouching ? 1.16 : 1.0;
    this.mesh.scale.set(stretch, squash, stretch);

    if (this.invulnTimer > 0 && this.dashTimer <= 0) {
      const blinkOn = Math.floor(this.invulnTimer * 14) % 2 === 0;
      this.mesh.scale.multiplyScalar(blinkOn ? 1.06 : 0.94);
    }
    this.mesh.visible = true;

    const speed = Math.sqrt(speedSq);
    if (this.dashTimer > 0 || speed > 5.2) {
      this.anim.play('run', 1.55);
    } else if (speed > 0.6) {
      this.anim.play('walk', 1.2);
    } else {
      this.anim.play('idle', 1.0);
    }
    this.anim.mixer?.update(dt);
    if (this.anim.tailFan) {
      this.anim.tailFan.rotation.x = Math.sin(performance.now() * 0.012) * 0.09 + (this.hidden ? 0.28 : 0);
    }

    // Update stealth/invuln ring feedback.
    if (this.hidden) {
      this.statusRingMat.color.setHex(0x38bdf8);
      this.statusRingMat.opacity = 0.72;
    } else if (this.crouching) {
      this.statusRingMat.color.setHex(0x86efac);
      this.statusRingMat.opacity = 0.38;
    } else {
      this.statusRingMat.opacity = 0;
    }
  }

  updateParticles(dt) {
    for (let i = this.feathers.length - 1; i >= 0; i--) {
      const f = this.feathers[i];
      f.life -= dt;
      f.vel.y -= 9.5 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      f.mesh.rotation.x += 5 * dt;
      f.mesh.rotation.z += 4 * dt;
      f.mesh.material.opacity = Math.max(0, f.life);
      if (f.life <= 0) {
        this.scene.remove(f.mesh);
        f.mesh.material.dispose();
        this.feathers.splice(i, 1);
      }
    }
    for (let i = this.decoyWaves.length - 1; i >= 0; i--) {
      const w = this.decoyWaves[i];
      w.age += dt;
      const p = w.age / w.maxAge;
      const s = 1 + p * PLAYER_CFG.decoyRadius;
      w.mesh.scale.set(s, 1, s);
      w.mesh.material.opacity = Math.max(0, (1 - p) * 0.85);
      if (w.age >= w.maxAge) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose();
        w.mesh.material.dispose();
        this.decoyWaves.splice(i, 1);
      }
    }
  }
}
