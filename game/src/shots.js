// Deterministic ?shot=start|play|kitchen|end scene staging driven by the real 3D simulation.
import { THREE } from '../vendor/three-bundle.min.js';
import { STEP } from './config.js';

function steerAutopilot(player, world, chasers) {
  let moveX = 0;
  let moveZ = 1; // forward (-Z in camera space when cameraYaw=0)
  let jumpPressed = false;
  let dashPressed = false;
  let crouch = false;

  // Seek nearest uncollected key in current stage if ahead
  const stageId = world.getStageId(player.pos.z);
  const nextKey = world.pickups.find((p) => !p.collected && p.kind === 'key' && p.stageId === stageId && p.z < player.pos.z + 10);
  const targetX = nextKey ? nextKey.x : 0;

  if (targetX > player.pos.x + 0.6) moveX = 0.7;
  else if (targetX < player.pos.x - 0.6) moveX = -0.7;

  // Dodge nearby blade traps or ovens
  for (const b of world.bladeTraps) {
    if (Math.abs(b.z - player.pos.z) < 2.2 && Math.abs(b.mesh.position.x - player.pos.x) < 2.0) {
      jumpPressed = true;
      dashPressed = true;
    }
  }
  for (const o of world.ovens) {
    if (Math.hypot(o.x - player.pos.x, o.z - player.pos.z) < o.maxRadius + 1.0) {
      moveX = player.pos.x >= o.x ? 1 : -1;
    }
  }
  for (const c of chasers.chasers) {
    if (c.group.position.distanceTo(player.pos) < 4.5) {
      dashPressed = true;
    }
  }

  return { moveX, moveZ, jumpPressed, jumpHeld: jumpPressed, dashPressed, crouch };
}

export function stageShot(shotName, { player, world, chasers, hud, camera, setCameraYaw }) {
  if (shotName === 'start') {
    // Showcase Farmyard hero vista on the right half of the cover while title card sits on the left.
    player.pos.set(-1.5, 0, -14.8);
    player.yaw = Math.PI * 1.25;
    player.group.position.copy(player.pos);
    player.group.rotation.y = player.yaw;

    if (chasers.chasers[0]) {
      const f = chasers.chasers[0];
      f.group.position.set(-4.2, 0, -11.6);
      f.yaw = Math.atan2(player.pos.x - f.group.position.x, player.pos.z - f.group.position.z);
      f.group.rotation.y = f.yaw;
      f.state = 'chase';
      f.anim.play('run', 1.0);
      f.badge.visible = true;
      f.badge.material.color.setHex(0xef4444);
    }
    if (chasers.chasers[1]) {
      const d = chasers.chasers[1];
      d.group.position.set(-0.2, 0, -11.4);
      d.yaw = Math.atan2(player.pos.x - d.group.position.x, player.pos.z - d.group.position.z);
      d.group.rotation.y = d.yaw;
      d.state = 'chase';
      d.anim.play('run', 1.0);
    }
    chasers.throwKnife(new THREE.Vector3(-3.3, 0, -12.4), new THREE.Vector3(0.48, 0, -0.88).normalize(), false);
    player.spawnFeathers(12, 3.6);

    const oven = world.ovens[0];
    if (oven) {
      oven.mesh.position.set(-5.6, 0, -16.8);
      oven.mesh.rotation.y = Math.PI * 0.65;
      oven.glow.position.set(-5.6, 0.65, -16.8);
      oven.ring.position.set(-5.6, 0.06, -16.8);
      oven.ring.scale.setScalar(2.6);
    }

    for (let i = 0; i < 16; i++) {
      player.anim.mixer?.update(STEP);
      chasers.chasers.forEach((c) => c.anim.mixer?.update(STEP));
    }
    setCameraYaw(-0.18);
    camera.position.set(1.8, 2.75, -19.8);
    camera.lookAt(-0.4, 1.05, -13.2);
    hud.showTitle(0);
    return;
  }

  if (shotName === 'play') {
    hud.showPlaying();
    for (let step = 0; step < 11 / STEP; step++) {
      const input = steerAutopilot(player, world, chasers);
      player.update(STEP, input, 0, world);
      chasers.update(STEP, player, world);
      world.update(STEP, player, hud);
    }
    hud.bannerTimer = 0;
    hud.bannerEl.classList.add('hidden');
    // Bring Farmer close behind in a dramatic 3/4 view with a flying carving knife & glowing oven nearby
    if (chasers.chasers[0]) {
      const f = chasers.chasers[0];
      f.group.position.set(player.pos.x + 2.4, 0, player.pos.z + 3.4);
      f.yaw = Math.atan2(player.pos.x - f.group.position.x, player.pos.z - f.group.position.z);
      f.group.rotation.y = f.yaw;
      f.state = 'chase';
      f.badge.visible = true;
      f.badge.material.color.setHex(0xef4444);
      chasers.throwKnife(f.group.position, new THREE.Vector3(-0.42, 0, -0.9).normalize(), false);
    }
    player.invulnTimer = 0;
    player.mesh.visible = true;
    player.spawnFeathers(10, 4.0);
    const alert = chasers.update(STEP, player, world);
    const stageId = world.update(STEP, player, hud);
    hud.update(STEP, player, stageId, alert);
    setCameraYaw(0.38);
    camera.position.set(player.pos.x - 4.2, player.pos.y + 3.6, player.pos.z + 5.8);
    camera.lookAt(player.pos.x + 0.6, player.pos.y + 1.0, player.pos.z - 1.4);
    return;
  }

  if (shotName === 'kitchen') {
    hud.showPlaying();
    player.pos.set(-0.6, 0, -210);
    player.score = 2340;
    player.pickups = 16;
    player.keysInStage = 1;
    player.lives = 2;
    player.combo = 3;
    player.furthestZ = 210;
    player.group.position.copy(player.pos);

    if (chasers.chasers[4]) {
      const chef = chasers.chasers[4];
      chef.group.position.set(2.4, 0, -206.8);
      chef.yaw = Math.atan2(player.pos.x - chef.group.position.x, player.pos.z - chef.group.position.z);
      chef.group.rotation.y = chef.yaw;
      chef.state = 'chase';
      chef.badge.visible = true;
      chef.badge.material.color.setHex(0xef4444);
      chasers.throwKnife(chef.group.position, new THREE.Vector3(-0.52, 0, -0.85).normalize(), true);
    }
    if (chasers.chasers[5]) {
      const farmer = chasers.chasers[5];
      farmer.group.position.set(-3.2, 0, -216.5);
      farmer.state = 'chase';
      farmer.badge.visible = true;
      farmer.badge.material.color.setHex(0xef4444);
    }
    player.spawnFeathers(12, 4.5);
    for (let i = 0; i < 18; i++) {
      player.update(STEP, { moveX: -0.25, moveZ: 1, jumpPressed: false, jumpHeld: false, dashPressed: false, crouch: false }, 0, world);
      const alert = chasers.update(STEP, player, world);
      const stageId = world.update(STEP, player, hud);
      hud.update(STEP, player, stageId, alert);
    }
    hud.bannerTimer = 0;
    hud.bannerEl.classList.add('hidden');
    setCameraYaw(-0.42);
    camera.position.set(player.pos.x - 4.6, player.pos.y + 3.6, player.pos.z + 5.8);
    camera.lookAt(player.pos.x + 1.0, player.pos.y + 1.0, player.pos.z - 2.0);
    return;
  }

  if (shotName === 'end' || shotName === 'escaped') {
    const isWin = shotName === 'escaped';
    player.pos.set(0.4, 0, isWin ? -268 : -214);
    player.score = isWin ? 4280 : 2150;
    player.pickups = isWin ? 24 : 15;
    player.lives = isWin ? 2 : 0;
    player.alive = isWin;
    player.escaped = isWin;
    player.group.position.copy(player.pos);
    camera.position.set(player.pos.x + 3.4, 3.6, player.pos.z + 7.2);
    camera.lookAt(player.pos.x, 1.0, player.pos.z - 2.0);
    hud.showEnd({
      escaped: isWin,
      score: player.score,
      distance: Math.abs(player.pos.z),
      pickups: player.pickups,
      bestScore: Math.max(player.score, 4280),
      reason: isWin ? '' : 'Sliced by the Carving Chef near the roasting oven!',
    });
  }
}
