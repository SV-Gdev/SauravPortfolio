<div align="center">

# 🎮 Saurav Sharma — Synthwave Arcade 3D Portfolio

[![Deploy with Vercel](https://img.shields.io/badge/Deploy-Vercel-black?logo=vercel&logoColor=white)](https://saurav-portfolio-psi-green.vercel.app/)
[![Three.js](https://img.shields.io/badge/Three.js-R3F%20WebGL-00E5FF?logo=three.js&logoColor=white)](https://threejs.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**Aspiring game developer with 1.5+ years in Unity and 7 months in Unreal Engine.**  
An interactive retro arcade / synthwave 3D portfolio built with React Three Fiber, procedural Web Audio synthesis, and an accessible `/classic` fallback view.

### 🌐 [Live Arcade Portfolio → saurav-portfolio-psi-green.vercel.app](https://saurav-portfolio-psi-green.vercel.app/)

</div>

---

## 🕹️ Game Experience & Routes

| Route | Experience |
|---|---|
| `/` | **Synthwave Arcade Mode** — Loading screen, keyboard/touch-navigable Main Menu, Settings (`About Me`, Sound, Graphics Quality, CRT Scanlines, Reduce Motion), Pause Menu, Quit confirm & redirect, and an auto-running 3D highway tour |
| `/classic` | **Classic View** — Recruiter-friendly scrollable portfolio with 3D Hero Asset Inspector, Projects, IEEE Research Publication, About Me, and Contact sections |
| `/admin` | **Owner Studio** — Direct admin dashboard route (hidden from public navigation) for managing cover images and gameplay videos |

---

## 🎮 Featured Projects & Achievements

| Knuckle2 — Fighting Game | PIXEL ADVENTURE — Platformer | Unity Wind Physics Simulation | Training Simulator — TPS |
|:---:|:---:|:---:|:---:|
| ![Knuckle2](public/images/knuckle2.png) | ![PIXEL ADVENTURE](public/images/mario-recreation.png) | ![Unity Wind Physics Simulation](public/images/wind-physics-front.jpg) | ![Training Simulator](public/images/training-simulator.jpg) |
| Team Member · Unity · C# | Solo Developer · Unity · 2D Physics | Solo Developer · Unity URP · Shader Graph | Solo Developer · Unity · C# |

- **IEEE Published Paper (IC3ET 2025):** *Real-Time Clinician Sentiment to Steer Adaptive AI in Critical Care Decisions* (`DOI: 10.1109/IC3ET64196.2025.11467552`) — featured as an interactive trophy collectible along the synthwave road with **Read on IEEE Xplore** and **Download PDF** links.

---

## ✨ Key Features

| Feature | Description |
|---|---|
| 🌅 **3D Synthwave Highway (R3F)** | Deep purple-to-magenta sky shader, striped retro sun, scrolling neon grid road, wireframe mountains, instanced pylons/palms/stars, distance fog, and quality-scaled Bloom (`@react-three/postprocessing`) |
| 🤖 **Procedural & GLB Robot Avatar** | Auto-runs along a `CatmullRomCurve3` spline and idles at each project & achievement checkpoint; automatically uses `/public/models/robot.glb` (`Idle`/`Run` via `AnimationMixer`) if provided |
| 🪧 **Interactive Billboards & Collectibles** | Raycasted hover glow and tap/click inspection on project billboards, floating trophies, and the end-of-road **Contact Portal** (`Replay` / `Back to Menu`) |
| 🪟 **Retro HUD Modals** | Framer Motion detail modals (`ESC` or Close button) displaying role badges, descriptions, tech tags, and external links while automatically pausing the run |
| 🔊 **Procedural Web Audio Synth** | Gesture-unlocked Web Audio API menu blips, running footstep ticks, trophy collect chimes, and a procedural chiptune synthwave background loop |
| 📱 **Touch, Controls & Accessibility** | Pointer Events with `touch-action: none` on the canvas, clamped drag-to-look, `44×44px` minimum tap targets, full keyboard menu navigation, visible focus rings, and `prefers-reduced-motion` support |
| ⚡ **Performance Optimizations** | `next/dynamic` (`ssr: false`), DPR cap (`1.5` mobile / `2` desktop), `frameloop="never"` when tab-hidden, `frameloop="demand"` when paused/static, instanced meshes, and unmount disposal |

---

## 🛠️ Tech Stack

<div align="center">

| Layer | Technologies |
|---|---|
| **3D & WebGL** | Three.js, React Three Fiber v9, Drei v10, Postprocessing, Web Audio API |
| **Framework** | Next.js 16 (App Router), React 19, TypeScript 5.9 |
| **Styling & Motion** | Tailwind CSS 4, Framer Motion, `Orbitron` & `Press Start 2P` (`next/font`) |
| **State & Data** | Zustand, single-source `src/data/portfolio.ts`, Prisma ORM + SQLite |
| **Deployment** | Vercel & GitHub Actions |

</div>

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** `>= 20.x`
- **npm** `>= 9.x`

### 1. Clone the repository

```bash
git clone https://github.com/SV-Gdev/SauravPortfolio.git
cd SauravPortfolio
```

### 2. Install dependencies

```bash
npm install --legacy-peer-deps
```

### 3. Configure environment variables

Create a `.env` file in the root directory:

```env
DATABASE_URL="file:./dev.db"
ADMIN_PASSWORD="admin"
```

### 4. Customize portfolio links & optional 3D robot model

- Update `TODO` placeholders (real email, resume PDF link, and exact project repo URLs) in `src/data/portfolio.ts`.
- *(Optional)* Drop a rigged `.glb` model with `Idle` and `Run` animations at `public/models/robot.glb` to replace the procedural robot.

### 5. Initialize the database & start dev server

```bash
npx prisma generate
npm run dev
```

> 🌐 Open [http://localhost:3000](http://localhost:3000) for Arcade Mode or [http://localhost:3000/classic](http://localhost:3000/classic) for Classic View.

---

## 🌐 Deployment (Vercel)

Deployed live on **Vercel**: [https://saurav-portfolio-psi-green.vercel.app/](https://saurav-portfolio-psi-green.vercel.app/)

---

## 🤝 Contact & Socials

- **Live Site:** [saurav-portfolio-psi-green.vercel.app](https://saurav-portfolio-psi-green.vercel.app/)
- **GitHub:** [https://github.com/SV-Gdev](https://github.com/SV-Gdev)
- **LinkedIn:** [linkedin.com/in/saurav-sharma-569097429](https://www.linkedin.com/in/saurav-sharma-569097429)

<div align="center">

**Designed & built by Saurav Sharma 🎮**  
*Unity · Unreal Engine · C# · C++ · Three.js · React Three Fiber*

</div>
