// Tactical 2D radar minimap showing nearby chasers, vision directions, ovens, keys, and escape gate.
import { AI_CHASE, AI_SEARCH } from './ai.js';

export class MinimapRadar {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
  }

  render(player, world, hazards, chasers) {
    const ctx = this.ctx;
    if (!ctx || !this.canvas) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 2.6; // pixels per world meter

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(20, 12, 7, 0.86)';
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 3, 0, Math.PI * 2);
    ctx.clip();

    // Grid rings
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.arc(cx, cy, 44, 0, Math.PI * 2);
    ctx.stroke();

    // Ovens
    for (const o of hazards.ovens) {
      const dx = (o.x - player.pos.x) * scale;
      const dz = (o.z - player.pos.z) * scale;
      if (Math.abs(dx) > cx || Math.abs(dz) > cy) continue;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.72)';
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dz, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Keys & Golden Feathers
    for (const p of world.pickups) {
      if (p.collected || (p.kind !== 'key' && p.kind !== 'feather')) continue;
      const dx = (p.x - player.pos.x) * scale;
      const dz = (p.z - player.pos.z) * scale;
      ctx.fillStyle = p.kind === 'key' ? '#facc15' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dz, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chasers
    for (const c of chasers.chasers) {
      const dx = (c.group.position.x - player.pos.x) * scale;
      const dz = (c.group.position.z - player.pos.z) * scale;
      if (Math.hypot(dx, dz) > cx) continue;
      ctx.fillStyle = c.stunTimer > 0
        ? '#94a3b8'
        : c.state === AI_CHASE
          ? '#ef4444'
          : c.state === AI_SEARCH
            ? '#fbbf24'
            : '#f97316';
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dz, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player turkey triangle
    ctx.fillStyle = player.hidden ? '#7dd3fc' : '#22c55e';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}
