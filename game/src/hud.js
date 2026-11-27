// HUD, Title, Difficulty Selector, Pause, Hotbar Cooldowns, and Proclamation End Screen controller.
import { PLAYER_CFG, STAGES, TOTAL_LENGTH } from './config.js';
import { AI_CHASE, AI_SEARCH } from './ai.js';

const FEATHER_SVG_PATH = 'M19 3C12 4 7 9 5 17l-2 4 4-2c8-2 13-7 14-14l-2-2zm-4 6l-6 6-1-1 6-6 1 1z';

export class HudController {
  constructor() {
    this.hud = document.getElementById('hud');
    this.loadingOverlay = document.getElementById('overlay-loading');
    this.loadingFill = document.getElementById('loading-fill');
    this.loadingText = document.getElementById('loading-text');
    this.titleOverlay = document.getElementById('overlay-title');
    this.pauseOverlay = document.getElementById('overlay-pause');
    this.endOverlay = document.getElementById('overlay-end');
    this.endCard = document.getElementById('end-card');

    this.stageEl = document.getElementById('hud-stage');
    this.alertEl = document.getElementById('hud-alert');
    this.alertTextEl = document.getElementById('hud-alert-text');
    this.scoreEl = document.getElementById('hud-score');
    this.distEl = document.getElementById('hud-dist');
    this.keysEl = document.getElementById('hud-keys');
    this.keysPips = document.getElementById('hud-keys-pips');
    this.livesEl = document.getElementById('hud-lives');
    this.dashEl = document.getElementById('hud-dash');
    this.progressEl = document.getElementById('hud-progress');
    this.comboEl = document.getElementById('hud-combo');
    this.boostEl = document.getElementById('hud-boost');
    this.bannerEl = document.getElementById('hud-banner');
    this.muteBtn = document.getElementById('btn-mute');
    this.titleBestEl = document.getElementById('title-best');

    this.pillDash = document.getElementById('pill-dash');
    this.pillHide = document.getElementById('pill-hide');
    this.pillDecoy = document.getElementById('pill-decoy');
    this.pillKick = document.getElementById('pill-kick');

    this.bannerTimer = 0;
  }

  setLoading(ratio) {
    const pct = Math.round(ratio * 100);
    this.loadingFill.style.width = `${pct}%`;
    this.loadingText.textContent = `${pct}%`;
  }

  showTitle(bestScore) {
    this.loadingOverlay.classList.add('hidden');
    this.hud.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.endOverlay.classList.add('hidden');
    this.titleOverlay.classList.remove('hidden');
    this.titleBestEl.textContent = String(bestScore);
  }

  showPlaying() {
    this.loadingOverlay.classList.add('hidden');
    this.titleOverlay.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.endOverlay.classList.add('hidden');
    this.hud.classList.remove('hidden');
  }

  showPause(paused) {
    this.pauseOverlay.classList.toggle('hidden', !paused);
  }

  showEnd({ escaped, score, distance, pickups, bestScore, rank, feats, reason }) {
    this.hud.classList.add('hidden');
    this.pauseOverlay.classList.add('hidden');
    this.titleOverlay.classList.add('hidden');
    this.endOverlay.classList.remove('hidden');

    this.endCard.classList.toggle('victory', escaped);
    document.getElementById('end-eyebrow').textContent = escaped ? 'PRESIDENTIAL PARDON' : 'DINNER BELL RANG';
    document.getElementById('end-title').textContent = escaped ? 'ESCAPED TO FREEDOM!' : 'CAUGHT FOR DINNER!';
    document.getElementById('end-subtitle').textContent = escaped
      ? 'You outsmarted the Farmer, dodged flying cleavers, and broke out of the Thanksgiving Kitchen!'
      : reason || 'The Farmer and Carving Chef caught up to you.';
    document.getElementById('end-score').textContent = String(score);
    document.getElementById('end-dist').textContent = `${Math.round(distance)}m`;
    document.getElementById('end-pickups').textContent = String(pickups);
    document.getElementById('end-best').textContent = String(bestScore);
    document.getElementById('end-rank').textContent = rank || (escaped ? 'A' : 'C');

    const featsEl = document.getElementById('end-feats');
    featsEl.innerHTML = '';
    const list = feats && feats.length > 0 ? feats : ['Brave Gobbler'];
    for (const f of list) {
      const tag = document.createElement('span');
      tag.className = 'feat-chip';
      tag.textContent = f;
      featsEl.appendChild(tag);
    }
  }

  flashBanner(text, seconds = 1.8) {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.remove('hidden');
    this.bannerTimer = seconds;
  }

  setMuted(muted) {
    this.muteBtn.textContent = muted ? 'MUTE' : 'SFX';
  }

  update(dt, player, stageId, alertState) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerEl.classList.add('hidden');
    }

    const stage = STAGES[stageId] || STAGES[0];
    this.stageEl.textContent = stage.name;

    this.alertEl.className = 'alert-chip';
    if (player.hidden) {
      this.alertTextEl.textContent = 'HIDDEN';
      this.alertEl.classList.add('state-hidden');
    } else if (alertState === AI_CHASE) {
      this.alertTextEl.textContent = 'SPOTTED!';
      this.alertEl.classList.add('state-danger');
    } else if (alertState === AI_SEARCH) {
      this.alertTextEl.textContent = 'SEARCHING';
      this.alertEl.classList.add('state-warn');
    } else {
      this.alertTextEl.textContent = 'CLEAR';
      this.alertEl.classList.add('state-safe');
    }

    this.scoreEl.textContent = String(player.score);
    const pct = Math.min(100, Math.max(0, Math.round((Math.max(0, -player.pos.z) / TOTAL_LENGTH) * 100)));
    this.distEl.textContent = `${pct}%`;
    this.progressEl.style.width = `${pct}%`;
    this.keysEl.textContent = `${player.keysInStage} / ${stage.keysNeeded}`;
    this.dashEl.style.width = `${Math.round(player.dashEnergy)}%`;

    if (this.keysPips) {
      const svgs = this.keysPips.querySelectorAll('.key-svg');
      svgs.forEach((svg, idx) => svg.classList.toggle('collected', idx < player.keysInStage));
    }

    this.boostEl?.classList.toggle('hidden', player.boostTimer <= 0);
    this.pillDash?.classList.toggle('ready', player.dashEnergy >= PLAYER_CFG.dashCost);
    this.pillHide?.classList.toggle('active', player.hidden);
    this.pillDecoy?.classList.toggle('ready', player.decoyTimer <= 0);
    this.pillKick?.classList.toggle('ready', player.kickTimer <= 0);

    if (player.combo > 1) {
      this.comboEl.textContent = `x${player.combo}`;
      this.comboEl.classList.remove('hidden');
    } else {
      this.comboEl.classList.add('hidden');
    }

    this.livesEl.innerHTML = '';
    for (let i = 0; i < player.maxLives; i++) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', i < player.lives ? 'life-svg' : 'life-svg lost');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', FEATHER_SVG_PATH);
      svg.appendChild(path);
      this.livesEl.appendChild(svg);
    }
  }
}
