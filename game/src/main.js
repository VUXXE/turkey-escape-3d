// Main bootstrap, WebGL renderer setup, difficulty selection, radar minimap, and fixed-step loop.
import { THREE } from '../vendor/three-bundle.min.js';
import { DIFFICULTIES, STAGES, STEP } from './config.js';
import { AssetStore } from './assets.js';
import { SoundEngine } from './audio.js';
import { ParticleSystem } from './particles.js';
import { HazardManager } from './hazards.js';
import { MinimapRadar } from './minimap.js';
import { TurkeyPlayer } from './player.js';
import { ChaserManager } from './ai.js';
import { GameWorld } from './world.js';
import { HudController } from './hud.js';
import { stageShot } from './shots.js';

const BEST_STORAGE_KEY = 'pluck_run_best_v2';

function loadBestScore() {
  try {
    return Number(localStorage.getItem(BEST_STORAGE_KEY) || '0') || 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    const prev = loadBestScore();
    if (score > prev) localStorage.setItem(BEST_STORAGE_KEY, String(score));
  } catch {
    // Ignore storage restriction
  }
}

async function boot() {
  const canvas = document.getElementById('game');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STAGES[0].skyHex);
  scene.fog = new THREE.FogExp2(STAGES[0].fogHex, 0.014);

  const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 170);

  const hemiLight = new THREE.HemisphereLight(0xffe7c2, 0x5c3c24, 1.22);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff0d4, 2.1);
  sunLight.position.set(16, 26, 14);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 90;
  const sc = 24;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  scene.add(sunLight);
  scene.add(sunLight.target);

  const hud = new HudController();
  const sound = new SoundEngine();
  const particles = new ParticleSystem(scene);
  const assets = new AssetStore();
  await assets.loadAll((ratio) => hud.setLoading(ratio));

  const heroAnim = assets.createTurkeyHero();
  const player = new TurkeyPlayer(scene, heroAnim, sound, particles);
  const chasers = new ChaserManager(scene, assets, sound, particles);
  const hazards = new HazardManager(scene, assets, sound, particles);
  const world = new GameWorld(scene, assets, sound, particles, hazards);
  const minimap = new MinimapRadar(document.getElementById('minimap'));

  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const seed = Number(params.get('seed') || '1') || 1;

  let selectedDiff = DIFFICULTIES.normal;
  world.build(seed, chasers);

  let mode = 'title';
  let cameraYaw = 0;
  let cameraPitch = 0.42;
  let cameraDist = 8.4;
  let shakeTimer = 0;
  let prevLives = player.lives;

  const keys = new Set();
  let jumpQueued = false;
  let dashQueued = false;
  let decoyQueued = false;
  let kickQueued = false;
  let dragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedDiff = DIFFICULTIES[btn.dataset.diff] || DIFFICULTIES.normal;
    });
  });

  function startRun() {
    sound.unlock();
    sound.playGobble();
    player.reset(selectedDiff);
    world.build(seed, chasers);
    prevLives = player.lives;
    cameraYaw = 0;
    mode = 'playing';
    hud.showPlaying();
    hud.flashBanner('RUN, TURKEY, RUN!', 1.6);
  }

  function finishRun() {
    mode = 'ended';
    saveBestScore(player.score);
    hud.showEnd({
      escaped: player.escaped,
      score: player.score,
      distance: player.furthestZ,
      pickups: player.pickups,
      bestScore: loadBestScore(),
      rank: player.computeRank(),
      feats: [...player.feats],
      reason: player.causeOfLoss,
    });
  }

  document.getElementById('btn-start').addEventListener('click', startRun);
  document.getElementById('btn-restart').addEventListener('click', startRun);
  document.getElementById('btn-to-title').addEventListener('click', () => {
    mode = 'title';
    player.reset(selectedDiff);
    world.build(seed, chasers);
    hud.showTitle(loadBestScore());
  });
  document.getElementById('btn-restart-pause').addEventListener('click', startRun);
  document.getElementById('btn-resume').addEventListener('click', () => {
    if (mode === 'paused') {
      mode = 'playing';
      hud.showPause(false);
    }
  });
  document.getElementById('btn-pause').addEventListener('click', () => {
    if (mode === 'playing') {
      mode = 'paused';
      hud.showPause(true);
    } else if (mode === 'paused') {
      mode = 'playing';
      hud.showPause(false);
    }
  });
  document.getElementById('btn-mute').addEventListener('click', () => {
    hud.setMuted(sound.toggleMute());
  });

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    keys.add(e.code);
    if (e.code === 'Space' && !e.repeat) jumpQueued = true;
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && !e.repeat) dashQueued = true;
    if (e.code === 'KeyF' && !e.repeat) decoyQueued = true;
    if (e.code === 'KeyE' && !e.repeat) kickQueued = true;
    if (e.code === 'KeyM' && !e.repeat) hud.setMuted(sound.toggleMute());
    if (e.code === 'Escape' && !e.repeat) {
      if (mode === 'playing') {
        mode = 'paused';
        hud.showPause(true);
      } else if (mode === 'paused') {
        mode = 'playing';
        hud.showPause(false);
      }
    }
    if (e.code === 'Enter' && (mode === 'title' || mode === 'ended')) {
      startRun();
    }
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    sound.unlock();
    if (e.button === 2) {
      dashQueued = true;
      return;
    }
    dragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    if (e.button === 0 && mode === 'playing') {
      canvas.dataset.downAt = `${e.clientX},${e.clientY}`;
    }
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastMouseX;
    const dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    cameraYaw -= dx * 0.0055;
    cameraPitch = Math.max(0.2, Math.min(0.85, cameraPitch + dy * 0.004));
  });
  window.addEventListener('mouseup', (e) => {
    if (dragging && e.button === 0 && mode === 'playing' && canvas.dataset.downAt) {
      const [sx, sy] = canvas.dataset.downAt.split(',').map(Number);
      if (Math.hypot(e.clientX - sx, e.clientY - sy) < 6) decoyQueued = true;
    }
    dragging = false;
  });
  canvas.addEventListener('wheel', (e) => {
    cameraDist = Math.max(5.5, Math.min(13.5, cameraDist + e.deltaY * 0.004));
  }, { passive: true });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  function updateAtmosphere(stageId, dt) {
    const st = STAGES[stageId] || STAGES[0];
    scene.background.lerp(new THREE.Color(st.skyHex), Math.min(1, 3 * dt));
    scene.fog.color.lerp(new THREE.Color(st.fogHex), Math.min(1, 3 * dt));
    sunLight.position.set(player.pos.x + 14, 24, player.pos.z + 12);
    sunLight.target.position.copy(player.pos);
  }

  function updateCamera(dt) {
    const desired = new THREE.Vector3(
      player.pos.x + Math.sin(cameraYaw) * cameraDist * Math.cos(cameraPitch),
      player.pos.y + 1.5 + Math.sin(cameraPitch) * cameraDist,
      player.pos.z + Math.cos(cameraYaw) * cameraDist * Math.cos(cameraPitch),
    );
    camera.position.lerp(desired, Math.min(1, 10 * dt));
    if (shakeTimer > 0) {
      shakeTimer -= dt;
      camera.position.x += (Math.random() - 0.5) * 0.35;
      camera.position.y += (Math.random() - 0.5) * 0.35;
    }
    camera.lookAt(player.pos.x, player.pos.y + 1.15, player.pos.z - 2.6);
  }

  if (shotName) {
    mode = 'shot';
    stageShot(shotName, {
      player,
      world,
      hazards,
      chasers,
      particles,
      hud,
      minimap,
      camera,
      setCameraYaw: (y) => { cameraYaw = y; },
    });
    const st = STAGES[world.getStageId(player.pos.z)] || STAGES[0];
    scene.background.setHex(player.escaped ? 0xf59e0b : st.skyHex);
    scene.fog.color.setHex(player.escaped ? 0xe9a46b : st.fogHex);
    sunLight.position.set(player.pos.x + 14, 24, player.pos.z + 12);
    sunLight.target.position.copy(player.pos);
    renderer.render(scene, camera);
    window.__SHOT_READY = true;
    return;
  }

  hud.showTitle(loadBestScore());
  let lastTime = performance.now();
  let accum = 0;

  function tick(now) {
    requestAnimationFrame(tick);
    const frameDt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (mode === 'title') {
      const t = now * 0.00035;
      camera.position.set(Math.sin(t) * 6, 4.2, -16 + Math.cos(t) * 4);
      camera.lookAt(0, 1.0, -10);
      player.anim.mixer?.update(frameDt);
      chasers.chasers.forEach((c) => c.anim.mixer?.update(frameDt));
      particles.update(frameDt, -12);
      renderer.render(scene, camera);
      return;
    }

    if (mode === 'playing') {
      accum += frameDt;
      let stageId = world.getStageId(player.pos.z);
      let alertState = 'patrol';

      while (accum >= STEP) {
        accum -= STEP;
        const moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
        const moveZ = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
        const crouch = keys.has('KeyC') || keys.has('ControlLeft') || keys.has('ControlRight');

        if (decoyQueued) {
          const decoyPos = player.emitGobbleDecoy();
          if (decoyPos) chasers.onGobbleDecoy(decoyPos);
          decoyQueued = false;
        }

        player.update(STEP, {
          moveX,
          moveZ,
          jumpPressed: jumpQueued,
          jumpHeld: keys.has('Space'),
          dashPressed: dashQueued,
          kickPressed: kickQueued,
          crouch,
        }, cameraYaw, world, hazards);
        jumpQueued = false;
        dashQueued = false;
        kickQueued = false;

        alertState = chasers.update(STEP, player, world);
        hazards.update(STEP, player, chasers);
        stageId = world.update(STEP, player, hud);
        particles.update(STEP, player.pos.z);

        if (player.lives < prevLives) {
          prevLives = player.lives;
          shakeTimer = 0.28;
        }
        if (!player.alive || player.escaped) {
          finishRun();
          break;
        }
      }

      sound.updateMusic(frameDt, mode === 'playing', Math.min(2, stageId));
      hud.update(frameDt, player, stageId, alertState);
      minimap.render(player, world, hazards, chasers);
      updateAtmosphere(stageId, frameDt);
      updateCamera(frameDt);
    }

    renderer.render(scene, camera);
  }

  requestAnimationFrame(tick);
}

boot().catch((err) => {
  console.error(err);
});
