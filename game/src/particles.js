// Particle system & floating 3D callouts: feathers, autumn leaves, oven embers, dust puffs, and score popups.
import { THREE } from '../vendor/three-bundle.min.js';

export class ParticleSystem {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
    this.waves = [];
    this.popups = [];
    this.ambientLeaves = [];

    this.featherGeo = new THREE.BoxGeometry(0.14, 0.04, 0.28);
    this.emberGeo = new THREE.SphereGeometry(0.08, 6, 5);
    this.leafGeo = new THREE.BoxGeometry(0.24, 0.03, 0.18);
    this.featherColors = [0xd96b27, 0xf59e0b, 0x8b261d, 0xfef08a];
    this.leafColors = [0xd97706, 0xdc2626, 0xea580c, 0xfacc15];
  }

  clear() {
    for (const p of this.particles) this.scene.remove(p.mesh);
    for (const w of this.waves) this.scene.remove(w.mesh);
    for (const s of this.popups) this.scene.remove(s.sprite);
    for (const l of this.ambientLeaves) this.scene.remove(l.mesh);
    this.particles = [];
    this.waves = [];
    this.popups = [];
    this.ambientLeaves = [];
  }

  spawnFeathers(pos, count = 10, burstSpeed = 4.6) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: this.featherColors[i % this.featherColors.length],
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.featherGeo, mat);
      mesh.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.45, 0.48, (Math.random() - 0.5) * 0.45));
      const angle = Math.random() * Math.PI * 2;
      const spd = burstSpeed * (0.4 + Math.random() * 0.8);
      const vel = new THREE.Vector3(Math.cos(angle) * spd, 2.2 + Math.random() * 3.4, Math.sin(angle) * spd);
      this.scene.add(mesh);
      this.particles.push({ mesh, vel, life: 0.75 + Math.random() * 0.35, gravity: 9.5, spin: 5 });
    }
  }

  spawnEmber(x, z) {
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() < 0.5 ? 0xff7b00 : 0xfacc15,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(this.emberGeo, mat);
    mesh.position.set(x + (Math.random() - 0.5) * 0.7, 0.65, z + (Math.random() - 0.5) * 0.7);
    const vel = new THREE.Vector3((Math.random() - 0.5) * 0.9, 1.8 + Math.random() * 1.4, (Math.random() - 0.5) * 0.9);
    this.scene.add(mesh);
    this.particles.push({ mesh, vel, life: 0.85, gravity: -0.6, spin: 1 });
  }

  spawnDust(pos) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xd6b88e, transparent: true, opacity: 0.65 });
    const mesh = new THREE.Mesh(this.emberGeo, mat);
    mesh.scale.set(1.6, 0.8, 1.6);
    mesh.position.set(pos.x + (Math.random() - 0.5) * 0.3, 0.1, pos.z + (Math.random() - 0.5) * 0.3);
    const vel = new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.7, (Math.random() - 0.5) * 1.2);
    this.scene.add(mesh);
    this.particles.push({ mesh, vel, life: 0.38, gravity: 0.5, spin: 2 });
  }

  spawnWave(pos, colorHex = 0xfbbf24, radius = 16) {
    const geo = new THREE.RingGeometry(0.4, 0.68, 32);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, 0.08, pos.z);
    this.scene.add(mesh);
    this.waves.push({ mesh, age: 0, maxAge: 0.72, targetRadius: radius });
  }

  spawnPopup(pos, text, color = '#fde047') {
    const canvas = document.createElement('canvas');
    canvas.width = 280;
    canvas.height = 76;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = 'rgba(20, 11, 6, 0.82)';
    ctx.beginPath();
    ctx.roundRect(10, 10, 260, 56, 28);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.font = '900 28px "Trebuchet MS", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, 140, 39);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(pos.x, pos.y + 1.9, pos.z);
    sprite.scale.set(2.5, 0.68, 1);
    this.scene.add(sprite);
    this.popups.push({ sprite, tex, life: 1.15 });
  }

  seedAmbientLeaves(count = 36) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: this.leafColors[i % this.leafColors.length],
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(this.leafGeo, mat);
      mesh.position.set((Math.random() - 0.5) * 24, 2 + Math.random() * 7, -Math.random() * 210);
      this.scene.add(mesh);
      this.ambientLeaves.push({
        mesh,
        phase: Math.random() * Math.PI * 2,
        fallSpeed: 0.9 + Math.random() * 0.9,
      });
    }
  }

  update(dt, playerZ) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.z += p.spin * 0.8 * dt;
      p.mesh.material.opacity = Math.max(0, p.life);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.age += dt;
      const t = w.age / w.maxAge;
      const s = 1 + t * w.targetRadius;
      w.mesh.scale.set(s, 1, s);
      w.mesh.material.opacity = Math.max(0, (1 - t) * 0.88);
      if (w.age >= w.maxAge) {
        this.scene.remove(w.mesh);
        w.mesh.geometry.dispose();
        w.mesh.material.dispose();
        this.waves.splice(i, 1);
      }
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.sprite.position.y += 1.15 * dt;
      p.sprite.material.opacity = Math.min(1, p.life * 1.5);
      if (p.life <= 0) {
        this.scene.remove(p.sprite);
        p.tex.dispose();
        p.sprite.material.dispose();
        this.popups.splice(i, 1);
      }
    }

    const now = performance.now() * 0.001;
    for (const l of this.ambientLeaves) {
      if (playerZ < -220) {
        l.mesh.visible = false;
        continue;
      }
      l.mesh.visible = true;
      l.mesh.position.y -= l.fallSpeed * dt;
      l.mesh.position.x += Math.sin(now * 2 + l.phase) * 0.7 * dt;
      l.mesh.rotation.x += 2.2 * dt;
      l.mesh.rotation.y += 1.6 * dt;
      if (l.mesh.position.y < 0.1) {
        l.mesh.position.y = 6.5 + Math.random() * 2.5;
        l.mesh.position.z = playerZ + (Math.random() - 0.5) * 38;
      }
    }
  }
}
