// Polyfork GLB asset loader, scaling normalization, animated character rigs, and turkey feather fan builder.
import { THREE, GLTFLoader, SkeletonUtils } from '../vendor/three-bundle.min.js';
import { MODEL_MANIFEST } from './config.js';

export class AssetStore {
  constructor() {
    this.loader = new GLTFLoader();
    this.templates = new Map();
    this.clips = new Map();
  }

  async loadAll(onProgress) {
    const entries = Object.entries(MODEL_MANIFEST);
    let done = 0;

    await Promise.all(
      entries.map(async ([key, spec]) => {
        const gltf = await this.loader.loadAsync(spec.file);
        const wrapper = new THREE.Group();
        const root = gltf.scene;
        root.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });

        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        box.getSize(size);
        const scale = size.y > 0.001 ? spec.targetHeight / size.y : 1;
        root.scale.setScalar(scale);

        box.setFromObject(root);
        const center = new THREE.Vector3();
        box.getCenter(center);
        root.position.set(-center.x, -box.min.y, -center.z);
        wrapper.add(root);

        this.templates.set(key, wrapper);
        if (gltf.animations && gltf.animations.length > 0) {
          this.clips.set(key, gltf.animations);
        }
        done += 1;
        if (onProgress) onProgress(done / entries.length);
      }),
    );
  }

  instantiate(key) {
    const tpl = this.templates.get(key);
    if (!tpl) return new THREE.Group();
    return tpl.clone(true);
  }

  instantiateAnimated(key) {
    const tpl = this.templates.get(key);
    if (!tpl) return { mesh: new THREE.Group(), mixer: null, actions: {}, play: () => {} };
    const mesh = SkeletonUtils.clone(tpl);
    mesh.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    const animations = this.clips.get(key) || [];
    const mixer = new THREE.AnimationMixer(mesh);
    const actions = {};
    for (const clip of animations) {
      actions[clip.name.toLowerCase()] = mixer.clipAction(clip);
    }
    let currentName = null;
    const play = (name, timeScale = 1) => {
      const targetKey = name.toLowerCase();
      const next = actions[targetKey] || Object.values(actions)[0];
      if (!next) return;
      next.timeScale = timeScale;
      if (currentName === targetKey) return;
      if (currentName && actions[currentName]) {
        actions[currentName].fadeOut(0.14);
      }
      next.reset().fadeIn(0.14).play();
      currentName = targetKey;
    };
    play('idle');
    return { mesh, mixer, actions, play };
  }

  createTurkeyHero() {
    const anim = this.instantiateAnimated('turkeyBase');
    const root = anim.mesh;

    // Tint base chicken plumage into warm Thanksgiving chestnut-bronze.
    root.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.color) {
            const c = m.color;
            const lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
            if (lum > 0.65) {
              m.color = new THREE.Color(0x6b3a1e);
            }
          }
        });
      }
    });

    // Build iconic fanned Thanksgiving turkey tail feathers.
    const tailFan = new THREE.Group();
    const featherColors = [0x8b261d, 0xd96b27, 0xe8a838, 0x5c2e14, 0xc93b2b, 0x5c2e14, 0xe8a838, 0xd96b27, 0x8b261d];
    const featherGeo = new THREE.CapsuleGeometry(0.055, 0.42, 4, 8);
    const tipGeo = new THREE.SphereGeometry(0.062, 8, 6);
    const tipMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });

    for (let i = 0; i < featherColors.length; i++) {
      const t = (i / (featherColors.length - 1)) - 0.5;
      const pivot = new THREE.Group();
      pivot.rotation.z = -t * 1.45;
      pivot.rotation.x = -0.35 - Math.abs(t) * 0.15;

      const mat = new THREE.MeshStandardMaterial({ color: featherColors[i], roughness: 0.65 });
      const plume = new THREE.Mesh(featherGeo, mat);
      plume.position.y = 0.28;
      plume.scale.set(1.1, 1.0, 0.38);
      plume.castShadow = true;

      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.y = 0.5;
      tip.scale.set(1.05, 0.7, 0.4);

      pivot.add(plume, tip);
      tailFan.add(pivot);
    }
    tailFan.position.set(0, 0.46, -0.28);
    root.add(tailFan);

    // Add crimson wattle and snood on the turkey's head/neck.
    const wattleMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const wattle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), wattleMat);
    wattle.scale.set(0.85, 1.35, 0.85);
    const snood = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.14, 8), wattleMat);
    snood.rotation.x = Math.PI * 0.85;

    const headBone = root.getObjectByName('Head');
    if (headBone) {
      wattle.position.set(0, -0.05, 0.12);
      snood.position.set(0, 0.03, 0.16);
      headBone.add(wattle, snood);
    } else {
      wattle.position.set(0, 0.72, 0.28);
      snood.position.set(0, 0.82, 0.32);
      root.add(wattle, snood);
    }

    anim.tailFan = tailFan;
    return anim;
  }

  attachWeapon(characterRoot, weaponKey) {
    const weapon = this.instantiate(weaponKey);
    const hand = characterRoot.getObjectByName('RightHand') || characterRoot.getObjectByName('HandR');
    if (hand) {
      weapon.scale.setScalar(0.55);
      weapon.rotation.set(Math.PI * 0.45, 0, Math.PI * 0.15);
      weapon.position.set(0, 0.05, 0.05);
      hand.add(weapon);
    } else {
      weapon.scale.setScalar(0.75);
      weapon.position.set(0.45, 1.05, 0.35);
      weapon.rotation.x = Math.PI * 0.35;
      characterRoot.add(weapon);
    }
    return weapon;
  }
}
