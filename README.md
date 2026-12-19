# Evade 3D

A GitHub Pages-hosted Three.js 3D movement and survival browser game built with HTML, CSS, and JavaScript.

## Play Online

- **Live Game:** [Evade 3D](https://mekaalaiza510.github.io/evade-3d/)
- **Portfolio:** [Portfolio Website](https://mekaalaiza510.github.io/)

## Features

- **Multiple Maps & Modes:** Play across **Construct**, **Office**, **Hotel**, **Backrooms** (requires **Insane Mode**), and **Level !** (36-second exit countdown, strobe lighting, and real vs. fake emergency exit doors). Choose **Survival** (210-second phases: `SLOW`, `EQUAL`, `FASTER`, `BONUS`) or **Infinite** mode with high-score tracking in `localStorage`.
- **Fluid Movement & Camera:** Move with **WASD / Arrows**, jump and double-jump with **Space**, crouch with **Shift** (hold) or **Caps Lock** (toggle), slide with **W + Shift/Caps Lock**, slide-jump for speed boosts, quick-turn with **R**, emote with **G**, whistle to alert Nextbots with **T**, and toggle between **First Person** and **Third Person** views with **V**.
- **Multi-Input Support:** Play with **Keyboard & Mouse**, an on-screen **Touchscreen** joystick and action cluster, or a **Controller / Gamepad** with menu focus navigation and vibration/screen-shake feedback.
- **Nextbot AI & Web Audio:** Face Nextbots and horror entities with line-of-sight detection, waypoint routing, roaming/searching/chasing states, dynamic chase audio, and Backrooms jumpscare effects.

## Local & GitHub Pages Hosting

1. Keep `index.html`, `style.css`, and `script.js` in the same repository directory (or subpath).
2. Enable GitHub Pages in **Settings > Pages** on your target branch and folder (`/` or `/docs`) to serve the site over HTTPS.
3. For local testing, serve the folder over a static HTTP server (or open `index.html` in a browser with internet access to load Three.js `r128`).