// HUD, Title, Difficulty Selector, Pause, Cooldown Pills, and End Screen controller.
import { PLAYER_CFG, STAGES, TOTAL_LENGTH } from './config.js';
import { AI_CHASE, AI_SEARCH } from './ai.js';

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
    this.scoreEl = document.getElementById('hud-score');
    this.distEl = document.getElementById('hud-dist');
    this.keysEl = document.getElementById('hud-keys');
    this.livesEl = document.getElementById('hud-lives');
    this.dashEl = document.getElementById('hud-dash');
    this.progressEl = document.getElementById('hud-progress');
    this.comboEl = document.getElementById('hud-combo');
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
    this.titleBestEl.textContent = `BEST: ${bestScore}`;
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
    this.muteBtn.textContent = muted ? 'SFX OFF' : 'SFX ON';
  }

  update(dt, player, stageId, alertState) {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerEl.classList.add('hidden');
    }

    const stage = STAGES[stageId] || STAGES[0];
    this.stageEl.textContent = stage.name;

    this.alertEl.className = 'alert-pill';
    if (player.hidden) {
      this.alertEl.textContent = 'HIDDEN';
      this.alertEl.classList.add('state-hidden');
    } else if (alertState === AI_CHASE) {
      this.alertEl.textContent = 'SPOTTED!';
      this.alertEl.classList.add('state-danger');
    } else if (alertState === AI_SEARCH) {
      this.alertEl.textContent = 'SEARCHING';
      this.alertEl.classList.add('state-warn');
    } else {
      this.alertEl.textContent = 'CLEAR';
      this.alertEl.classList.add('state-safe');
    }

    this.scoreEl.textContent = String(player.score);
    const pct = Math.min(100, Math.max(0, Math.round((Math.max(0, -player.pos.z) / TOTAL_LENGTH) * 100)));
    this.distEl.textContent = `${pct}%`;
    this.progressEl.style.width = `${pct}%`;
    this.keysEl.textContent = `${player.keysInStage} / ${stage.keysNeeded}`;
    this.dashEl.style.width = `${Math.round(player.dashEnergy)}%`;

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
      const pip = document.createElement('span');
      pip.className = i < player.lives ? 'life-pip' : 'life-pip lost';
      this.livesEl.appendChild(pip);
    }
  }
}
