// Turkey player controller: 3D movement, jump/flutter, dash, crouch cover, decoy, barrel kick, speed boost, feats.
import { THREE } from '../vendor/three-bundle.min.js';
import { DIFFICULTIES, HALF_WIDTH, PLAYER_CFG, TOTAL_LENGTH } from './config.js';

export class TurkeyPlayer {
  constructor(scene, heroAnim, sound, particles) {
    this.scene = scene;
    this.anim = heroAnim;
    this.mesh = heroAnim.mesh;
    this.sound = sound;
    this.particles = particles;

    this.group = new THREE.Group();
    this.group.add(this.mesh);
    scene.add(this.group);

    const ringGeo = new THREE.RingGeometry(0.48, 0.68, 24);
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

    this.difficulty = DIFFICULTIES.normal;
    this.reset(DIFFICULTIES.normal);
  }

  reset(diff = this.difficulty) {
    this.difficulty = diff;
    this.pos = new THREE.Vector3(0, 0, -4);
    this.vel = new THREE.Vector3(0, 0, 0);
    this.yaw = Math.PI;
    this.onGround = true;
    this.lives = diff.lives;
    this.maxLives = diff.lives;
    this.dashEnergy = 100;
    this.dashTimer = 0;
    this.dashDir = new THREE.Vector3(0, 0, -1);
    this.invulnTimer = 0;
    this.crouching = false;
    this.hidden = false;
    this.decoyTimer = 0;
    this.kickTimer = 0;
    this.boostTimer = 0;
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.pickups = 0;
    this.goldenFeathers = 0;
    this.furthestZ = 0;
    this.keysInStage = 0;
    this.totalKeys = 0;
    this.timesSpotted = 0;
    this.runTime = 0;
    this.feats = new Set();
    this.alive = true;
    this.escaped = false;
    this.causeOfLoss = '';
    this.dustTick = 0;

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.mesh.scale.set(1, 1, 1);
    this.mesh.visible = true;
  }

  unlockFeat(name) {
    if (!this.feats.has(name)) {
      this.feats.add(name);
      this.score += 150;
      this.particles.spawnPopup(this.pos, `FEAT: ${name.toUpperCase()}`, '#38bdf8');
    }
  }

  emitGobbleDecoy() {
    if (this.decoyTimer > 0 || !this.alive || this.escaped) return null;
    this.decoyTimer = PLAYER_CFG.decoyCooldown;
    this.sound.playGobble();
    this.particles.spawnWave(this.pos, 0xfbbf24, PLAYER_CFG.decoyRadius);
    this.particles.spawnPopup(this.pos, '*GOBBLE!*', '#fde047');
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
    this.particles.spawnFeathers(this.pos, 12, 5.2);
    return true;
  }

  damage(reason, knockDir) {
    if (this.invulnTimer > 0 || !this.alive || this.escaped) return false;
    this.lives -= 1;
    this.combo = 1;
    this.comboTimer = 0;
    this.invulnTimer = PLAYER_CFG.invulnDuration;
    this.sound.playHit();
    this.particles.spawnFeathers(this.pos, 18, 6.2);
    this.particles.spawnPopup(this.pos, 'OUCH!', '#ef4444');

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

  computeRank() {
    if (!this.escaped) return 'C';
    if (this.score >= 5500 && this.lives >= this.maxLives) return 'S';
    if (this.score >= 4200) return 'A';
    return 'B';
  }

  update(dt, input, cameraYaw, world, hazards) {
    if (!this.alive || this.escaped) {
      this.anim.mixer?.update(dt);
      return;
    }

    this.runTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.decoyTimer > 0) this.decoyTimer = Math.max(0, this.decoyTimer - dt);
    if (this.kickTimer > 0) this.kickTimer = Math.max(0, this.kickTimer - dt);
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    this.crouching = Boolean(input.crouch && this.onGround && this.dashTimer <= 0);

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

    if (input.kickPressed && this.kickTimer <= 0 && hazards) {
      const aim = moveDir.lengthSq() > 0.05
        ? moveDir
        : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      if (hazards.kickNearestBarrel(this.pos, aim)) {
        this.kickTimer = PLAYER_CFG.kickCooldown;
      }
    }

    const boostMul = this.boostTimer > 0 ? 1.35 : 1.0;
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.vel.x = this.dashDir.x * PLAYER_CFG.dashSpeed * boostMul;
      this.vel.z = this.dashDir.z * PLAYER_CFG.dashSpeed * boostMul;
    } else {
      this.dashEnergy = Math.min(100, this.dashEnergy + PLAYER_CFG.dashRegen * dt);
      const maxSpd = (this.crouching ? PLAYER_CFG.crouchSpeed : PLAYER_CFG.walkSpeed) * boostMul;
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
      this.particles.spawnFeathers(this.pos, 4, 2.5);
    }

    const grav = !this.onGround && input.jumpHeld && this.vel.y < 0 ? PLAYER_CFG.flutterGravity : PLAYER_CFG.gravity;
    this.vel.y -= grav * dt;

    this.pos.x += this.vel.x * dt;
    this.pos.x = Math.max(-HALF_WIDTH + 0.9, Math.min(HALF_WIDTH - 0.9, this.pos.x));
    world.resolveHorizontal(this.pos, PLAYER_CFG.radius, true);

    this.pos.z += this.vel.z * dt;
    this.pos.z = Math.min(2, Math.max(-TOTAL_LENGTH - 8, this.pos.z));
    world.resolveHorizontal(this.pos, PLAYER_CFG.radius, false);

    const supportY = world.getSupportHeight(this.pos.x, this.pos.z, this.pos.y, PLAYER_CFG.radius);
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= supportY) {
      this.pos.y = supportY;
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }

    this.hidden = world.isInCover(this.pos, this.crouching);

    const distForward = Math.max(0, -this.pos.z);
    if (distForward > this.furthestZ) {
      this.score += Math.floor((distForward - this.furthestZ) * 4);
      this.furthestZ = distForward;
    }

    const speedSq = this.vel.x * this.vel.x + this.vel.z * this.vel.z;
    if (speedSq > 0.25) {
      const targetYaw = Math.atan2(this.vel.x, this.vel.z);
      let diff = targetYaw - this.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, 14 * dt);

      if (this.onGround) {
        this.dustTick += dt;
        if (this.dustTick > 0.14) {
          this.dustTick = 0;
          this.particles.spawnDust(this.pos);
        }
      }
    }

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    const squash = this.crouching ? 0.64 : this.dashTimer > 0 ? 0.86 : 1.0;
    const stretch = this.crouching ? 1.16 : 1.0;
    this.mesh.scale.set(stretch, squash, stretch);
    if (this.invulnTimer > 0 && this.dashTimer <= 0) {
      const pulse = Math.floor(this.invulnTimer * 14) % 2 === 0 ? 1.06 : 0.94;
      this.mesh.scale.multiplyScalar(pulse);
    }
    this.mesh.visible = true;

    const speed = Math.sqrt(speedSq);
    if (this.dashTimer > 0 || this.boostTimer > 0 || speed > 5.4) {
      this.anim.play('run', 1.6);
    } else if (speed > 0.6) {
      this.anim.play('walk', 1.25);
    } else {
      this.anim.play('idle', 1.0);
    }
    this.anim.mixer?.update(dt);
    if (this.anim.tailFan) {
      this.anim.tailFan.rotation.x = Math.sin(performance.now() * 0.012) * 0.09 + (this.hidden ? 0.28 : 0);
    }

    if (this.hidden) {
      this.statusRingMat.color.setHex(0x38bdf8);
      this.statusRingMat.opacity = 0.78;
    } else if (this.boostTimer > 0) {
      this.statusRingMat.color.setHex(0xf43f5e);
      this.statusRingMat.opacity = 0.72;
    } else if (this.crouching) {
      this.statusRingMat.color.setHex(0x86efac);
      this.statusRingMat.opacity = 0.42;
    } else {
      this.statusRingMat.opacity = 0;
    }
  }
}
