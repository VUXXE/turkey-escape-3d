// Deterministic ?shot=start|play|kitchen|end|escaped staging driven by the real 3D simulation.
import { THREE } from '../vendor/three-bundle.min.js';
import { STEP, TOTAL_LENGTH } from './config.js';

function steerAutopilot(player, world, hazards, chasers) {
  let moveX = 0;
  let moveZ = 1;
  let jumpPressed = false;
  let dashPressed = false;

  const stageId = world.getStageId(player.pos.z);
  const nextKey = world.pickups.find((p) => !p.collected && p.kind === 'key' && p.stageId === stageId && p.z < player.pos.z + 10);
  const targetX = nextKey ? nextKey.x : 0;

  if (targetX > player.pos.x + 0.6) moveX = 0.7;
  else if (targetX < player.pos.x - 0.6) moveX = -0.7;

  for (const b of hazards.bladeTraps) {
    if (Math.abs(b.z - player.pos.z) < 2.2 && Math.abs(b.mesh.position.x - player.pos.x) < 2.0) {
      jumpPressed = true;
      dashPressed = true;
    }
  }
  for (const o of hazards.ovens) {
    if (Math.hypot(o.x - player.pos.x, o.z - player.pos.z) < o.maxRadius + 1.0) {
      moveX = player.pos.x >= o.x ? 1 : -1;
    }
  }
  for (const c of chasers.chasers) {
    if (c.group.position.distanceTo(player.pos) < 4.5) dashPressed = true;
  }

  return { moveX, moveZ, jumpPressed, jumpHeld: jumpPressed, dashPressed, kickPressed: false, crouch: false };
}

export function stageShot(shotName, { player, world, hazards, chasers, particles, hud, minimap, camera, setCameraYaw }) {
  if (shotName === 'start') {
    // Frame Turkey, Farmer, Dog, flying Knife, and glowing Clay Oven cleanly in the right 58% of the cover.
    player.pos.set(-1.3, 0, -15.2);
    player.yaw = Math.PI * 1.2;
    player.group.position.copy(player.pos);
    player.group.rotation.y = player.yaw;

    if (chasers.chasers[0]) {
      const f = chasers.chasers[0];
      f.group.position.set(-4.0, 0, -11.4);
      f.yaw = Math.atan2(player.pos.x - f.group.position.x, player.pos.z - f.group.position.z);
      f.group.rotation.y = f.yaw;
      f.state = 'chase';
      f.anim.play('run', 1.0);
      f.badge.visible = true;
      f.badge.material.color.setHex(0xef4444);
    }
    if (chasers.chasers[1]) {
      const d = chasers.chasers[1];
      d.group.position.set(0.2, 0, -11.4);
      d.yaw = Math.atan2(player.pos.x - d.group.position.x, player.pos.z - d.group.position.z);
      d.group.rotation.y = d.yaw;
      d.state = 'chase';
      d.anim.play('run', 1.0);
    }

    // Bring glowing Clay Oven right into the cover right-midground so all 4 key elements shine!
    const oven = hazards.ovens[0];
    if (oven) {
      oven.mesh.position.set(-3.4, 0, -17.2);
      oven.mesh.rotation.y = Math.PI * 0.62;
      oven.glow.position.set(-3.4, 0.72, -17.2);
      oven.ring.position.set(-3.4, 0.06, -17.2);
      oven.ring.scale.setScalar(2.4);
      oven.x = -3.4;
      oven.z = -17.2;
      particles.spawnEmber(-3.4, -17.2);
      particles.spawnEmber(-3.4, -17.2);
    }

    chasers.throwKnife(new THREE.Vector3(-3.0, 0, -12.4), new THREE.Vector3(0.45, 0, -0.89).normalize(), false);
    particles.spawnFeathers(player.pos, 14, 3.8);

    for (let i = 0; i < 16; i++) {
      player.anim.mixer?.update(STEP);
      chasers.chasers.forEach((c) => c.anim.mixer?.update(STEP));
      particles.update(STEP, player.pos.z);
    }
    setCameraYaw(-0.18);
    camera.position.set(2.2, 2.8, -20.0);
    camera.lookAt(-0.1, 1.05, -13.4);
    hud.showTitle(0);
    return;
  }

  if (shotName === 'play') {
    hud.showPlaying();
    for (let step = 0; step < 12 / STEP; step++) {
      const input = steerAutopilot(player, world, hazards, chasers);
      player.update(STEP, input, 0, world, hazards);
      chasers.update(STEP, player, world);
      hazards.update(STEP, player, chasers);
      world.update(STEP, player, hud);
      particles.update(STEP, player.pos.z);
    }
    player.invulnTimer = 0;
    player.mesh.visible = true;
    hud.bannerTimer = 0;
    hud.bannerEl.classList.add('hidden');

    if (chasers.chasers[1]) {
      const dog = chasers.chasers[1];
      dog.group.position.set(player.pos.x - 2.4, 0, player.pos.z + 2.6);
      dog.yaw = Math.atan2(player.pos.x - dog.group.position.x, player.pos.z - dog.group.position.z);
      dog.group.rotation.y = dog.yaw;
      dog.state = 'chase';
      dog.badge.visible = true;
      dog.badge.material.color.setHex(0xef4444);
    }
    if (chasers.chasers[0]) {
      const f = chasers.chasers[0];
      f.group.position.set(player.pos.x + 2.5, 0, player.pos.z + 3.2);
      f.yaw = Math.atan2(player.pos.x - f.group.position.x, player.pos.z - f.group.position.z);
      f.group.rotation.y = f.yaw;
      f.state = 'chase';
      f.badge.visible = true;
      f.badge.material.color.setHex(0xef4444);
      chasers.throwKnife(f.group.position, new THREE.Vector3(-0.44, 0, -0.9).normalize(), false);
    }
    particles.spawnFeathers(player.pos, 12, 4.0);
    particles.spawnPopup(player.pos, '*GOBBLE!*', '#fde047');

    const alert = chasers.update(STEP, player, world);
    hazards.update(STEP, player, chasers);
    const stageId = world.update(STEP, player, hud);
    particles.update(STEP, player.pos.z);
    hud.update(STEP, player, stageId, alert);
    minimap.render(player, world, hazards, chasers);
    setCameraYaw(0.36);
    camera.position.set(player.pos.x - 4.0, player.pos.y + 3.5, player.pos.z + 5.6);
    camera.lookAt(player.pos.x + 0.6, player.pos.y + 1.0, player.pos.z - 1.4);
    return;
  }

  if (shotName === 'kitchen') {
    hud.showPlaying();
    player.pos.set(-0.6, 0, -318);
    player.score = 3840;
    player.pickups = 22;
    player.keysInStage = 1;
    player.lives = 2;
    player.combo = 4;
    player.furthestZ = 318;
    player.group.position.copy(player.pos);

    if (chasers.chasers[4]) {
      const chef = chasers.chasers[4];
      chef.group.position.set(2.5, 0, -314.8);
      chef.yaw = Math.atan2(player.pos.x - chef.group.position.x, player.pos.z - chef.group.position.z);
      chef.group.rotation.y = chef.yaw;
      chef.state = 'chase';
      chef.badge.visible = true;
      chef.badge.material.color.setHex(0xef4444);
      chasers.throwKnife(chef.group.position, new THREE.Vector3(-0.52, 0, -0.85).normalize(), true);
    }
    if (chasers.chasers[5]) {
      const farmer = chasers.chasers[5];
      farmer.group.position.set(-3.1, 0, -324.5);
      farmer.state = 'chase';
      farmer.badge.visible = true;
      farmer.badge.material.color.setHex(0xef4444);
    }
    particles.spawnFeathers(player.pos, 14, 4.4);
    particles.spawnPopup(player.pos, 'CRAN-BOOST!', '#fb7185');

    for (let i = 0; i < 18; i++) {
      player.update(STEP, { moveX: -0.25, moveZ: 1, jumpPressed: false, jumpHeld: false, dashPressed: false, kickPressed: false, crouch: false }, 0, world, hazards);
      const alert = chasers.update(STEP, player, world);
      hazards.update(STEP, player, chasers);
      const stageId = world.update(STEP, player, hud);
      particles.update(STEP, player.pos.z);
      hud.update(STEP, player, stageId, alert);
    }
    hud.bannerTimer = 0;
    hud.bannerEl.classList.add('hidden');
    minimap.render(player, world, hazards, chasers);
    setCameraYaw(-0.42);
    camera.position.set(player.pos.x - 4.6, player.pos.y + 3.6, player.pos.z + 5.8);
    camera.lookAt(player.pos.x + 1.0, player.pos.y + 1.0, player.pos.z - 2.0);
    return;
  }

  if (shotName === 'end' || shotName === 'escaped') {
    const isWin = shotName === 'escaped';
    player.pos.set(-2.4, 0, isWin ? -TOTAL_LENGTH - 5.5 : -322);
    player.yaw = Math.PI * 0.22;
    player.score = isWin ? 5920 : 3410;
    player.pickups = isWin ? 29 : 21;
    player.lives = isWin ? 3 : 0;
    player.alive = isWin;
    player.escaped = isWin;
    player.group.position.copy(player.pos);
    player.group.rotation.y = player.yaw;

    if (isWin && world.gates[4]) {
      world.gates[4].open = true;
      world.gates[4].beaconMat.color.setHex(0x22c55e);
      world.gates[4].doorLeft.rotation.y = -1.35;
      world.gates[4].doorRight.rotation.y = Math.PI + 1.35;
    }
    particles.spawnFeathers(player.pos, 18, 4.6);
    for (let i = 0; i < 10; i++) particles.update(STEP, player.pos.z);

    camera.position.set(player.pos.x + 3.2, 2.7, player.pos.z + 5.2);
    camera.lookAt(player.pos.x + 1.4, 1.0, player.pos.z - 0.8);
    hud.showEnd({
      escaped: isWin,
      score: player.score,
      distance: isWin ? TOTAL_LENGTH : 322,
      pickups: player.pickups,
      bestScore: Math.max(player.score, 5920),
      rank: isWin ? 'S' : 'B',
      feats: ['Ghost Turkey', 'Barrel Bowler', 'Close Shave', 'Corn Connoisseur'],
      reason: isWin ? '' : 'Sliced by the Carving Chef near the roasting oven!',
    });
  }
}
