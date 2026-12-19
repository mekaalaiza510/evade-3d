// ==========================================================================
// 1. DOM REFERENCES & GLOBAL STATE
// ==========================================================================
const HOME_PORTFOLIO_URL = 'https://mekaalaiza510.github.io/';

const modeSelect = document.getElementById('gamemode-select');
const insaneToggle = document.getElementById('insane-toggle');
const insaneBox = document.getElementById('insane-box');
const levelBangHud = document.getElementById('level-bang-hud');
const exitCountdownEl = document.getElementById('exit-countdown');
const exitToastEl = document.getElementById('exit-status-toast');
const jumpscareOverlay = document.getElementById('jumpscare-overlay');
const touchControlsEl = document.getElementById('touch-controls');
const btnTouchFullscreen = document.getElementById('btn-touch-fullscreen');
const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
const gamepadBadgeEl = document.getElementById('gamepad-badge');
const timerEl = document.getElementById('timer');
const phaseUiEl = document.getElementById('phase-ui');
const phaseNameEl = document.getElementById('phasename');
const stateDisplayEl = document.getElementById('state-display');
const pauseMapWarningEl = document.getElementById('pause-map-warning');
const menuOverlay = document.getElementById('menu-overlay');
const deathStats = document.getElementById('death-stats');
const btnResume = document.getElementById('btn-resume');
const btnGoHome = document.getElementById('btn-go-home');

const isTouchDevice = ('ontouchstart' in window) ||
    (navigator.maxTouchPoints > 0) ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

const LEVEL_BANG_EXIT_DURATION = 36.0;
const memeTypes = ['obunga', 'troll', 'gigachad', 'doge', 'shrek', 'scream'];

let gameMode = 'survival';
let isInsane = false;
let currentTheme = 'hotel';
let roundEnded = false;
let isPaused = true;
let gameStarted = false;
let isJumpscaring = false;
let isThirdPerson = false;
let endStatusKind = null; // 'death' | 'victory' | null

let survivalTime = 0;
let startTime = 0;
let animTimer = 0;
let wasGrounded = true;
let exitTimeLeft = LEVEL_BANG_EXIT_DURATION;
let cameraShakeTimer = 0;
let chaseMusicTimer = 0;
let lastScreamSoundTime = 0;

let jumpscareTimeoutId = null;
let impactShakeTimeoutId = null;
let emoteTimeoutId = null;
let toastTimeout = null;

let exitDoors = [];
let redStrobeLights = [];
let mapTextures = [];
let botTextures = [];
let mapMeshes = [];
let wallBoxes = [];
let platforms = [];
let navigationWaypoints = [];
let nextbots = [];

let keys = {};
let capsLockSlideConsumed = false;
let touchMoveVec = { x: 0, y: 0 };
let touchCrouchHeld = false;
let gpMoveVec = { x: 0, y: 0 };
let gpCrouchHeld = false;
let prevGpButtons = {};

let joystickTouchId = null;
let lookTouchId = null;
let lastLookX = 0;
let lastLookY = 0;

let menuFocusIndex = 0;
let menuNavCooldown = 0;
let pauseGuardFrames = 0;

let player = {
    x: 0, y: 3.0, z: 25, yaw: 0, pitch: 0,
    radius: 0.45, height: 3.0, velocityY: 0, isGrounded: true,
    canDoubleJump: true, hasDoubleJumped: false,
    baseSpeed: 0.13, speed: 0.13,
    toggleCrouchActive: false, holdCrouchActive: false,
    isSliding: false, slideTimer: 0, slideDirX: 0, slideDirZ: 0,
    slideJumpBoostTimer: 0
};

let highScore = parseFloat(localStorage.getItem('evade3d_highscore') || 0);
if (Number.isNaN(highScore)) highScore = 0;
document.getElementById('highscore').innerText = highScore.toFixed(2);

// ==========================================================================
// 2. FULLSCREEN, UI HELPERS & MENU NAVIGATION
// ==========================================================================
function isFullscreenActive() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function syncFullscreenUI() {
    const active = isFullscreenActive();
    if (btnTouchFullscreen) {
        btnTouchFullscreen.classList.toggle('is-fullscreen', active);
        btnTouchFullscreen.innerText = active ? 'EXIT FS' : 'FULLSCREEN';
    }
}

async function toggleFullscreenMode() {
    try {
        if (!isFullscreenActive()) {
            const rootEl = document.documentElement;
            if (rootEl.requestFullscreen) {
                await rootEl.requestFullscreen();
            } else if (rootEl.webkitRequestFullscreen) {
                await rootEl.webkitRequestFullscreen();
            }
        } else {
            if (document.exitFullscreen) {
                await document.exitFullscreen();
            } else if (document.webkitExitFullscreen) {
                await document.webkitExitFullscreen();
            }
        }
    } catch (_) {
        showExitToast('Fullscreen unavailable in this browser/frame.', false);
    } finally {
        syncFullscreenUI();
    }
}

document.addEventListener('fullscreenchange', syncFullscreenUI);
document.addEventListener('webkitfullscreenchange', syncFullscreenUI);

function syncInsaneUI() {
    insaneToggle.checked = isInsane;
    if (insaneBox) {
        insaneBox.setAttribute('aria-checked', String(isInsane));
        insaneBox.classList.toggle('checked', isInsane);
    }
}

function setSurvivalPhaseUI(phaseName, color) {
    phaseNameEl.innerText = phaseName;
    phaseUiEl.style.color = color;
}

function updateStandardHudVisibility() {
    if (currentTheme === 'levelbang') {
        document.getElementById('modename').innerText = 'LEVEL !';
        phaseUiEl.style.display = 'none';
        levelBangHud.style.display = 'block';
        exitCountdownEl.innerText = exitTimeLeft.toFixed(2);
    } else if (currentTheme === 'backrooms') {
        document.getElementById('modename').innerText = 'BACKROOMS';
        phaseUiEl.style.display = 'none';
        levelBangHud.style.display = 'none';
    } else {
        const displayName = gameMode === 'survival' ? 'SURVIVAL' : 'INFINITE';
        document.getElementById('modename').innerText = displayName;
        phaseUiEl.style.display = gameMode === 'survival' ? 'inline' : 'none';
        levelBangHud.style.display = 'none';
        if (gameMode === 'survival') {
            setSurvivalPhaseUI('SLOW', '#00ff66');
        }
    }
}

function updateTouchHudVisibility() {
    if (!isTouchDevice || !touchControlsEl) {
        if (touchControlsEl) {
            touchControlsEl.classList.remove('active-touch');
            touchControlsEl.setAttribute('aria-hidden', 'true');
        }
        document.body.classList.remove('touch-active');
        return;
    }
    const show = !isPaused && gameStarted && !isJumpscaring && !roundEnded;
    touchControlsEl.classList.toggle('active-touch', show);
    touchControlsEl.setAttribute('aria-hidden', String(!show));
    document.body.classList.toggle('touch-active', show);
    syncFullscreenUI();
}

function showExitToast(msg, isWin = false) {
    exitToastEl.innerText = msg;
    exitToastEl.style.borderColor = isWin ? '#00ff66' : '#ff3333';
    exitToastEl.style.color = isWin ? '#66ff99' : '#ff6666';
    exitToastEl.style.display = 'block';
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toastTimeout = null;
        exitToastEl.style.display = 'none';
    }, 2400);
}

function getVisibleMenuItems() {
    return Array.from(document.querySelectorAll('#menu-overlay .gp-focusable')).filter(el => {
        if (el.disabled) return false;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return el.offsetParent !== null;
    });
}

function updateMenuFocusVisual(items) {
    document.querySelectorAll('.gp-menu-focus').forEach(el => el.classList.remove('gp-menu-focus'));
    if (!items.length) return;
    menuFocusIndex = ((menuFocusIndex % items.length) + items.length) % items.length;
    const currentEl = items[menuFocusIndex];
    currentEl.classList.add('gp-menu-focus');
    currentEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function moveMenuFocus(delta) {
    const items = getVisibleMenuItems();
    if (!items.length) return;
    menuFocusIndex = (menuFocusIndex + delta + items.length) % items.length;
    updateMenuFocusVisual(items);
}

function activateFocusedMenuItem() {
    const items = getVisibleMenuItems();
    if (!items.length) return;
    menuFocusIndex = ((menuFocusIndex % items.length) + items.length) % items.length;
    const target = items[menuFocusIndex];
    if (!target) return;

    if (target.id === 'insane-box') {
        if (!insaneToggle.disabled) {
            isInsane = !insaneToggle.checked;
            syncInsaneUI();
            insaneToggle.dispatchEvent(new Event('change'));
        }
        return;
    }
    if (target.tagName === 'SELECT') {
        const opts = target.options;
        if (opts.length > 0) {
            target.selectedIndex = (target.selectedIndex + 1) % opts.length;
            target.dispatchEvent(new Event('change'));
        }
        return;
    }
    target.click();
}

function goToPortfolioHome() {
    window.location.href = HOME_PORTFOLIO_URL;
}

document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => {
            b.classList.remove('active');
            b.setAttribute('aria-selected', 'false');
        });
        document.querySelectorAll('.controls-panel').forEach(p => p.classList.remove('active'));
        btn.classList.add('active');
        btn.setAttribute('aria-selected', 'true');
        const panel = document.getElementById(btn.dataset.tab);
        if (panel) panel.classList.add('active');
    });
});

if (isTouchDevice) {
    document.body.classList.add('is-touch-device');
    const touchTabBtn = document.querySelector('.tab-btn[data-tab="panel-touch"]');
    if (touchTabBtn) touchTabBtn.click();
}

modeSelect.addEventListener('change', () => {
    gameMode = modeSelect.value;
    updateStandardHudVisibility();
});

insaneToggle.addEventListener('change', () => {
    isInsane = insaneToggle.checked;
    syncInsaneUI();
});

insaneBox.addEventListener('click', (e) => {
    if (e.target !== insaneToggle && !insaneToggle.disabled) {
        isInsane = !insaneToggle.checked;
        syncInsaneUI();
        insaneToggle.dispatchEvent(new Event('change'));
    }
});

insaneBox.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !insaneToggle.disabled) {
        e.preventDefault();
        isInsane = !insaneToggle.checked;
        syncInsaneUI();
        insaneToggle.dispatchEvent(new Event('change'));
    }
});

if (btnGoHome) {
    btnGoHome.addEventListener('click', goToPortfolioHome);
}

// ==========================================================================
// 3. JUMPSCARE CANVAS & SYNTHESIZED WEB AUDIO
// ==========================================================================
function renderBloodyFace() {
    const canvas = document.getElementById('bloody-face-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#5c3c3c';
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2 + 10, 115, 150, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#070000';
    ctx.beginPath();
    ctx.ellipse(w / 2 - 42, h / 2 - 22, 26, 18, -0.15, 0, Math.PI * 2);
    ctx.ellipse(w / 2 + 42, h / 2 - 22, 26, 18, 0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff0000';
    ctx.beginPath();
    ctx.arc(w / 2 - 42, h / 2 - 22, 6, 0, Math.PI * 2);
    ctx.arc(w / 2 + 42, h / 2 - 22, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#120000';
    ctx.beginPath();
    ctx.ellipse(w / 2, h / 2 + 58, 42, 54, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d8c8b8';
    for (let x = w / 2 - 28; x <= w / 2 + 20; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, h / 2 + 12);
        ctx.lineTo(x + 6, h / 2 + 28);
        ctx.lineTo(x + 12, h / 2 + 12);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(x, h / 2 + 104);
        ctx.lineTo(x + 6, h / 2 + 86);
        ctx.lineTo(x + 12, h / 2 + 104);
        ctx.fill();
    }

    const drips = [
        { x: w / 2 - 50, y: h / 2 - 10, len: 130, width: 10 },
        { x: w / 2 - 34, y: h / 2 - 5, len: 95, width: 7 },
        { x: w / 2 + 38, y: h / 2 - 10, len: 140, width: 11 },
        { x: w / 2 + 52, y: h / 2 - 8, len: 105, width: 8 },
        { x: w / 2 - 12, y: h / 2 - 75, len: 110, width: 9 },
        { x: w / 2 + 16, y: h / 2 - 80, len: 125, width: 8 },
        { x: w / 2 - 20, y: h / 2 + 95, len: 85, width: 10 },
        { x: w / 2 + 22, y: h / 2 + 92, len: 90, width: 9 }
    ];

    drips.forEach(d => {
        const grad = ctx.createLinearGradient(0, d.y, 0, d.y + d.len);
        grad.addColorStop(0, '#e60000');
        grad.addColorStop(0.6, '#990000');
        grad.addColorStop(1, 'rgba(90, 0, 0, 0.15)');
        ctx.fillStyle = grad;
        ctx.fillRect(d.x - d.width / 2, d.y, d.width, d.len);
    });
}
renderBloodyFace();

let audioCtx = null;

function initAudioContext() {
    try {
        if (!audioCtx) {
            const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
            if (AudioContextCtor) audioCtx = new AudioContextCtor();
        }
        if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => { });
        }
    } catch (_) {
        audioCtx = null;
    }
}

function playScreamingSFX() {
    const nowMs = performance.now();
    if (nowMs - lastScreamSoundTime < 900) return;
    lastScreamSoundTime = nowMs;

    initAudioContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const freqs = [880, 1240, 1690, 415];

    freqs.forEach((baseFreq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const filter = audioCtx.createBiquadFilter();

        osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(baseFreq, now);
        osc.frequency.linearRampToValueAtTime(baseFreq * 1.28, now + 0.18);
        osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 1.25);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1400 + idx * 450, now);
        filter.Q.value = 2.2;

        gain.gain.setValueAtTime(0.01, now);
        gain.gain.linearRampToValueAtTime(0.24, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);

        osc.start(now);
        osc.stop(now + 1.32);
    });
}

function playStandardHurtSFX() {
    initAudioContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = 'sawtooth';
    filter.type = 'bandpass';
    filter.Q.value = 3.0;
    osc.frequency.setValueAtTime(700, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.6);
    filter.frequency.setValueAtTime(350, now);
    filter.frequency.linearRampToValueAtTime(2000, now + 0.35);
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.65);
}

function playFakeExitSlamSFX() {
    initAudioContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.42);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.46);
}

function playVoiceVocal(type) {
    initAudioContext();
    if (!audioCtx) return;
    if (type === 'hurt') {
        playStandardHurtSFX();
        return;
    }

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    const now = audioCtx.currentTime;

    osc.type = 'sawtooth';
    filter.type = 'bandpass';
    filter.Q.value = 3.0;

    if (type === 'jump') {
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
        filter.frequency.setValueAtTime(1200, now);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.16);
    } else if (type === 'doublejump') {
        osc.frequency.setValueAtTime(450, now);
        osc.frequency.exponentialRampToValueAtTime(680, now + 0.14);
        filter.frequency.setValueAtTime(1500, now);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.18);
    } else if (type === 'slide') {
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.15);
        filter.frequency.setValueAtTime(900, now);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.18);
    }
}

function playJumpSFX() {
    initAudioContext();
    playVoiceVocal('jump');
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.15);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.15);
}

function playDoubleJumpSFX() {
    initAudioContext();
    playVoiceVocal('doublejump');
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(400, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.18);
}

function playLandSFX() {
    initAudioContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.12);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.12);
}

function playWhistleSound() {
    initAudioContext();
    if (audioCtx) {
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1400, now);
        osc.frequency.setValueAtTime(1800, now + 0.15);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now); osc.stop(now + 0.35);
    }

    nextbots.forEach(b => {
        b.state = 'CHASING';
        b.targetX = player.x;
        b.targetY = player.y;
        b.targetZ = player.z;
        b.lastSeenX = player.x;
        b.lastSeenY = player.y;
        b.lastSeenZ = player.z;
    });
}

function playTerrifyingChaseSound() {
    initAudioContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const osc2 = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc2.type = 'sawtooth';
    filter.type = 'lowpass';

    filter.frequency.setValueAtTime(120, now);
    filter.frequency.linearRampToValueAtTime(750, now + 0.4);
    filter.frequency.linearRampToValueAtTime(200, now + 1.1);

    osc.frequency.setValueAtTime(55, now);
    osc.frequency.linearRampToValueAtTime(95, now + 0.5);
    osc.frequency.linearRampToValueAtTime(45, now + 1.1);

    osc2.frequency.setValueAtTime(58, now);
    osc2.frequency.linearRampToValueAtTime(99, now + 0.5);
    osc2.frequency.linearRampToValueAtTime(48, now + 1.1);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now); osc2.start(now);
    osc.stop(now + 1.2); osc2.stop(now + 1.2);
}

function playEmoteSound() {
    initAudioContext();
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.setValueAtTime(440, now);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now + 0.2);
}

// ==========================================================================
// 4. THREE.JS SCENE, LIGHTING, RIG & PARTICLES
// ==========================================================================
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 320);
const renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'default'
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
scene.add(ambientLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(30, 50, 30);
dirLight.castShadow = true;
dirLight.shadow.mapSize.width = 1024;
dirLight.shadow.mapSize.height = 1024;
dirLight.shadow.camera.near = 0.5;
dirLight.shadow.camera.far = 260;
const dBox = 60;
dirLight.shadow.camera.left = -dBox;
dirLight.shadow.camera.right = dBox;
dirLight.shadow.camera.top = dBox;
dirLight.shadow.camera.bottom = -dBox;
scene.add(dirLight);

const playerFlashlight = new THREE.SpotLight(0xfffaed, 3.2, 45, Math.PI / 5, 0.35, 1.5);
playerFlashlight.castShadow = true;
playerFlashlight.shadow.mapSize.width = 512;
playerFlashlight.shadow.mapSize.height = 512;

const flashlightTarget = new THREE.Object3D();
scene.add(flashlightTarget);
playerFlashlight.target = flashlightTarget;

const skinMat = new THREE.MeshStandardMaterial({ color: 0xffcc00, roughness: 0.5 });
const shirtMat = new THREE.MeshStandardMaterial({ color: 0x0055ff, roughness: 0.5 });
const pantsMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });

const thirdPersonGroup = new THREE.Group();
const tpTorso = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, 0.5), shirtMat); tpTorso.position.y = 0.65;
const tpHead = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), skinMat); tpHead.position.y = 1.6;
const tpLArm = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, 0.35), skinMat); tpLArm.position.set(-0.7, 0.65, 0);
const tpRArm = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.1, 0.35), skinMat); tpRArm.position.set(0.7, 0.65, 0);
const tpLLeg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), pantsMat); tpLLeg.position.set(-0.25, -0.55, 0);
const tpRLeg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.1, 0.4), pantsMat); tpRLeg.position.set(0.25, -0.55, 0);

[tpTorso, tpHead, tpLArm, tpRArm, tpLLeg, tpRLeg].forEach(m => {
    m.castShadow = false;
    m.receiveShadow = true;
});
thirdPersonGroup.add(tpTorso, tpHead, tpLArm, tpRArm, tpLLeg, tpRLeg);
scene.add(thirdPersonGroup);

const firstPersonArms = new THREE.Group();
const fpLArm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.8, 0.25), skinMat); fpLArm.position.set(-0.5, -0.35, -0.6);
const fpRArm = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.8, 0.25), skinMat); fpRArm.position.set(0.5, -0.35, -0.6);
firstPersonArms.add(fpLArm, fpRArm);
camera.add(firstPersonArms);
scene.add(camera);

let lastAttachedThirdPerson = null;

function attachFlashlightToView(thirdPerson) {
    if (lastAttachedThirdPerson === thirdPerson) return;
    lastAttachedThirdPerson = thirdPerson;
    scene.add(flashlightTarget);

    if (thirdPerson) {
        thirdPersonGroup.add(playerFlashlight);
        playerFlashlight.position.set(0, 1.2, 0.2);
    } else {
        camera.add(playerFlashlight);
        playerFlashlight.position.set(0, 0, 0);
    }
}

function createRoundParticleTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.5, 'rgba(230, 230, 230, 0.85)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(32, 32, 32, 0, Math.PI * 2);
    ctx.fill();
    return new THREE.CanvasTexture(canvas);
}

const particleTexture = createRoundParticleTexture();
const maxParticles = 250;
const particleGeometry = new THREE.BufferGeometry();
const particlePositions = new Float32Array(maxParticles * 3);
const particleVelocities = [];

for (let i = 0; i < maxParticles; i++) {
    particlePositions[i * 3] = 0;
    particlePositions[i * 3 + 1] = -1000;
    particlePositions[i * 3 + 2] = 0;
    particleVelocities.push({ x: 0, y: 0, z: 0, life: 100, maxLife: 100 });
}

particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
const particleMaterial = new THREE.PointsMaterial({
    color: 0xdddddd,
    size: 0.55,
    map: particleTexture,
    transparent: true,
    opacity: 0.85,
    depthWrite: false
});
const dustParticles = new THREE.Points(particleGeometry, particleMaterial);
scene.add(dustParticles);

let particleIndex = 0;
let hasActiveParticles = false;

function spawnMinecraftDust(x, y, z, count = 10, upwardBoost = 0.05) {
    for (let i = 0; i < count; i++) {
        const pIdx = particleIndex;
        particlePositions[pIdx * 3] = x + (Math.random() - 0.5) * 0.5;
        particlePositions[pIdx * 3 + 1] = y;
        particlePositions[pIdx * 3 + 2] = z + (Math.random() - 0.5) * 0.5;

        const angle = Math.random() * Math.PI * 2;
        const speed = 0.015 + Math.random() * 0.035;
        particleVelocities[pIdx] = {
            x: Math.cos(angle) * speed,
            y: upwardBoost + Math.random() * 0.05,
            z: Math.sin(angle) * speed,
            life: 0,
            maxLife: 18 + Math.floor(Math.random() * 14)
        };
        particleIndex = (particleIndex + 1) % maxParticles;
    }
    hasActiveParticles = true;
    particleGeometry.attributes.position.needsUpdate = true;
}

// ==========================================================================
// 5. COLLISION, WAYPOINTS & MAP BUILDER
// ==========================================================================
const sharedGeoCache = new Map();
const sharedMatCache = new Map();

function getCachedBoxGeo(w, h, d) {
    const key = `${w}_${h}_${d}`;
    if (!sharedGeoCache.has(key)) {
        sharedGeoCache.set(key, new THREE.BoxGeometry(w, h, d));
    }
    return sharedGeoCache.get(key);
}

function getCachedStdMat(color) {
    if (!sharedMatCache.has(color)) {
        sharedMatCache.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
    }
    return sharedMatCache.get(color);
}

function checkCollisionBox(x, z, y, radius, height) {
    for (let i = 0; i < wallBoxes.length; i++) {
        const box = wallBoxes[i];
        if (x + radius > box.minX && x - radius < box.maxX &&
            z + radius > box.minZ && z - radius < box.maxZ) {
            if (y + height > box.minY && y < box.maxY) {
                return true;
            }
        }
    }
    return false;
}

function hasLineOfSight3D(x1, y1, z1, x2, y2, z2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / 0.35));

    const stepX = dx / steps;
    const stepY = dy / steps;
    const stepZ = dz / steps;

    for (let i = 1; i < steps; i++) {
        const cx = x1 + stepX * i;
        const cy = y1 + stepY * i;
        const cz = z1 + stepZ * i;
        for (let b = 0; b < wallBoxes.length; b++) {
            const box = wallBoxes[b];
            if (cx >= box.minX && cx <= box.maxX && cz >= box.minZ && cz <= box.maxZ) {
                if (cy + 1.0 > box.minY && cy < box.maxY) {
                    return false;
                }
            }
        }
    }
    return true;
}

function generateNavigationWaypoints() {
    navigationWaypoints = [];
    if (currentTheme === 'levelbang') {
        for (let z = 110; z >= -108; z -= 9) {
            for (let x = -7; x <= 7; x += 4.66) {
                if (!checkCollisionBox(x, z, 3.0, 1.0, 3.0)) {
                    navigationWaypoints.push({ x, z, y: 3.0 });
                }
            }
        }
        return;
    }

    for (let x = -32; x <= 32; x += 6) {
        for (let z = -32; z <= 32; z += 6) {
            if (!checkCollisionBox(x, z, 3.0, 1.0, 3.0)) {
                navigationWaypoints.push({ x, z, y: 3.0 });
            }
        }
    }
    platforms.forEach(plat => {
        const midX = (plat.minX + plat.maxX) / 2;
        const midZ = (plat.minZ + plat.maxZ) / 2;
        navigationWaypoints.push({ x: midX, z: midZ, y: plat.topY + 3.0 });
        navigationWaypoints.push({ x: plat.minX - 2.5, z: midZ, y: plat.topY + 3.0 });
        navigationWaypoints.push({ x: plat.maxX + 2.5, z: midZ, y: plat.topY + 3.0 });
    });
}

function getNextbotWaypointTarget(nextbotX, nextbotY, nextbotZ, goalX, goalY, goalZ) {
    if (hasLineOfSight3D(nextbotX, nextbotY, nextbotZ, goalX, goalY, goalZ)) {
        return { x: goalX, y: goalY, z: goalZ };
    }

    let bestWaypoint = null;
    let minScore = Infinity;

    for (let i = 0; i < navigationWaypoints.length; i++) {
        const wp = navigationWaypoints[i];
        if (hasLineOfSight3D(nextbotX, nextbotY, nextbotZ, wp.x, wp.y, wp.z)) {
            const distToWp = Math.hypot(wp.x - nextbotX, wp.z - nextbotZ);
            const distWpToGoal = Math.hypot(goalX - wp.x, goalZ - wp.z);
            const totalCost = distToWp + distWpToGoal;

            if (totalCost < minScore) {
                minScore = totalCost;
                bestWaypoint = wp;
            }
        }
    }

    return bestWaypoint
        ? { x: bestWaypoint.x, y: bestWaypoint.y, z: bestWaypoint.z }
        : { x: goalX, y: goalY, z: goalZ };
}

function addBox(x, y, z, w, h, d, color, isWall = true, isPlatform = false, topY = 0) {
    const geo = getCachedBoxGeo(w, h, d);
    const mat = getCachedStdMat(color);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    mapMeshes.push(mesh);

    if (isWall) {
        wallBoxes.push({
            minX: x - w / 2, maxX: x + w / 2,
            minZ: z - d / 2, maxZ: z + d / 2,
            minY: y - h / 2, maxY: y + h / 2
        });
    }
    if (isPlatform) {
        platforms.push({
            minX: x - w / 2, maxX: x + w / 2,
            minZ: z - d / 2, maxZ: z + d / 2,
            topY, bottomY: topY - h
        });
    }
    return mesh;
}

function createExitSignTexture(accentColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 112);

    ctx.fillStyle = accentColor;
    ctx.fillRect(46, 26, 164, 42);
    ctx.fillStyle = '#090d16';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT', 128, 48);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('EMERGENCY', 128, 92);
    const tex = new THREE.CanvasTexture(canvas);
    mapTextures.push(tex);
    return tex;
}

function addExitDoor(x, y, z, w, h, d, isReal, signOffset) {
    const signTex = createExitSignTexture(isReal ? '#22c55e' : '#ef4444');
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        emissive: isReal ? 0x064e3b : 0x450a0a,
        emissiveIntensity: 0.45,
        roughness: 0.35
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    mapMeshes.push(mesh);

    const signGeo = new THREE.PlaneGeometry(2.4, 1.2);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signPlane = new THREE.Mesh(signGeo, signMat);
    signPlane.position.set(x + signOffset.x, y + h / 2 + 0.9, z + signOffset.z);
    if (signOffset.rotY) signPlane.rotation.y = signOffset.rotY;
    scene.add(signPlane);
    mapMeshes.push(signPlane);

    exitDoors.push({
        x, z,
        radius: 2.6,
        isReal,
        triggered: false,
        mesh, geo, mat, signGeo, signMat
    });
}

function disposeMapResources() {
    exitDoors.forEach(d => {
        if (d.geo) d.geo.dispose();
        if (d.mat) d.mat.dispose();
        if (d.signGeo) d.signGeo.dispose();
        if (d.signMat) d.signMat.dispose();
    });
    redStrobeLights.forEach(item => {
        if (item && !item.isPointLight && item.material && typeof item.material.dispose === 'function') {
            item.material.dispose();
        }
    });
    mapTextures.forEach(tex => tex.dispose());
    mapTextures = [];
}

function buildMap(theme) {
    disposeMapResources();
    currentTheme = theme;
    mapMeshes.forEach(m => scene.remove(m));
    mapMeshes = [];
    wallBoxes = [];
    platforms = [];
    exitDoors = [];
    redStrobeLights.forEach(l => scene.remove(l));
    redStrobeLights = [];
    scene.fog = null;
    updateStandardHudVisibility();

    if (theme === 'levelbang') {
        const hallLen = 233;
        const hallWidth = 20;
        const wallH = 12;
        const centerZ = 1.5;

        scene.background = new THREE.Color(0x140202);
        scene.fog = new THREE.FogExp2(0x1a0303, 0.022);
        ambientLight.color.setHex(0xff3333);
        ambientLight.intensity = 0.25;
        dirLight.color.setHex(0xff1e1e);
        dirLight.intensity = 0.65;
        playerFlashlight.intensity = 2.8;

        addBox(0, -0.05, centerZ, hallWidth, 0.1, hallLen, 0xdbeafe, false);
        addBox(0, wallH, centerZ, hallWidth, 0.5, hallLen, 0x94a3b8, false);

        addBox(-hallWidth / 2, wallH / 2, centerZ, 1.5, wallH, hallLen, 0xe2e8f0, true);
        addBox(hallWidth / 2, wallH / 2, centerZ, 1.5, wallH, hallLen, 0xe2e8f0, true);
        addBox(0, wallH / 2, centerZ - hallLen / 2, hallWidth, wallH, 1.5, 0xcbd5e1, true);
        addBox(0, wallH / 2, centerZ + hallLen / 2, hallWidth, wallH, 1.5, 0xcbd5e1, true);

        for (let z = 106; z >= -102; z -= 24) {
            const beacon = addBox(0, wallH - 0.6, z, 2.2, 0.5, 0.8, 0xff0000, false);
            beacon.material = beacon.material.clone();
            beacon.material.emissive = new THREE.Color(0xff0000);
            beacon.material.emissiveIntensity = 1.5;
            redStrobeLights.push(beacon);

            const pLight = new THREE.PointLight(0xff0000, 4.5, 24, 1.5);
            pLight.position.set(0, wallH - 1.5, z);
            scene.add(pLight);
            mapMeshes.push(pLight);
            redStrobeLights.push(pLight);
        }

        const obstacleRows = [
            { z: 80, items: [{ x: 0, w: 3.4, h: 1.4, d: 4.5, c: 0xf8fafc, plat: true, top: 1.4 }, { x: -6.8, w: 2.2, h: 6.0, d: 2.2, c: 0x334155 }, { x: 6.8, w: 2.2, h: 6.0, d: 2.2, c: 0x334155 }] },
            { z: 66, items: [{ x: -4.6, w: 3.4, h: 1.5, d: 6.5, c: 0x38bdf8, plat: true, top: 1.5 }, { x: 4.6, w: 3.2, h: 5.8, d: 2.8, c: 0x64748b }] },
            { z: 54, items: [{ x: 0, w: 4.0, h: 2.2, d: 2.2, c: 0xfacc15 }] },
            { z: 42, items: [{ x: 4.2, w: 3.4, h: 1.5, d: 6.5, c: 0x38bdf8, plat: true, top: 1.5 }, { x: -5.4, w: 2.6, h: 6.2, d: 3.0, c: 0x475569 }] },
            { z: 30, items: [{ x: -4.5, w: 3.0, h: 6.0, d: 2.6, c: 0x64748b }, { x: 4.5, w: 3.0, h: 6.0, d: 2.6, c: 0x64748b }] },
            { z: 18, items: [{ x: -4.2, w: 3.4, h: 1.5, d: 6.5, c: 0x38bdf8, plat: true, top: 1.5 }, { x: 5.2, w: 2.8, h: 5.6, d: 2.8, c: 0x64748b }] },
            { z: 6, items: [{ x: 0, w: 4.6, h: 1.4, d: 5.2, c: 0xf8fafc, plat: true, top: 1.4 }, { x: -7.2, w: 2.5, h: 6.5, d: 2.5, c: 0x334155 }, { x: 7.2, w: 2.5, h: 6.5, d: 2.5, c: 0x334155 }] },
            { z: -6, items: [{ x: 0, w: 4.2, h: 2.2, d: 2.2, c: 0xfacc15 }] },
            { z: -18, items: [{ x: -4.5, w: 3.4, h: 1.5, d: 6.5, c: 0x38bdf8, plat: true, top: 1.5 }, { x: 4.5, w: 3.4, h: 1.5, d: 6.5, c: 0x38bdf8, plat: true, top: 1.5 }] },
            { z: -30, items: [{ x: 4.2, w: 3.0, h: 6.0, d: 3.0, c: 0x475569 }, { x: -4.5, w: 3.4, h: 1.5, d: 6.5, c: 0x38bdf8, plat: true, top: 1.5 }] },
            { z: -44, items: [{ x: -4.5, w: 3.0, h: 6.2, d: 2.8, c: 0x64748b }, { x: 4.5, w: 3.0, h: 6.2, d: 2.8, c: 0x64748b }] },
            { z: -58, items: [{ x: 0, w: 4.0, h: 2.2, d: 2.2, c: 0xfacc15 }] },
            { z: -72, items: [{ x: -4.2, w: 3.0, h: 6.0, d: 3.0, c: 0x64748b }, { x: 4.2, w: 3.0, h: 6.0, d: 3.0, c: 0x64748b }] },
            { z: -86, items: [{ x: 0, w: 3.8, h: 1.5, d: 6.5, c: 0x38bdf8, plat: true, top: 1.5 }, { x: 6.8, w: 2.4, h: 5.5, d: 2.4, c: 0x334155 }, { x: -6.8, w: 2.4, h: 5.5, d: 2.4, c: 0x334155 }] },
            { z: -100, items: [{ x: -4.5, w: 2.8, h: 6.0, d: 2.6, c: 0x475569 }, { x: 4.5, w: 2.8, h: 6.0, d: 2.6, c: 0x475569 }] }
        ];

        obstacleRows.forEach(row => {
            row.items.forEach(it => {
                addBox(it.x, it.h / 2, row.z, it.w, it.h, it.d, it.c, true, !!it.plat, it.top || 0);
            });
        });

        addExitDoor(-8.8, 2.2, 48, 1.2, 4.4, 3.2, false, { x: 0.8, z: 0, rotY: Math.PI / 2 });
        addExitDoor(8.8, 2.2, 24, 1.2, 4.4, 3.2, false, { x: -0.8, z: 0, rotY: -Math.PI / 2 });
        addExitDoor(-8.8, 2.2, -12, 1.2, 4.4, 3.2, false, { x: 0.8, z: 0, rotY: Math.PI / 2 });
        addExitDoor(8.8, 2.2, -50, 1.2, 4.4, 3.2, false, { x: -0.8, z: 0, rotY: -Math.PI / 2 });
        addExitDoor(-8.8, 2.2, -92, 1.2, 4.4, 3.2, false, { x: 0.8, z: 0, rotY: Math.PI / 2 });
        addExitDoor(0, 2.2, -114.0, 4.2, 4.4, 1.4, true, { x: 0, z: 0.85, rotY: 0 });

        generateNavigationWaypoints();
        return;
    }

    ambientLight.color.setHex(0xffffff);
    dirLight.color.setHex(0xffffff);

    const mapSize = 74;
    const wallH = 14;

    addBox(0, -0.05, 0, mapSize, 0.1, mapSize, theme === 'backrooms' ? 0xb58450 : 0x334155, false);

    if (theme === 'construct') {
        scene.background = new THREE.Color(0x38bdf8);
        ambientLight.intensity = 0.9;
        dirLight.intensity = 1.3;
        playerFlashlight.intensity = 0;

        addBox(0, wallH / 2, -mapSize / 2, mapSize, wallH, 2.0, 0xf59e0b, true);
        addBox(0, wallH / 2, mapSize / 2, mapSize, wallH, 2.0, 0xf59e0b, true);
        addBox(-mapSize / 2, wallH / 2, 0, 2.0, wallH, mapSize, 0xf59e0b, true);
        addBox(mapSize / 2, wallH / 2, 0, 2.0, wallH, mapSize, 0xf59e0b, true);

        addBox(-15, 2.5, -15, 12, 5, 12, 0xd97706, true, true, 5.0);
        addBox(15, 4.5, 15, 14, 9, 14, 0xd97706, true, true, 9.0);
        addBox(0, 2.0, -22, 16, 4, 10, 0xb45309, true, true, 4.0);

        addBox(-25, wallH / 2, -25, 3.0, wallH, 3.0, 0x78350f, true);
        addBox(25, wallH / 2, 25, 3.0, wallH, 3.0, 0x78350f, true);
        addBox(-25, wallH / 2, 25, 3.0, wallH, 3.0, 0x78350f, true);
        addBox(25, wallH / 2, -25, 3.0, wallH, 3.0, 0x78350f, true);
    } else if (theme === 'office') {
        scene.background = new THREE.Color(0x0ea5e9);
        ambientLight.intensity = 0.8;
        dirLight.intensity = 1.1;
        playerFlashlight.intensity = 0;

        addBox(0, wallH / 2, -mapSize / 2, mapSize, wallH, 2.0, 0x1e293b, true);
        addBox(0, wallH / 2, mapSize / 2, mapSize, wallH, 2.0, 0x1e293b, true);
        addBox(-mapSize / 2, wallH / 2, 0, 2.0, wallH, mapSize, 0x1e293b, true);
        addBox(mapSize / 2, wallH / 2, 0, 2.0, wallH, mapSize, 0x1e293b, true);

        addBox(-16, wallH / 2, -10, 1.8, wallH, 14, 0x64748b, true);
        addBox(16, wallH / 2, -10, 1.8, wallH, 14, 0x64748b, true);
        addBox(-16, wallH / 2, 10, 1.8, wallH, 14, 0x64748b, true);
        addBox(16, wallH / 2, 10, 1.8, wallH, 14, 0x64748b, true);

        addBox(0, wallH / 2, -18, 18, wallH, 1.8, 0x64748b, true);
        addBox(0, wallH / 2, 18, 18, wallH, 1.8, 0x64748b, true);

        addBox(-8, 0.9, -8, 5, 1.8, 2.5, 0x451a03, true, true, 1.8);
        addBox(8, 0.9, -8, 5, 1.8, 2.5, 0x451a03, true, true, 1.8);
        addBox(-8, 0.9, 8, 5, 1.8, 2.5, 0x451a03, true, true, 1.8);
        addBox(8, 0.9, 8, 5, 1.8, 2.5, 0x451a03, true, true, 1.8);
    } else if (theme === 'hotel') {
        scene.background = new THREE.Color(0x0284c7);
        ambientLight.intensity = 0.85;
        dirLight.intensity = 1.2;
        playerFlashlight.intensity = 0;

        addBox(0, wallH / 2, -mapSize / 2, mapSize, wallH, 2.0, 0x27272a, true);
        addBox(0, wallH / 2, mapSize / 2, mapSize, wallH, 2.0, 0x27272a, true);
        addBox(-mapSize / 2, wallH / 2, 0, 2.0, wallH, mapSize, 0x27272a, true);
        addBox(mapSize / 2, wallH / 2, 0, 2.0, wallH, mapSize, 0x27272a, true);

        addBox(-16, wallH / 2, -16, 5, wallH, 5, 0xf43f5e, true);
        addBox(16, wallH / 2, -16, 5, wallH, 5, 0xf43f5e, true);
        addBox(-16, wallH / 2, 16, 5, wallH, 5, 0xf43f5e, true);
        addBox(16, wallH / 2, 16, 5, wallH, 5, 0xf43f5e, true);

        addBox(0, 2.3, -18, 14, 1.0, 6, 0x52525b, true, true, 2.8);
        addBox(0, 2.3, 18, 14, 1.0, 6, 0x52525b, true, true, 2.8);
    } else if (theme === 'backrooms') {
        scene.background = new THREE.Color(0x010102);
        scene.fog = new THREE.FogExp2(0x030304, 0.07);
        ambientLight.intensity = 0.04;
        dirLight.intensity = 0.0;
        playerFlashlight.intensity = 3.2;

        addBox(0, wallH / 2, -mapSize / 2, mapSize, wallH, 2.0, 0xd4a373, true);
        addBox(0, wallH / 2, mapSize / 2, mapSize, wallH, 2.0, 0xd4a373, true);
        addBox(-mapSize / 2, wallH / 2, 0, 2.0, wallH, mapSize, 0xd4a373, true);
        addBox(mapSize / 2, wallH / 2, 0, 2.0, wallH, mapSize, 0xd4a373, true);

        const mazePartitions = [
            { x: -18, z: -18, w: 4, d: 24 },
            { x: 18, z: -18, w: 24, d: 4 },
            { x: -12, z: 16, w: 22, d: 4 },
            { x: 16, z: 14, w: 4, d: 22 },
            { x: 0, z: -4, w: 6, d: 16 },
            { x: -26, z: 8, w: 4, d: 18 },
            { x: 26, z: -8, w: 4, d: 18 }
        ];

        mazePartitions.forEach(p => {
            addBox(p.x, wallH / 2, p.z, p.w, wallH, p.d, 0xfaedcd, true);
        });
    }

    generateNavigationWaypoints();
}

// ==========================================================================
// 6. NEXTBOTS, PLAYER ACTIONS & ROUND LIFECYCLE
// ==========================================================================
function createMemePortraitCanvas(type, isBackrooms = false) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    if (isBackrooms) {
        ctx.fillStyle = '#020202';
        ctx.fillRect(0, 0, 128, 128);

        ctx.fillStyle = '#ff0000';
        ctx.fillRect(38, 44, 16, 10);
        ctx.fillRect(74, 44, 16, 10);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(44, 47, 5, 4);
        ctx.fillRect(80, 47, 5, 4);

        ctx.fillStyle = '#200000';
        ctx.beginPath();
        ctx.moveTo(35, 82);
        ctx.lineTo(64, 96);
        ctx.lineTo(93, 82);
        ctx.lineTo(64, 88);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#cc0000';
        ctx.beginPath();
        ctx.moveTo(42, 54); ctx.lineTo(46, 82); ctx.lineTo(39, 82); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(82, 54); ctx.lineTo(87, 88); ctx.lineTo(79, 88); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(62, 92); ctx.lineTo(65, 122); ctx.lineTo(59, 122); ctx.closePath(); ctx.fill();
    } else if (type === 'obunga') {
        ctx.fillStyle = '#65350f';
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#ffcc99';
        ctx.beginPath(); ctx.arc(64, 64, 48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#000';
        ctx.fillRect(42, 48, 14, 20); ctx.fillRect(72, 48, 14, 20);
        ctx.fillRect(44, 82, 40, 16);
    } else if (type === 'troll') {
        ctx.fillStyle = '#ededed';
        ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = '#000'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(64, 64, 52, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#000';
        ctx.beginPath(); ctx.ellipse(45, 50, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(83, 50, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(64, 75, 25, 0, Math.PI); ctx.stroke();
    } else if (type === 'gigachad') {
        ctx.fillStyle = '#b8860b';
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#2b1700';
        ctx.beginPath(); ctx.moveTo(25, 15); ctx.lineTo(103, 15); ctx.lineTo(88, 115); ctx.lineTo(40, 115); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffdbac'; ctx.fillRect(46, 42, 36, 45);
    } else if (type === 'doge') {
        ctx.fillStyle = '#e65100';
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#ffcc80';
        ctx.beginPath(); ctx.ellipse(64, 64, 45, 52, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3e2723';
        ctx.beginPath(); ctx.arc(45, 50, 8, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(83, 50, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(56, 70, 16, 12);
    } else if (type === 'shrek') {
        ctx.fillStyle = '#33691e';
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#7cb342';
        ctx.beginPath(); ctx.arc(64, 64, 48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1b5e20';
        ctx.fillRect(45, 52, 10, 14); ctx.fillRect(73, 52, 10, 14);
        ctx.fillRect(50, 85, 28, 10);
    } else {
        ctx.fillStyle = '#b71c1c';
        ctx.fillRect(0, 0, 128, 128);
        ctx.fillStyle = '#ff8a80';
        ctx.beginPath(); ctx.arc(64, 64, 48, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#000';
        ctx.fillRect(42, 50, 12, 16); ctx.fillRect(74, 50, 12, 16);
        ctx.fillRect(48, 80, 32, 14);
    }

    const tex = new THREE.CanvasTexture(canvas);
    botTextures.push(tex);
    return tex;
}

function getSafeSpawnCoords(index = 0) {
    if (currentTheme === 'levelbang') {
        for (let attempts = 0; attempts < 150; attempts++) {
            const x = (Math.random() - 0.5) * 13.6;
            const z = -104.0 + Math.random() * 212.0;
            const distToPlayer = Math.hypot(x - player.x, z - player.z);
            if (distToPlayer >= 16.0 && !checkCollisionBox(x, z, 3.0, 1.2, 4.2)) {
                return { x, z };
            }
        }
        const fallbacks = [
            { x: -4.5, z: 48 }, { x: 4.5, z: 24 }, { x: -4.5, z: -12 },
            { x: 4.5, z: -50 }, { x: -4.5, z: -88 }, { x: 4.5, z: -102 }
        ];
        return fallbacks[index % fallbacks.length];
    }

    for (let attempts = 0; attempts < 120; attempts++) {
        const candidateX = (Math.random() - 0.5) * 46;
        const candidateZ = (Math.random() - 0.5) * 46;
        if (Math.hypot(candidateX - player.x, candidateZ - player.z) >= 10 &&
            !checkCollisionBox(candidateX, candidateZ, 3.0, 1.2, 3.5)) {
            return { x: candidateX, z: candidateZ };
        }
    }
    const fallbacks = [
        { x: -20, z: -20 }, { x: 20, z: -20 }, { x: -20, z: 20 }, { x: 20, z: 20 }
    ];
    return fallbacks[index % fallbacks.length];
}

function getActiveAnalogMove() {
    if (Math.hypot(touchMoveVec.x, touchMoveVec.y) > 0.12) return touchMoveVec;
    if (Math.hypot(gpMoveVec.x, gpMoveVec.y) > 0.12) return gpMoveVec;
    return { x: 0, y: 0 };
}

function isMovingForwardInput() {
    const forwardKey = keys['KeyW'] || keys['w'] || keys['ArrowUp'];
    const analogVec = getActiveAnalogMove();
    const analogForward = Math.hypot(analogVec.x, analogVec.y) > 0.12 && analogVec.y < -0.35;
    return Boolean(forwardKey || analogForward);
}

function getPitchLimit() {
    return isThirdPerson ? 0.65 : 1.4;
}

function clampPlayerPitch() {
    const limit = getPitchLimit();
    player.pitch = Math.max(-limit, Math.min(limit, player.pitch));
}

function toggleCameraView() {
    isThirdPerson = !isThirdPerson;
    firstPersonArms.visible = !isThirdPerson;
    clampPlayerPitch();
    attachFlashlightToView(isThirdPerson);
}

function triggerQuickTurn() {
    player.yaw += Math.PI;
    spawnMinecraftDust(player.x, player.y - 1.0, player.z, 6, 0.03);
}

function triggerPlayerSlide() {
    if (!player.isGrounded || player.isSliding) return;
    let dirX = -Math.sin(player.yaw);
    let dirZ = -Math.cos(player.yaw);
    const analogVec = getActiveAnalogMove();
    if (analogVec.x !== 0 || analogVec.y !== 0) {
        const forwardX = -Math.sin(player.yaw);
        const forwardZ = -Math.cos(player.yaw);
        const rightX = Math.cos(player.yaw);
        const rightZ = -Math.sin(player.yaw);
        const sx = forwardX * (-analogVec.y) + rightX * analogVec.x;
        const sz = forwardZ * (-analogVec.y) + rightZ * analogVec.x;
        const mag = Math.hypot(sx, sz);
        if (mag > 0.1) {
            dirX = sx / mag;
            dirZ = sz / mag;
        }
    }
    player.isSliding = true;
    player.slideTimer = 55;
    player.slideDirX = dirX;
    player.slideDirZ = dirZ;
    playVoiceVocal('slide');
    spawnMinecraftDust(player.x, player.y - 1.2, player.z, 12, 0.04);
}

function triggerPlayerJump() {
    if (player.isSliding) {
        player.isSliding = false;
        player.slideTimer = 0;
        if (!checkCollisionBox(player.x, player.z, player.y, player.radius, 3.0)) {
            player.height = 3.0;
        }
        player.slideJumpBoostTimer = 26;
        player.velocityY = 0.235;
        player.isGrounded = false;
        player.hasDoubleJumped = false;
        playJumpSFX();
        spawnMinecraftDust(player.x, player.y - 1.0, player.z, 16, 0.07);
        return;
    }
    if (player.isGrounded) {
        player.velocityY = 0.22;
        player.isGrounded = false;
        player.hasDoubleJumped = false;
        playJumpSFX();
        spawnMinecraftDust(player.x, player.y - 1.2, player.z, 14, 0.06);
    } else if (player.canDoubleJump && !player.hasDoubleJumped) {
        player.velocityY = 0.20;
        player.hasDoubleJumped = true;
        playDoubleJumpSFX();
        spawnMinecraftDust(player.x, player.y - 0.5, player.z, 18, 0.08);
    }
}

function triggerPlayerEmote() {
    playEmoteSound();
    if (emoteTimeoutId) clearTimeout(emoteTimeoutId);
    stateDisplayEl.innerText = 'STANCE: EMOTING (DANCING)';
    emoteTimeoutId = setTimeout(() => {
        emoteTimeoutId = null;
        if (!isPaused) {
            stateDisplayEl.innerText = `STANCE: STANDING | VIEW: ${isThirdPerson ? 'THIRD PERSON' : 'FIRST PERSON'} | SLIDE: READY`;
        }
    }, 2200);
}

function pauseGame() {
    if (!gameStarted || roundEnded) return;
    isPaused = true;
    player.holdCrouchActive = false;
    touchCrouchHeld = false;
    gpCrouchHeld = false;
    const touchSlideBtn = document.getElementById('btn-touch-slide');
    if (touchSlideBtn) touchSlideBtn.classList.remove('is-held');
    pauseGuardFrames = 10;
    updateTouchHudVisibility();
    if (document.pointerLockElement && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch (_) { }
    }
    if (pauseMapWarningEl) {
        pauseMapWarningEl.style.display = 'block';
    }
    menuOverlay.style.display = 'flex';
    menuFocusIndex = 0;
    updateMenuFocusVisual(getVisibleMenuItems());
    if (!endStatusKind) {
        deathStats.innerText = 'GAME PAUSED';
    }
}

function disposeBots() {
    nextbots.forEach(b => {
        scene.remove(b.mesh);
        if (b.mesh && b.mesh.material) {
            b.mesh.material.map = null;
            b.mesh.material.dispose();
        }
    });
    nextbots = [];
    botTextures.forEach(tex => tex.dispose());
    botTextures = [];
}

function startGame(theme) {
    if (jumpscareTimeoutId) {
        clearTimeout(jumpscareTimeoutId);
        jumpscareTimeoutId = null;
    }
    if (emoteTimeoutId) {
        clearTimeout(emoteTimeoutId);
        emoteTimeoutId = null;
    }
    initAudioContext();
    if (theme === 'levelbang') {
        exitTimeLeft = LEVEL_BANG_EXIT_DURATION;
    }
    buildMap(theme);
    disposeBots();

    const isLevelBang = (theme === 'levelbang');
    const levelBangTierSpeeds = [
        0.095, 0.095, 0.095,
        player.baseSpeed, player.baseSpeed, player.baseSpeed,
        0.16, 0.16, 0.16,
        0.21, 0.21, 0.21
    ];
    const botCount = isLevelBang ? levelBangTierSpeeds.length : (isInsane ? 3 : 1);
    const shuffledMemes = [...memeTypes].sort(() => Math.random() - 0.5);

    if (isLevelBang) {
        player.x = 0; player.y = 3.0; player.z = 92; player.yaw = 0; player.pitch = 0; player.velocityY = 0;
    } else {
        player.x = 0; player.y = 3.0; player.z = 25; player.yaw = 0; player.pitch = 0; player.velocityY = 0;
    }

    player.canDoubleJump = true; player.hasDoubleJumped = false;
    player.isSliding = false; player.slideTimer = 0; player.slideJumpBoostTimer = 0;
    player.holdCrouchActive = false; player.toggleCrouchActive = false;
    player.height = 3.0;
    capsLockSlideConsumed = false;
    touchCrouchHeld = false;
    gpCrouchHeld = false;
    isJumpscaring = false;
    roundEnded = false;
    endStatusKind = null;
    cameraShakeTimer = 0;
    chaseMusicTimer = 0;
    pauseGuardFrames = 12;
    jumpscareOverlay.classList.remove('active');

    for (let i = 0; i < botCount; i++) {
        const safeSpawn = getSafeSpawnCoords(i);
        const isBackroomsEntity = (theme === 'backrooms' || isLevelBang);
        const memeType = shuffledMemes[i % shuffledMemes.length];
        const randomTex = createMemePortraitCanvas(memeType, isBackroomsEntity);

        const mat = new THREE.SpriteMaterial({ map: randomTex });
        const mesh = new THREE.Sprite(mat);
        mesh.castShadow = true;

        if (isBackroomsEntity) {
            mesh.scale.set(4.2, 4.6, 1);
        } else {
            mesh.scale.set(3.2, 3.5, 1);
        }
        scene.add(mesh);

        const entitySpeed = isLevelBang
            ? levelBangTierSpeeds[i]
            : (theme !== 'backrooms' && gameMode === 'survival' ? 0.095 : 0.088);

        nextbots.push({
            x: safeSpawn.x, y: 3.0, z: safeSpawn.z,
            radius: isBackroomsEntity ? 1.0 : 0.8,
            height: isBackroomsEntity ? 4.2 : 3.5,
            velocityY: 0, isGrounded: true,
            baseSpeed: entitySpeed, speed: entitySpeed,
            vx: 0, vz: isLevelBang ? -entitySpeed * 0.75 : 0,
            state: isLevelBang ? 'CHASING' : 'ROAMING',
            targetX: player.x, targetY: player.y, targetZ: player.z,
            roamTimer: 0,
            stuckTimer: 0,
            lastSeenX: player.x, lastSeenY: player.y, lastSeenZ: player.z,
            mesh
        });
    }

    startTime = performance.now();
    survivalTime = 0;
    timerEl.innerText = '0.00';
    isPaused = false;
    gameStarted = true;
    lastAttachedThirdPerson = null;
    attachFlashlightToView(isThirdPerson);
    menuOverlay.classList.remove('blood-screen');
    menuOverlay.style.display = 'none';
    if (pauseMapWarningEl) {
        pauseMapWarningEl.style.display = 'none';
    }
    document.querySelectorAll('.gp-menu-focus').forEach(el => el.classList.remove('gp-menu-focus'));
    deathStats.innerText = '';
    btnResume.style.display = 'inline-block';
    updateTouchHudVisibility();

    modeSelect.disabled = true;
    insaneToggle.disabled = true;

    if (!isTouchDevice && document.body.requestPointerLock) {
        try { document.body.requestPointerLock(); } catch (_) { }
    }
}

function tryStartGame(theme) {
    if (theme === 'backrooms' && !isInsane) {
        isInsane = true;
        syncInsaneUI();
        insaneToggle.dispatchEvent(new Event('change'));
        showExitToast('Backrooms requires Insane Mode — enabled automatically.');
        return;
    }
    startGame(theme);
}

function resumeGame() {
    if (!gameStarted || isJumpscaring || roundEnded) return;
    initAudioContext();
    isPaused = false;
    pauseGuardFrames = 10;
    menuOverlay.classList.remove('blood-screen');
    menuOverlay.style.display = 'none';
    if (pauseMapWarningEl) {
        pauseMapWarningEl.style.display = 'none';
    }
    document.querySelectorAll('.gp-menu-focus').forEach(el => el.classList.remove('gp-menu-focus'));
    updateTouchHudVisibility();
    if (!isTouchDevice && document.body.requestPointerLock) {
        try { document.body.requestPointerLock(); } catch (_) { }
    }
}

function handleGameOver(isVictory = false) {
    isPaused = true;
    gameStarted = false;
    roundEnded = true;
    endStatusKind = isVictory ? 'victory' : 'death';
    levelBangHud.style.display = 'none';
    btnResume.style.display = 'none';
    if (pauseMapWarningEl) {
        pauseMapWarningEl.style.display = 'none';
    }
    updateTouchHudVisibility();

    modeSelect.disabled = false;
    insaneToggle.disabled = false;

    if (document.pointerLockElement && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch (_) { }
    }
    menuOverlay.classList.toggle('blood-screen', !isVictory);
    menuOverlay.style.display = 'flex';
    menuFocusIndex = 0;
    updateMenuFocusVisual(getVisibleMenuItems());
}

function triggerControllerVibration(durationMs = 1000) {
    if (impactShakeTimeoutId) {
        clearTimeout(impactShakeTimeoutId);
    }
    cameraShakeTimer = Math.max(cameraShakeTimer, (durationMs / 1000) * 60);
    document.body.classList.add('impact-shake');
    impactShakeTimeoutId = setTimeout(() => {
        impactShakeTimeoutId = null;
        document.body.classList.remove('impact-shake');
    }, durationMs);

    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad || !pad.connected) continue;
        if (pad.vibrationActuator && typeof pad.vibrationActuator.playEffect === 'function') {
            pad.vibrationActuator.playEffect('dual-rumble', {
                startDelay: 0,
                duration: durationMs,
                weakMagnitude: 0.9,
                strongMagnitude: 1.0
            }).catch(() => { });
        }
        if (pad.hapticActuators && pad.hapticActuators.length > 0) {
            for (let h = 0; h < pad.hapticActuators.length; h++) {
                const actuator = pad.hapticActuators[h];
                if (actuator && typeof actuator.pulse === 'function') {
                    actuator.pulse(1.0, durationMs).catch(() => { });
                }
            }
        }
    }
}

function handlePlayerDeath(reasonTitle, detailLine) {
    if (roundEnded || isJumpscaring) return;
    roundEnded = true;

    if (currentTheme !== 'levelbang' && survivalTime > highScore) {
        highScore = survivalTime;
        localStorage.setItem('evade3d_highscore', highScore.toFixed(2));
        document.getElementById('highscore').innerText = highScore.toFixed(2);
    }

    const isBackroomsDeath = (currentTheme === 'backrooms' || currentTheme === 'levelbang');
    const statsMarkup = `<span style="color:#ff3366; font-size:18px;">${reasonTitle}</span><br>${detailLine}<br><span style="color:#00ffcc;">High Score: ${parseFloat(highScore).toFixed(2)}s</span>`;

    if (!isBackroomsDeath) {
        playStandardHurtSFX();
        deathStats.innerHTML = statsMarkup;
        handleGameOver(false);
        return;
    }

    isJumpscaring = true;
    triggerControllerVibration(1000);
    isPaused = true;
    gameStarted = false;
    levelBangHud.style.display = 'none';
    btnResume.style.display = 'none';
    if (pauseMapWarningEl) {
        pauseMapWarningEl.style.display = 'none';
    }
    updateTouchHudVisibility();
    modeSelect.disabled = false;
    insaneToggle.disabled = false;

    if (document.pointerLockElement && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch (_) { }
    }
    renderBloodyFace();
    jumpscareOverlay.classList.add('active');
    playScreamingSFX();

    jumpscareTimeoutId = setTimeout(() => {
        jumpscareTimeoutId = null;
        jumpscareOverlay.classList.remove('active');
        isJumpscaring = false;
        deathStats.innerHTML = statsMarkup;
        handleGameOver(false);
    }, 1350);
}

// ==========================================================================
// 7. GAMEPAD, TOUCH, KEYBOARD & MOUSE INPUTS
// ==========================================================================
function selectBestGamepad(pads) {
    let fallback = null;
    for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (!p || !p.connected) continue;
        if (!fallback) fallback = p;
        const hasBtn = p.buttons && p.buttons.some(b => b && (b.pressed || b.value > 0.25));
        const hasAxis = p.axes && p.axes.some(a => Math.abs(a || 0) > 0.25);
        if (hasBtn || hasAxis) return p;
    }
    return fallback;
}

function readHatDpad(pad) {
    let dx = 0, dy = 0;
    if (pad.axes && pad.axes.length > 7) {
        if (Math.abs(pad.axes[6] || 0) > 0.4) dx = Math.sign(pad.axes[6]);
        if (Math.abs(pad.axes[7] || 0) > 0.4) dy = Math.sign(pad.axes[7]);
    }
    if (pad.axes && pad.axes.length > 9) {
        const hat = pad.axes[9];
        if (typeof hat === 'number' && hat >= -1 && hat <= 1.05 && Math.abs(hat) > 0.05) {
            if (hat < -0.75) { dy = -1; }
            else if (hat < -0.2) { dx = 1; dy = -0.5; }
            else if (hat < 0.35) { dy = 1; }
            else if (hat < 0.9) { dx = -1; }
        }
    }
    return { dx, dy };
}

window.addEventListener('gamepadconnected', (e) => {
    gamepadBadgeEl.innerText = `🎮 ${e.gamepad.id.slice(0, 26).toUpperCase()} CONNECTED`;
    gamepadBadgeEl.style.display = 'block';
    const gpTabBtn = document.querySelector('.tab-btn[data-tab="panel-controller"]');
    if (gpTabBtn && !isTouchDevice) gpTabBtn.click();
    if (isPaused) {
        updateMenuFocusVisual(getVisibleMenuItems());
    }
});

window.addEventListener('gamepaddisconnected', () => {
    gamepadBadgeEl.style.display = 'none';
    gpMoveVec = { x: 0, y: 0 };
    gpCrouchHeld = false;
    prevGpButtons = {};
    document.querySelectorAll('.gp-menu-focus').forEach(el => el.classList.remove('gp-menu-focus'));
});

function pollGamepads() {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    const activePad = selectBestGamepad(pads);
    if (!activePad) {
        gpMoveVec = { x: 0, y: 0 };
        gpCrouchHeld = false;
        prevGpButtons = {};
        return;
    }

    if (gamepadBadgeEl.style.display === 'none') {
        gamepadBadgeEl.innerText = `🎮 ${activePad.id.slice(0, 26).toUpperCase()} CONNECTED`;
        gamepadBadgeEl.style.display = 'block';
    }

    const buttons = activePad.buttons || [];
    const btnPressed = (idx) => {
        const b = buttons[idx];
        return !!(b && (b.pressed || (typeof b.value === 'number' && b.value > 0.35)));
    };
    const justPressed = (idx) => btnPressed(idx) && !prevGpButtons[idx];

    if (menuNavCooldown > 0) menuNavCooldown--;

    // Switch Pro Controller Picture button (button 17) toggles fullscreen
    if (justPressed(17)) {
        toggleFullscreenMode();
    }

    const hat = readHatDpad(activePad);
    const dpadLeft = btnPressed(14) || hat.dx < 0;
    const dpadRight = btnPressed(15) || hat.dx > 0;
    const dpadUp = btnPressed(12) || hat.dy < 0;
    const dpadDown = btnPressed(13) || hat.dy > 0;

    if (isPaused) {
        if (menuNavCooldown === 0) {
            if (dpadDown || dpadRight) {
                moveMenuFocus(1);
                menuNavCooldown = 10;
            } else if (dpadUp || dpadLeft) {
                moveMenuFocus(-1);
                menuNavCooldown = 10;
            } else if (activePad.axes && Math.abs(activePad.axes[1] || 0) > 0.55) {
                moveMenuFocus(activePad.axes[1] > 0 ? 1 : -1);
                menuNavCooldown = 12;
            }
        }
        if (pauseGuardFrames === 0 && (justPressed(0) || justPressed(1))) {
            activateFocusedMenuItem();
            menuNavCooldown = 12;
        }
        if (pauseGuardFrames === 0 && (justPressed(9) || justPressed(16)) && gameStarted && !roundEnded && !isJumpscaring) {
            resumeGame();
        }
    } else {
        if (pauseGuardFrames === 0 && (justPressed(9) || justPressed(16)) && gameStarted && !roundEnded && !isJumpscaring) {
            pauseGame();
        }

        let lx = activePad.axes ? (activePad.axes[0] || 0) : 0;
        let ly = activePad.axes ? (activePad.axes[1] || 0) : 0;
        if (Math.abs(lx) < 0.16) lx = 0;
        if (Math.abs(ly) < 0.16) ly = 0;
        if (dpadLeft) lx = -1;
        if (dpadRight) lx = 1;
        if (dpadUp) ly = -1;
        if (dpadDown) ly = 1;
        gpMoveVec = { x: lx, y: ly };

        let rx = activePad.axes ? (activePad.axes[2] || 0) : 0;
        let ry = activePad.axes ? (activePad.axes[3] || 0) : 0;
        if (Math.abs(rx) < 0.16) rx = 0;
        if (Math.abs(ry) < 0.16) ry = 0;
        if (rx !== 0 || ry !== 0) {
            player.yaw -= rx * 0.045;
            player.pitch -= ry * 0.04;
            clampPlayerPitch();
        }

        const ltHeld = btnPressed(6);
        const rtHeld = btnPressed(7);
        gpCrouchHeld = ltHeld || rtHeld;

        if (player.isGrounded && !player.isSliding && isMovingForwardInput() && (justPressed(6) || justPressed(7))) {
            triggerPlayerSlide();
        }
        if (justPressed(0) || justPressed(1)) {
            triggerPlayerJump();
        }
        if (justPressed(4) || justPressed(5)) {
            triggerQuickTurn();
        }
        if (justPressed(8) || justPressed(10) || justPressed(11)) {
            toggleCameraView();
        }
        if (justPressed(2)) {
            playWhistleSound();
            stateDisplayEl.innerText = 'STANCE: WHISTLING (NEXTBOTS ALERTED!)';
        }
        if (justPressed(3)) {
            triggerPlayerEmote();
        }
    }

    const nextPrev = {};
    for (let i = 0; i < buttons.length; i++) {
        nextPrev[i] = btnPressed(i);
    }
    prevGpButtons = nextPrev;
}

function updateJoystick(clientX, clientY) {
    if (!joystickZone || !joystickKnob) return;
    const rect = joystickZone.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const maxRadius = Math.max(24, rect.width * 0.34);

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);

    if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
    }

    joystickKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    touchMoveVec.x = dx / maxRadius;
    touchMoveVec.y = dy / maxRadius;
}

function resetJoystick() {
    joystickTouchId = null;
    if (joystickKnob) {
        joystickKnob.style.transform = 'translate(0px, 0px)';
    }
    touchMoveVec.x = 0;
    touchMoveVec.y = 0;
}

if (btnTouchFullscreen) {
    btnTouchFullscreen.addEventListener('touchstart', (e) => {
        e.preventDefault();
        toggleFullscreenMode();
    }, { passive: false });
    btnTouchFullscreen.addEventListener('click', () => {
        if (!isTouchDevice) toggleFullscreenMode();
    });
}

if (isTouchDevice) {
    document.getElementById('btn-touch-pause').addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (!isPaused && gameStarted && !isJumpscaring && !roundEnded) {
            pauseGame();
        }
    }, { passive: false });

    if (joystickZone) {
        joystickZone.addEventListener('touchstart', (e) => {
            e.preventDefault();
            if (isPaused || isJumpscaring) return;
            const t = e.changedTouches[0];
            joystickTouchId = t.identifier;
            updateJoystick(t.clientX, t.clientY);
        }, { passive: false });
    }

    window.addEventListener('touchmove', (e) => {
        if (isPaused || isJumpscaring) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === joystickTouchId) {
                e.preventDefault();
                updateJoystick(t.clientX, t.clientY);
            } else if (t.identifier === lookTouchId) {
                e.preventDefault();
                const dx = t.clientX - lastLookX;
                const dy = t.clientY - lastLookY;
                lastLookX = t.clientX;
                lastLookY = t.clientY;
                player.yaw -= dx * 0.0052;
                player.pitch -= dy * 0.0048;
                clampPlayerPitch();
            }
        }
    }, { passive: false });

    window.addEventListener('touchstart', (e) => {
        if (isPaused || isJumpscaring) return;
        for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === joystickTouchId) continue;
            const targetEl = t.target;
            if (targetEl && (
                targetEl.closest('#joystick-zone') ||
                targetEl.closest('#touch-cluster') ||
                targetEl.closest('#touch-left-utility') ||
                targetEl.closest('#touch-top-right') ||
                targetEl.closest('#menu-overlay') ||
                targetEl.closest('#hud')
            )) {
                continue;
            }
            if (lookTouchId === null && t.clientX > window.innerWidth * 0.25) {
                lookTouchId = t.identifier;
                lastLookX = t.clientX;
                lastLookY = t.clientY;
            }
        }
    }, { passive: false });

    const endTouchHandler = (e) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
            const t = e.changedTouches[i];
            if (t.identifier === joystickTouchId) resetJoystick();
            if (t.identifier === lookTouchId) lookTouchId = null;
        }
    };
    window.addEventListener('touchend', endTouchHandler);
    window.addEventListener('touchcancel', endTouchHandler);

    document.getElementById('btn-touch-jump').addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (!isPaused) triggerPlayerJump();
    }, { passive: false });

    const touchSlideBtn = document.getElementById('btn-touch-slide');
    touchSlideBtn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (isPaused) return;
        touchCrouchHeld = true;
        touchSlideBtn.classList.add('is-held');
        if (player.isGrounded && isMovingForwardInput() && !player.isSliding) {
            triggerPlayerSlide();
        }
    }, { passive: false });

    const releaseTouchSlide = (e) => {
        e.preventDefault();
        touchCrouchHeld = false;
        touchSlideBtn.classList.remove('is-held');
    };
    touchSlideBtn.addEventListener('touchend', releaseTouchSlide, { passive: false });
    touchSlideBtn.addEventListener('touchcancel', releaseTouchSlide, { passive: false });

    document.getElementById('btn-touch-whistle').addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (!isPaused) {
            playWhistleSound();
            showExitToast('📣 WHISTLED — NEXTBOTS ALERTED!', false);
        }
    }, { passive: false });

    const touchEmoteBtn = document.getElementById('btn-touch-emote');
    if (touchEmoteBtn) {
        touchEmoteBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            if (!isPaused) triggerPlayerEmote();
        }, { passive: false });
    }

    document.getElementById('btn-touch-turn').addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (!isPaused) triggerQuickTurn();
    }, { passive: false });

    document.getElementById('btn-touch-view').addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (!isPaused) toggleCameraView();
    }, { passive: false });
}

window.addEventListener('keydown', (e) => {
    if (isJumpscaring) return;

    const tag = e.target && e.target.tagName;
    const isFormControl = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';

    const prevCaps = player.toggleCrouchActive;
    if (typeof e.getModifierState === 'function') {
        player.toggleCrouchActive = e.getModifierState('CapsLock');
    }

    if (!isFormControl && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && (e.key === 'q' || e.key === 'Q' || e.code === 'KeyQ')) {
        e.preventDefault();
        toggleFullscreenMode();
        return;
    }

    if (e.key === 'Escape' && gameStarted && !roundEnded) {
        if (isPaused) resumeGame();
        else pauseGame();
        return;
    }

    if (isPaused || isFormControl) return;
    const key = e.key.toLowerCase();
    const isFreshPress = !keys[e.code] && !keys[key];
    keys[e.code] = true;
    keys[key] = true;

    if (key === 'v' && isFreshPress) toggleCameraView();
    if (e.code === 'Space' && isFreshPress) triggerPlayerJump();
    if (key === 'r' && isFreshPress) triggerQuickTurn();
    if (key === 'g' && isFreshPress) triggerPlayerEmote();
    if (key === 't' && isFreshPress) {
        playWhistleSound();
        stateDisplayEl.innerText = 'STANCE: WHISTLING (NEXTBOTS ALERTED!)';
    }

    const forwardHeld = keys['KeyW'] || keys['w'] || keys['ArrowUp'];
    if (player.isGrounded && !player.isSliding) {
        if (e.key === 'Shift' && isFreshPress && forwardHeld) {
            triggerPlayerSlide();
        } else if (e.key === 'CapsLock' && player.toggleCrouchActive !== prevCaps && !capsLockSlideConsumed && forwardHeld) {
            capsLockSlideConsumed = true;
            triggerPlayerSlide();
        }
    }

    if (e.key === 'Shift') {
        player.holdCrouchActive = true;
    }
});

window.addEventListener('keyup', (e) => {
    if (typeof e.getModifierState === 'function') {
        player.toggleCrouchActive = e.getModifierState('CapsLock');
    }
    if (e.key === 'CapsLock') {
        capsLockSlideConsumed = false;
    }

    const key = e.key.toLowerCase();
    keys[e.code] = false;
    keys[key] = false;

    if (e.key === 'Shift') {
        player.holdCrouchActive = false;
    }
});

window.addEventListener('mousemove', (e) => {
    if (isPaused) return;
    if (document.pointerLockElement === document.body || e.buttons === 1 || e.buttons === 2) {
        player.yaw -= e.movementX * 0.0022;
        player.pitch -= e.movementY * 0.0022;
        clampPlayerPitch();
    }
});

window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
});

window.addEventListener('blur', () => {
    keys = {};
    capsLockSlideConsumed = false;
    player.holdCrouchActive = false;
    touchCrouchHeld = false;
    gpCrouchHeld = false;
    resetJoystick();
    if (!isPaused && gameStarted && !isJumpscaring && !roundEnded) {
        pauseGame();
    }
});

document.addEventListener('pointerlockchange', () => {
    if (!isTouchDevice && pauseGuardFrames === 0 && document.pointerLockElement !== document.body &&
        !isPaused && gameStarted && !isJumpscaring && !roundEnded) {
        pauseGame();
    }
});

document.getElementById('btn-construct').addEventListener('click', () => tryStartGame('construct'));
document.getElementById('btn-office').addEventListener('click', () => tryStartGame('office'));
document.getElementById('btn-hotel').addEventListener('click', () => tryStartGame('hotel'));
document.getElementById('btn-backrooms').addEventListener('click', () => tryStartGame('backrooms'));
document.getElementById('btn-level-bang').addEventListener('click', () => tryStartGame('levelbang'));
btnResume.addEventListener('click', resumeGame);

// ==========================================================================
// 8. MAIN SIMULATION LOOP
// ==========================================================================
let lastFrameTime = performance.now();
let lastHudSyncTime = 0;

function animate() {
    requestAnimationFrame(animate);

    if (pauseGuardFrames > 0) pauseGuardFrames--;
    pollGamepads();

    const now = performance.now();
    const dt = Math.min(0.1, (now - lastFrameTime) / 1000);
    const frameScale = dt * 60;
    lastFrameTime = now;

    if (!isPaused && !roundEnded) {
        survivalTime = (now - startTime) / 1000;
        animTimer += 0.3 * frameScale;

        if (cameraShakeTimer > 0) {
            cameraShakeTimer = Math.max(0, cameraShakeTimer - frameScale);
        }
        if (player.slideJumpBoostTimer > 0) {
            player.slideJumpBoostTimer = Math.max(0, player.slideJumpBoostTimer - frameScale);
        }

        let roundFinishedThisFrame = false;

        if (currentTheme === 'backrooms') {
            const r = Math.random();
            if (r < 0.1) playerFlashlight.intensity = 0.0;
            else if (r < 0.35) playerFlashlight.intensity = 0.4 + Math.random() * 4.5;
            else playerFlashlight.intensity = 3.2;
        } else if (currentTheme === 'levelbang') {
            const strobeOn = Math.sin(now * 0.022) > -0.15;
            dirLight.intensity = strobeOn ? 1.15 : 0.1;
            ambientLight.intensity = strobeOn ? 0.38 : 0.08;

            redStrobeLights.forEach(item => {
                if (item.isPointLight) {
                    item.intensity = strobeOn ? 5.5 : 0.4;
                } else if (item.material) {
                    item.material.emissiveIntensity = strobeOn ? 2.2 : 0.15;
                }
            });

            exitTimeLeft = Math.max(0, exitTimeLeft - dt);
            if (exitTimeLeft <= 0) {
                handlePlayerDeath(
                    '🚪 THE EXIT SEALED SHUT!',
                    `Time ran out before reaching the real exit (${survivalTime.toFixed(2)}s)`
                );
                roundFinishedThisFrame = true;
            }
        } else if (gameMode === 'survival') {
            let phaseName = 'SLOW';
            let phaseColor = '#00ff66';
            let phaseSpeed = 0.095;

            if (survivalTime >= 180) {
                phaseName = 'BONUS';
                phaseColor = '#ff00ff';
                phaseSpeed = 0.21;
            } else if (survivalTime >= 120) {
                phaseName = 'FASTER';
                phaseColor = '#ff3366';
                phaseSpeed = 0.16;
            } else if (survivalTime >= 60) {
                phaseName = 'EQUAL';
                phaseColor = '#ffaa00';
                phaseSpeed = player.baseSpeed;
            }

            nextbots.forEach(b => {
                b.baseSpeed = phaseSpeed;
                b.speed = phaseSpeed;
            });
            setSurvivalPhaseUI(phaseName, phaseColor);

            if (survivalTime >= 210) {
                deathStats.innerHTML = `<span style="color:#00ff66; font-size:22px;">🏆 SURVIVAL VICTORY!</span><br>You survived the 3-minute challenge!`;
                handleGameOver(true);
                roundFinishedThisFrame = true;
            }
        } else {
            const minutesSurvived = survivalTime / 60;
            const speedMultiplier = 1.0 + Math.min(minutesSurvived, 10) * 0.45;
            nextbots.forEach(b => { b.speed = b.baseSpeed * speedMultiplier; });
        }

        if (!roundFinishedThisFrame) {
            let moveX = 0, moveZ = 0;
            const analogVec = getActiveAnalogMove();
            const hasAnalogInput = Math.hypot(analogVec.x, analogVec.y) > 0.12;
            const isMoving = keys['KeyW'] || keys['w'] || keys['KeyS'] || keys['s'] ||
                keys['KeyA'] || keys['a'] || keys['KeyD'] || keys['d'] ||
                keys['ArrowUp'] || keys['ArrowDown'] || keys['ArrowLeft'] || keys['ArrowRight'] ||
                hasAnalogInput;

            if (player.isGrounded && touchCrouchHeld && isMovingForwardInput() && !player.isSliding) {
                triggerPlayerSlide();
            }

            let currentMoveAngle = player.yaw;
            let stanceText = 'STANCE: STANDING';
            let crouchActive = player.isGrounded && (player.toggleCrouchActive || player.holdCrouchActive || gpCrouchHeld || touchCrouchHeld);

            if (!player.isSliding && !crouchActive && player.height < 3.0) {
                if (checkCollisionBox(player.x, player.z, player.y, player.radius, 3.0)) {
                    crouchActive = true;
                }
            }

            player.height = (player.isSliding || crouchActive) ? 1.8 : 3.0;

            if (player.isSliding) {
                stanceText = 'STANCE: ⚡ SLIDE BOOST';
                const progress = 1 - (player.slideTimer / 55);
                const sSpeed = player.baseSpeed * (3.35 - progress * 0.65) * frameScale;
                moveX = player.slideDirX * sSpeed;
                moveZ = player.slideDirZ * sSpeed;
                player.slideTimer -= frameScale;
                if (Math.random() < 0.6) {
                    spawnMinecraftDust(player.x, player.y - 1.2, player.z, 2, 0.03);
                }
                if (player.slideTimer <= 0) {
                    player.isSliding = false;
                }
            } else if (crouchActive) {
                stanceText = 'STANCE: 🛑 CROUCHED';
                const cSpeed = player.baseSpeed * 0.45 * frameScale;
                let rx = 0, rz = 0;
                if (keys['KeyW'] || keys['w'] || keys['ArrowUp']) { rx -= Math.sin(player.yaw); rz -= Math.cos(player.yaw); }
                if (keys['KeyS'] || keys['s'] || keys['ArrowDown']) { rx += Math.sin(player.yaw); rz += Math.cos(player.yaw); }
                if (keys['KeyA'] || keys['a'] || keys['ArrowLeft']) { rx -= Math.cos(player.yaw); rz += Math.sin(player.yaw); }
                if (keys['KeyD'] || keys['d'] || keys['ArrowRight']) { rx += Math.cos(player.yaw); rz -= Math.sin(player.yaw); }
                if (hasAnalogInput) {
                    rx += (-Math.sin(player.yaw)) * (-analogVec.y) + Math.cos(player.yaw) * analogVec.x;
                    rz += (-Math.cos(player.yaw)) * (-analogVec.y) + (-Math.sin(player.yaw)) * analogVec.x;
                }
                const mag = Math.hypot(rx, rz);
                if (mag > 0) {
                    moveX = (rx / mag) * cSpeed;
                    moveZ = (rz / mag) * cSpeed;
                }
            } else {
                let rx = 0, rz = 0;
                if (keys['KeyW'] || keys['w'] || keys['ArrowUp']) { rx -= Math.sin(player.yaw); rz -= Math.cos(player.yaw); currentMoveAngle = player.yaw + Math.PI; }
                if (keys['KeyS'] || keys['s'] || keys['ArrowDown']) { rx += Math.sin(player.yaw); rz += Math.cos(player.yaw); currentMoveAngle = player.yaw; }
                if (keys['KeyA'] || keys['a'] || keys['ArrowLeft']) { rx -= Math.cos(player.yaw); rz += Math.sin(player.yaw); currentMoveAngle = player.yaw - Math.PI / 2; }
                if (keys['KeyD'] || keys['d'] || keys['ArrowRight']) { rx += Math.cos(player.yaw); rz -= Math.sin(player.yaw); currentMoveAngle = player.yaw + Math.PI / 2; }
                if (hasAnalogInput) {
                    rx += (-Math.sin(player.yaw)) * (-analogVec.y) + Math.cos(player.yaw) * analogVec.x;
                    rz += (-Math.cos(player.yaw)) * (-analogVec.y) + (-Math.sin(player.yaw)) * analogVec.x;
                    currentMoveAngle = Math.atan2(-rx, -rz) + Math.PI;
                }

                const mag = Math.hypot(rx, rz);
                if (mag > 0) {
                    const boostMult = player.slideJumpBoostTimer > 0 ? 1.65 : 1.0;
                    moveX = (rx / mag) * player.baseSpeed * boostMult * frameScale;
                    moveZ = (rz / mag) * player.baseSpeed * boostMult * frameScale;
                    stanceText = player.slideJumpBoostTimer > 0 ? 'STANCE: ⚡ SLIDE-JUMP' : 'STANCE: SPRINTING';
                    if (Math.random() < 0.25) {
                        spawnMinecraftDust(player.x, player.y - 1.2, player.z, 1, 0.02);
                    }
                } else if (player.slideJumpBoostTimer > 0) {
                    const jumpGlideSpeed = player.baseSpeed * 1.5 * frameScale;
                    moveX = player.slideDirX * jumpGlideSpeed;
                    moveZ = player.slideDirZ * jumpGlideSpeed;
                    stanceText = 'STANCE: ⚡ SLIDE-JUMP';
                }
            }

            if (now - lastHudSyncTime > 55) {
                lastHudSyncTime = now;
                timerEl.innerText = survivalTime.toFixed(2);
                if (currentTheme === 'levelbang') {
                    exitCountdownEl.innerText = exitTimeLeft.toFixed(2);
                }
                stateDisplayEl.innerText = `${stanceText} | VIEW: ${isThirdPerson ? 'THIRD PERSON' : 'FIRST PERSON'} | SLIDE: READY`;
            }

            const subSteps = 8;
            const stepX = moveX / subSteps;
            const stepZ = moveZ / subSteps;

            for (let s = 0; s < subSteps; s++) {
                const nextX = player.x + stepX;
                if (!checkCollisionBox(nextX, player.z, player.y, player.radius + 0.05, player.height)) {
                    player.x = nextX;
                }
                const nextZ = player.z + stepZ;
                if (!checkCollisionBox(player.x, nextZ, player.y, player.radius + 0.05, player.height)) {
                    player.z = nextZ;
                }
            }

            if (currentTheme === 'levelbang') {
                for (let d = 0; d < exitDoors.length; d++) {
                    const door = exitDoors[d];
                    const dDist = Math.hypot(player.x - door.x, player.z - door.z);
                    if (dDist < door.radius) {
                        if (door.isReal) {
                            deathStats.innerHTML = `<span style="color:#00ff66; font-size:22px;">🏆 ESCAPED Backrooms: Level ! ("Run For Your Life!")!</span><br>Escaped in ${survivalTime.toFixed(2)}s with ${exitTimeLeft.toFixed(2)}s left!`;
                            handleGameOver(true);
                            roundFinishedThisFrame = true;
                            break;
                        } else if (!door.triggered) {
                            door.triggered = true;
                            door.mesh.material.color.setHex(0x1f2937);
                            door.mesh.material.emissive.setHex(0x000000);
                            cameraShakeTimer = 28;
                            playFakeExitSlamSFX();
                            showExitToast('🚪 FAKE EXIT SLAMMED SHUT! ENTITIES SURGING!');
                            nextbots.forEach(b => {
                                b.state = 'CHASING';
                                const angle = Math.atan2(player.z - b.z, player.x - b.x);
                                b.vx += Math.cos(angle) * (b.speed * 0.9);
                                b.vz += Math.sin(angle) * (b.speed * 0.9);
                            });
                        }
                    }
                }
            }

            if (!roundFinishedThisFrame) {
                let groundY = 3.0;
                for (let p = 0; p < platforms.length; p++) {
                    const plat = platforms[p];
                    if (player.x + player.radius > plat.minX && player.x - player.radius < plat.maxX &&
                        player.z + player.radius > plat.minZ && player.z - player.radius < plat.maxZ) {
                        if (player.y >= plat.topY - 0.6) {
                            groundY = Math.max(groundY, plat.topY + 3.0);
                        }
                    }
                }

                player.velocityY -= 0.008 * frameScale;
                player.y += player.velocityY * frameScale;

                for (let p = 0; p < platforms.length; p++) {
                    const plat = platforms[p];
                    if (player.x + player.radius > plat.minX && player.x - player.radius < plat.maxX &&
                        player.z + player.radius > plat.minZ && player.z - player.radius < plat.maxZ) {
                        if (player.velocityY > 0 && player.y + player.height > plat.bottomY && player.y < plat.topY) {
                            player.y = plat.bottomY - player.height;
                            player.velocityY = 0;
                        }
                    }
                }

                if (player.y <= groundY) {
                    if (!wasGrounded) {
                        playLandSFX();
                        spawnMinecraftDust(player.x, groundY - 1.2, player.z, 16, 0.05);
                    }
                    player.y = groundY;
                    player.velocityY = 0;
                    player.isGrounded = true;
                    player.hasDoubleJumped = false;
                    player.slideJumpBoostTimer = 0;
                    wasGrounded = true;
                } else {
                    player.isGrounded = false;
                    wasGrounded = false;
                }

                let anyBotSeeingPlayer = false;
                let unalertedBotSpottedPlayer = false;
                const botsNotKnowingPlayer = nextbots.filter(b => b.state !== 'CHASING').length;

                for (let i = 0; i < nextbots.length; i++) {
                    const nextbot = nextbots[i];
                    const ndx = player.x - nextbot.x;
                    const ndz = player.z - nextbot.z;
                    const ndist = Math.hypot(ndx, ndz);

                    let canSeePlayer = false;
                    if (ndist < 65 && hasLineOfSight3D(nextbot.x, nextbot.y, nextbot.z, player.x, player.y, player.z)) {
                        canSeePlayer = true;
                        nextbot.lastSeenX = player.x;
                        nextbot.lastSeenY = player.y;
                        nextbot.lastSeenZ = player.z;
                    }

                    if (canSeePlayer || currentTheme === 'levelbang') {
                        if (canSeePlayer) anyBotSeeingPlayer = true;
                        if (nextbot.state !== 'CHASING' && botsNotKnowingPlayer > 0) {
                            unalertedBotSpottedPlayer = true;
                        }
                        nextbot.state = 'CHASING';
                    } else if (nextbot.state === 'CHASING') {
                        nextbot.state = 'SEARCHING';
                        nextbot.targetX = nextbot.lastSeenX;
                        nextbot.targetY = nextbot.lastSeenY;
                        nextbot.targetZ = nextbot.lastSeenZ;
                    }

                    let goalX = player.x;
                    let goalY = player.y;
                    let goalZ = player.z;

                    if (nextbot.state === 'SEARCHING') {
                        goalX = nextbot.lastSeenX;
                        goalY = nextbot.lastSeenY;
                        goalZ = nextbot.lastSeenZ;
                        const distToLastSeen = Math.hypot(goalX - nextbot.x, goalZ - nextbot.z);
                        if (distToLastSeen < 2.0) {
                            nextbot.state = 'ROAMING';
                        }
                    }

                    if (nextbot.state === 'ROAMING') {
                        nextbot.roamTimer = (nextbot.roamTimer || 0) + frameScale;
                        if (nextbot.roamTimer > 180) {
                            nextbot.roamTimer = 0;
                            const rAngle = Math.random() * Math.PI * 2;
                            nextbot.targetX = nextbot.x + Math.cos(rAngle) * 15;
                            nextbot.targetY = nextbot.y;
                            nextbot.targetZ = nextbot.z + Math.sin(rAngle) * 15;
                        }
                        goalX = nextbot.targetX ?? player.x;
                        goalY = nextbot.targetY ?? player.y;
                        goalZ = nextbot.targetZ ?? player.z;
                    }

                    const routedTarget = getNextbotWaypointTarget(nextbot.x, nextbot.y, nextbot.z, goalX, goalY, goalZ);
                    const tdx = routedTarget.x - nextbot.x;
                    const tdy = routedTarget.y - nextbot.y;
                    const tdz = routedTarget.z - nextbot.z;
                    const tdist = Math.hypot(tdx, tdz);

                    if (tdist > 0.05) {
                        const desX = tdx / tdist;
                        const desZ = tdz / tdist;
                        const currentAISpeed = nextbot.speed * frameScale;
                        const accel = currentTheme === 'levelbang' ? 0.075 : 0.02;

                        nextbot.vx += (desX * currentAISpeed - nextbot.vx) * Math.min(1, accel * frameScale);
                        nextbot.vz += (desZ * currentAISpeed - nextbot.vz) * Math.min(1, accel * frameScale);

                        for (let j = 0; j < nextbots.length; j++) {
                            if (i === j) continue;
                            const other = nextbots[j];
                            const odx = nextbot.x - other.x;
                            const odz = nextbot.z - other.z;
                            const odist = Math.hypot(odx, odz);
                            const minSep = nextbot.radius + other.radius + 0.4;
                            if (odist < minSep && odist > 0.001) {
                                const pushForce = (minSep - odist) * 0.05 * frameScale;
                                nextbot.vx += (odx / odist) * pushForce;
                                nextbot.vz += (odz / odist) * pushForce;
                            }
                        }

                        if (nextbot.isGrounded && (tdy > 1.2 || (player.y > nextbot.y + 1.0 && ndist < 10.0))) {
                            nextbot.velocityY = 0.26;
                            nextbot.isGrounded = false;
                            spawnMinecraftDust(nextbot.x, nextbot.y - 1.5, nextbot.z, 10, 0.05);
                        }

                        nextbot.velocityY -= 0.008 * frameScale;
                        nextbot.y += nextbot.velocityY * frameScale;

                        let botGroundY = 3.0;
                        for (let p = 0; p < platforms.length; p++) {
                            const plat = platforms[p];
                            if (nextbot.x + nextbot.radius > plat.minX && nextbot.x - nextbot.radius < plat.maxX &&
                                nextbot.z + nextbot.radius > plat.minZ && nextbot.z - nextbot.radius < plat.maxZ) {
                                if (nextbot.y >= plat.topY - 0.6) {
                                    botGroundY = Math.max(botGroundY, plat.topY + 3.0);
                                }
                            }
                        }

                        if (nextbot.y <= botGroundY) {
                            nextbot.y = botGroundY;
                            nextbot.velocityY = 0;
                            nextbot.isGrounded = true;
                        }

                        const botSubSteps = 4;
                        const bStepX = nextbot.vx / botSubSteps;
                        const bStepZ = nextbot.vz / botSubSteps;
                        let collidedWithWall = false;

                        for (let bs = 0; bs < botSubSteps; bs++) {
                            const nxtX = nextbot.x + bStepX;
                            if (!checkCollisionBox(nxtX, nextbot.z, nextbot.y, nextbot.radius, nextbot.height)) {
                                nextbot.x = nxtX;
                            } else {
                                nextbot.vx *= -0.85;
                                collidedWithWall = true;
                            }

                            const nxtZ = nextbot.z + bStepZ;
                            if (!checkCollisionBox(nextbot.x, nxtZ, nextbot.y, nextbot.radius, nextbot.height)) {
                                nextbot.z = nxtZ;
                            } else {
                                nextbot.vz *= -0.85;
                                collidedWithWall = true;
                            }
                        }

                        if (collidedWithWall) {
                            nextbot.stuckTimer += frameScale;
                            if (nextbot.stuckTimer > 8) {
                                const escapeAngle = Math.random() * Math.PI * 2;
                                nextbot.vx = Math.cos(escapeAngle) * (nextbot.speed * 2.2 * frameScale);
                                nextbot.vz = Math.sin(escapeAngle) * (nextbot.speed * 2.2 * frameScale);
                                nextbot.stuckTimer = 0;
                            }
                        } else {
                            nextbot.stuckTimer = Math.max(0, nextbot.stuckTimer - frameScale);
                        }

                        nextbot.mesh.position.set(nextbot.x, nextbot.y, nextbot.z);
                    }

                    const verticalHeightDiff = Math.abs(player.y - nextbot.y);
                    const catchHeightLimit = (player.isSliding || crouchActive) ? 1.85 : 2.5;
                    if (ndist < 1.45 && verticalHeightDiff < catchHeightLimit) {
                        const deathTitle = (currentTheme === 'levelbang')
                            ? '💀 CAUGHT IN Backrooms: Level ! ("Run For Your Life!")!'
                            : (currentTheme === 'backrooms')
                                ? '💀 CAUGHT BY THE BACKROOMS ENTITY!'
                                : '💀 CAUGHT BY THE NEXTBOT(S)!';

                        handlePlayerDeath(deathTitle, `Time Survived: ${survivalTime.toFixed(2)}s`);
                        roundFinishedThisFrame = true;
                        break;
                    }
                }

                if (!roundFinishedThisFrame) {
                    if (anyBotSeeingPlayer || currentTheme === 'levelbang') {
                        chaseMusicTimer -= dt;
                        if (chaseMusicTimer <= 0) {
                            playTerrifyingChaseSound();
                            chaseMusicTimer = currentTheme === 'levelbang' ? 0.7 : 0.92;
                        }
                    } else {
                        chaseMusicTimer = 0;
                    }

                    if (unalertedBotSpottedPlayer && currentTheme !== 'backrooms' && currentTheme !== 'levelbang') {
                        nextbots.forEach(b => {
                            b.state = 'CHASING';
                            b.targetX = player.x;
                            b.targetY = player.y;
                            b.targetZ = player.z;
                            b.lastSeenX = player.x;
                            b.lastSeenY = player.y;
                            b.lastSeenZ = player.z;
                        });
                    }

                    const targetCamY = player.isSliding ? player.y - 1.2 : (crouchActive ? player.y - 0.7 : player.y);
                    const shakeX = cameraShakeTimer > 0 ? (Math.random() - 0.5) * 0.25 : 0;
                    const shakeY = cameraShakeTimer > 0 ? (Math.random() - 0.5) * 0.25 : 0;

                    attachFlashlightToView(isThirdPerson);

                    if (isThirdPerson) {
                        const idealDist = 5.5;
                        let camX = player.x + Math.sin(player.yaw) * Math.cos(player.pitch) * idealDist;
                        let camY = targetCamY + 1.8 + Math.sin(player.pitch) * idealDist;
                        let camZ = player.z + Math.cos(player.yaw) * Math.cos(player.pitch) * idealDist;

                        const pHeadX = player.x;
                        const pHeadY = targetCamY + 0.8;
                        const pHeadZ = player.z;
                        let actualDist = idealDist;
                        const checkSteps = 10;

                        for (let s = 1; s <= checkSteps; s++) {
                            const t = s / checkSteps;
                            const cx = pHeadX + (camX - pHeadX) * t;
                            const cy = pHeadY + (camY - pHeadY) * t;
                            const cz = pHeadZ + (camZ - pHeadZ) * t;
                            if (checkCollisionBox(cx, cz, cy, 0.3, 0.3)) {
                                actualDist = idealDist * ((s - 1) / checkSteps);
                                break;
                            }
                        }

                        camX = player.x + Math.sin(player.yaw) * Math.cos(player.pitch) * actualDist + shakeX;
                        camY = targetCamY + 1.8 + Math.sin(player.pitch) * actualDist + shakeY;
                        camZ = player.z + Math.cos(player.yaw) * Math.cos(player.pitch) * actualDist;

                        camera.position.set(camX, camY, camZ);
                        camera.lookAt(player.x, targetCamY + 0.8, player.z);
                        thirdPersonGroup.visible = true;

                        flashlightTarget.position.set(
                            player.x - Math.sin(player.yaw) * 12,
                            player.y + 0.5,
                            player.z - Math.cos(player.yaw) * 12
                        );
                    } else {
                        camera.position.set(player.x + shakeX, targetCamY + 1.0 + shakeY, player.z);
                        camera.rotation.order = 'YXZ';
                        camera.rotation.y = player.yaw;
                        camera.rotation.x = player.pitch;
                        thirdPersonGroup.visible = false;

                        const dirX = -Math.sin(player.yaw) * Math.cos(player.pitch);
                        const dirY = Math.sin(player.pitch);
                        const dirZ = -Math.cos(player.yaw) * Math.cos(player.pitch);
                        flashlightTarget.position.set(
                            camera.position.x + dirX * 12,
                            camera.position.y + dirY * 12,
                            camera.position.z + dirZ * 12
                        );
                    }

                    if (isMoving && !player.isSliding) {
                        fpLArm.position.y = -0.35 + Math.sin(animTimer * 2) * 0.06;
                        fpRArm.position.y = -0.35 - Math.sin(animTimer * 2) * 0.06;
                    } else {
                        fpLArm.position.y = -0.35;
                        fpRArm.position.y = -0.35;
                    }

                    thirdPersonGroup.position.set(player.x, player.y - 1.5, player.z);

                    if (player.isSliding) {
                        const slideAngle = Math.atan2(player.slideDirX, player.slideDirZ);
                        thirdPersonGroup.rotation.set(0, slideAngle, 0, 'YXZ');

                        tpTorso.rotation.x = 0.5;
                        tpTorso.position.set(0, 0.5, -0.2);

                        tpLLeg.rotation.x = -Math.PI / 2.2;
                        tpRLeg.rotation.x = -Math.PI / 2.2;
                        tpLLeg.position.set(-0.25, -0.2, 0.5);
                        tpRLeg.position.set(0.25, -0.2, 0.5);

                        tpHead.position.set(0, 1.2, -0.6);
                        tpHead.rotation.x = 0.35;
                    } else {
                        tpTorso.rotation.set(0, 0, 0);
                        tpLLeg.rotation.set(0, 0, 0);
                        tpRLeg.rotation.set(0, 0, 0);
                        tpHead.rotation.x = player.pitch * 0.5;

                        if (crouchActive) {
                            thirdPersonGroup.rotation.set(0, player.yaw, 0, 'YXZ');
                            tpHead.position.set(0, 1.0, 0);
                            tpTorso.position.set(0, 0.4, 0);
                            tpLLeg.position.set(-0.25, -0.55, 0);
                            tpRLeg.position.set(0.25, -0.55, 0);
                        } else {
                            if (isMoving) {
                                thirdPersonGroup.rotation.set(0, currentMoveAngle, 0, 'YXZ');
                                tpLArm.rotation.x = Math.sin(animTimer) * 0.7;
                                tpRArm.rotation.x = -Math.sin(animTimer) * 0.7;
                                tpLLeg.rotation.x = -Math.sin(animTimer) * 0.7;
                                tpRLeg.rotation.x = Math.sin(animTimer) * 0.7;
                            } else {
                                thirdPersonGroup.rotation.set(0, player.yaw, 0, 'YXZ');
                                tpLArm.rotation.x = 0; tpRArm.rotation.x = 0;
                                tpLLeg.rotation.x = 0; tpRLeg.rotation.x = 0;
                            }
                            tpHead.position.set(0, 1.6, 0);
                            tpTorso.position.set(0, 0.65, 0);
                            tpLLeg.position.set(-0.25, -0.55, 0);
                            tpRLeg.position.set(0.25, -0.55, 0);
                        }
                    }
                    tpHead.rotation.y = 0;
                }
            }
        }
    }

    if (hasActiveParticles) {
        let anyAlive = false;
        const positionsAttr = particleGeometry.attributes.position;
        for (let i = 0; i < maxParticles; i++) {
            const vel = particleVelocities[i];
            if (vel.life < vel.maxLife) {
                anyAlive = true;
                vel.life += frameScale;
                positionsAttr.array[i * 3] += vel.x * frameScale;
                positionsAttr.array[i * 3 + 1] += vel.y * frameScale;
                positionsAttr.array[i * 3 + 2] += vel.z * frameScale;
                vel.x *= Math.pow(0.92, frameScale);
                vel.z *= Math.pow(0.92, frameScale);
                vel.y -= 0.0035 * frameScale;
            } else {
                positionsAttr.array[i * 3 + 1] = -1000;
            }
        }
        positionsAttr.needsUpdate = true;
        hasActiveParticles = anyAlive;
    }

    renderer.render(scene, camera);
}

buildMap('hotel');
animate();