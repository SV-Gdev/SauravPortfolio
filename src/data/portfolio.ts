export interface ProjectMediaItem {
  type: 'image' | 'gif' | 'video';
  src: string;
  alt?: string;
  /** Display duration in ms (defaults to 3000ms for front photo, or parsed GIF duration for .gif) */
  durationMs?: number;
}

export interface Project {
  id: string;
  title: string;
  category: string;
  description: string;
  techTags: string[];
  image: string;
  roleBadge: string;
  githubUrl?: string;
  docsUrl?: string;
  todoNote?: string;
  highlights?: string[];
  controls?: { key: string; action: string }[];
  mediaGallery?: ProjectMediaItem[];
  meta?: { label: string; value: string }[];
  roadZ?: number;
  side?: 'left' | 'right';
}

export interface Achievement {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  description: string;
  highlights: string[];
  doi?: string;
  authors?: string;
  affiliation?: string;
  ieeeUrl?: string;
  pdfUrl?: string;
  roadZ: number;
  side: 'left' | 'right';
}

export interface Feature {
  icon: string;
  title: string;
  description: string;
}

export interface SkillCategory {
  icon: string;
  title: string;
  skills: string[];
}

export interface ContactInfo {
  icon: string;
  title: string;
  description: string;
  link?: string;
  linkText?: string;
  href?: string;
  isTodo?: boolean;
}

/**
 * External destination links — edit here to update Quit redirect and Contact Gate URLs.
 * TODO: Replace placeholder email and resumePdf with your real links.
 */
export const EXTERNAL_LINKS = {
  github: 'https://github.com/SV-Gdev',
  linkedin: 'https://www.linkedin.com/in/saurav-sharma-569097429',
  email: 'TODO: Replace with real email address',
  emailHref: '', // TODO: Set to 'mailto:your.real.email@domain.com' once provided
  resumePdf: '#todo-resume-pdf', // TODO: Replace with actual resume PDF link (e.g., '/Saurav_Sharma_Resume.pdf')
} as const;

export const PROFILE = {
  name: 'Saurav Sharma',
  gameTitle: 'SAURAV SHARMA: GAME DEVELOPER',
  roleHeadline: 'Game Developer | Unity & Unreal Engine',
  shortSummary:
    'Aspiring game developer with 1.5+ years of experience in Unity and 7 months in Unreal Engine. Building immersive experiences through interactable UI, intelligent AI, and polished gameplay systems.',
  bioParagraphs: [
    "I'm Saurav Sharma, an aspiring game developer passionate about creating immersive interactive experiences. With hands-on experience in both Unity (1.5+ years) and Unreal Engine (7 months), I specialize in building polished gameplay systems that players love.",
    "I thrive in collaborative environments, working closely with designers and artists to bring creative visions to life. As a hackathon participant, I'm accustomed to rapid prototyping and iterative development under tight deadlines.",
    'My focus areas include player controllers with responsive movement, intelligent enemy AI with complex behaviors, interactable UI systems, and persistent save/load functionality.',
  ],
  openTo:
    'Game development opportunities, team collaborations, indie projects, and internship positions',
  techStack: ['Unity', 'Unreal Engine', 'C#', 'C/C++', 'Python', 'SQL'],
} as const;

export const featuredFeatures: Feature[] = [
  { icon: '\uD83C\uDFAF', title: 'Intelligent Enemy AI', description: 'Pathfinding, combat behavior trees, and dynamic difficulty scaling' },
  { icon: '\uD83D\uDCE6', title: 'Inventory System', description: 'Complete item management with stacking, usage, and persistence' },
  { icon: '\uD83D\uDCBE', title: 'Save/Load System', description: 'Persistent player progress with JSON serialization' },
  { icon: '\uD83D\uDD2B', title: 'Combat Mechanics', description: 'Weapon switching, ammo management, and hit detection' },
  { icon: '\uD83C\uDFA5', title: 'Camera System', description: 'Smooth third-person camera with collision and zoom' },
  { icon: '\uD83D\uDCCA', title: 'Game Metrics', description: 'Real-time stats tracking and performance monitoring' },
];

export const featuredProjectMeta = [
  { label: 'Engine', value: 'Unity 2022' },
  { label: 'Language', value: 'C#' },
  { label: 'Genre', value: 'Third-Person Action' },
  { label: 'Duration', value: '6+ months' },
  { label: 'Status', value: 'In Development' },
];

export const projects: Project[] = [
  {
    id: 'knuckle2',
    title: 'Knuckle2',
    category: 'Group Project',
    description:
      'Collaborative fighting game developed as part of a team project. Focused on implementing responsive combat mechanics, character animations, and multiplayer interaction systems within a shared codebase.',
    techTags: ['Unity', 'C#', 'Team Collaboration', 'Animation System'],
    image: '/images/knuckle2.png',
    roleBadge: 'Team Member',
    githubUrl: EXTERNAL_LINKS.github,
    todoNote: 'TODO: Replace profile GitHub URL with exact Knuckle2 repository URL.',
    mediaGallery: [
      {
        type: 'image',
        src: '/images/knuckle2.png',
        alt: 'Knuckle2 cover preview',
        durationMs: 3000,
      },
      {
        type: 'video',
        src: 'https://drive.google.com/file/d/13DPxKavUKmax9G2DGJ-193y2LDZ1LUzh/preview',
        alt: 'Knuckle2 gameplay video 1',
        durationMs: 72500,
      },
      {
        type: 'video',
        src: 'https://drive.google.com/file/d/1gQVN3IBTy8SBgpykvJl2_q2m3Bq-F84D/preview',
        alt: 'Knuckle2 gameplay video 2',
        durationMs: 74500,
      },
    ],
    roadZ: -32,
    side: 'left',
  },
  {
    id: 'pixel-adventure',
    title: 'PIXEL ADVENTURE',
    category: 'Solo Recreation',
    description:
      'A faithful recreation of classic 2D platformer gameplay mechanics built as a learning exercise. Implemented precise platforming physics, level design principles, and enemy behavior patterns from scratch.',
    techTags: ['Unity', 'C#', '2D Physics', 'Level Design'],
    image: '/images/mario-recreation.png',
    roleBadge: 'Solo Developer',
    todoNote: 'TODO: Add exact GitHub repository URL for PIXEL ADVENTURE.',
    mediaGallery: [
      {
        type: 'image',
        src: '/images/mario-recreation.png',
        alt: 'PIXEL ADVENTURE cover preview',
        durationMs: 3000,
      },
      {
        type: 'video',
        src: 'https://drive.google.com/file/d/1poqD4GW3iY_aUdHKyD-iX_cxNbwJmBf8/preview',
        alt: 'PIXEL ADVENTURE gameplay video',
        durationMs: 56000,
      },
    ],
    roadZ: -76,
    side: 'right',
  },
  {
    id: 'wind-physics',
    title: 'Unity Wind Physics Simulation',
    category: 'Unity URP Simulation',
    description:
      'An atmospheric, physically integrated environmental wind simulation built for Unity utilizing the Universal Render Pipeline (URP). Features a unified WindZone + WindControlPanel architecture coordinating GPU Shader Graph vertex displacement (branches & motion-vector bark), canopy leaf particle drift with 150m culling, PhysX 3D rigid-body wind forces, weather-driven audio ambiance, and 6-DOF spectator camera turbulence.',
    techTags: ['Unity URP', 'Shader Graph', 'C#', 'PhysX 3D', 'Particle Systems'],
    image: '/images/wind-physics-front.jpg',
    roleBadge: 'Solo Developer',
    githubUrl: 'https://github.com/SV-Gdev/Wind-Physics-Simulation',
    highlights: [
      'Master WindControlPanel (F2) with Calm, Breeze, Windy & Storm presets and 8-point compass bearing',
      'Pre-hashed Shader.PropertyToID bindings + frame-rate-independent exponential smoothing (1 - e^-dt/tau)',
      'Shader Graph Wind.shadergraph: branch displacement + object-space motion vectors to prevent bark stretching',
      'TreeLeafSpawner & LeafWindDrift: pine canopy emitters capped at 40 particles with 0.5s throttled 150m culling',
      'WindAffectedObject PhysX ForceMode.Force + 6-DOF FreeFlyCamera with Perlin turbulence & downwind drift',
    ],
    controls: [
      { key: 'F2', action: 'Toggle Wind Control Panel' },
      { key: 'WASD + RMB', action: 'Spectator free-fly & look' },
      { key: 'Shift / Ctrl', action: '3x Sprint / 0.25x Precision speed' },
      { key: 'Scroll Wheel', action: 'Adjust flight speed (1-300 m/s)' },
    ],
    /**
     * Media sequence: displays front photo for 3s, then automatically plays video/GIF clips in order.
     * Add additional .mp4 or .gif items below and each plays automatically when the previous one finishes.
     */
    mediaGallery: [
      {
        type: 'image',
        src: '/images/wind-physics-front.jpg',
        alt: 'Unity Wind Control Panel and URP terrain overview',
        durationMs: 3000,
      },
      {
        type: 'video',
        src: 'https://drive.google.com/file/d/1sGRvFoDOG0PuTdAs0QOAqZUVezhdLhNq/preview',
        alt: 'Unity Wind Physics Simulation gameplay video',
        durationMs: 59500,
      },
    ],
    roadZ: -120,
    side: 'left',
  },
  {
    id: 'training-simulator',
    title: 'Training Simulator',
    category: 'Third-Person Shooter',
    description:
      'A third-person action shooter built in Unity where the protagonist must save the village by defeating waves of enemies across a series of escalating, level-gated stages—all housed within a single continuous scene.',
    techTags: ['Unity', 'C#', 'Third-Person Shooter', 'Save/Load', 'Enemy AI'],
    image: '/images/training-simulator.jpg',
    roleBadge: 'Solo Developer',
    githubUrl: 'https://github.com/SV-Gdev/TrainingSimulator',
    highlights: [
      'Single-scene level-gated progression (Level 1 → Level 2 → ...) clearing waves of enemies to save the village',
      'Persistent Save/Load system preserving player progress and game state between sessions',
      'Smooth animation blending between locomotion and ranged/explosive combat states',
      'Gun system, throwable grenades, in-game inventory management, and enemy AI encounters',
      'Material-based surface interactions (ice & mud) dynamically affecting player movement and traction',
    ],
    mediaGallery: [
      {
        type: 'image',
        src: '/images/training-simulator.jpg',
        alt: 'Training Simulator third-person action shooter cover view',
        durationMs: 3000,
      },
      {
        type: 'video',
        src: 'https://drive.google.com/file/d/1arD2InhQHKUsjFDD9-nw_rGg5b1gFp4S/preview',
        alt: 'Training Simulator gameplay video',
        durationMs: 129000,
      },
    ],
    roadZ: -164,
    side: 'left',
  },
];

export const achievements: Achievement[] = [
  {
    id: 'ieee-ic3et-2025',
    title: 'IEEE Published Paper (IC3ET 2025)',
    subtitle: 'Real-Time Clinician Sentiment to Steer Adaptive AI in Critical Care Decisions',
    badge: 'IEEE Published — IC3ET 2025',
    doi: '10.1109/IC3ET64196.2025.11467552',
    authors: 'Sunny Pathak · Saurav · Ayush Kumar · Supriya Bhuran · Gargi Phadke',
    affiliation: 'RAIT, D. Y. Patil Deemed to be University, Nerul, Navi Mumbai, India',
    description:
      'Proposed a real-time clinician sentiment framework to steer adaptive AI in critical care decisions. Fine-tuned a BioMed-RoBERTa model on a 200,000-entry dataset to classify clinician trust and skepticism with 99.03% accuracy on hidden test data, validated across a 10,000-trial adaptive simulation.',
    highlights: [
      '99.03% Hidden Test Accuracy',
      'BioMed-RoBERTa (200,000-entry dataset)',
      '10,000-Trial Adaptive AI Simulation',
    ],
    ieeeUrl: 'https://ieeexplore.ieee.org/document/11467552',
    pdfUrl: '/IC3ET3382_IEEE_eXpress.pdf',
    roadZ: -54,
    side: 'right',
  },
  {
    id: 'engine-milestone',
    title: 'Unity & Unreal Gameplay Systems',
    subtitle: '1.5+ Years Unity · 7 Months Unreal Engine',
    badge: 'Core Engineering Milestone',
    description:
      'Built responsive player controllers, enemy AI behavior trees and state machines, interactable UI systems, and persistent JSON save/load pipelines across Unity (C#) and Unreal Engine (C/C++).',
    highlights: [
      'Unity Engine (Advanced)',
      'Unreal Engine (Intermediate)',
      'AI Behavior Trees & State Machines',
    ],
    roadZ: -98,
    side: 'left',
  },
  {
    id: 'hackathon-builder',
    title: 'Rapid Prototyping & Team Delivery',
    subtitle: 'Hackathons, Agile Collaboration & Optimization',
    badge: 'Teamwork Checkpoint',
    description:
      'Experienced in rapid prototyping under hackathon deadlines, Agile/Scrum collaboration with designers and artists, Git version control, and gameplay debugging and optimization.',
    highlights: [
      'Hackathon Rapid Prototyping',
      'Agile / Scrum Workflow',
      'Cross-Team Git Collaboration',
    ],
    roadZ: -142,
    side: 'right',
  },
];

export const skillCategories: SkillCategory[] = [
  {
    icon: '🎮',
    title: 'Game Development',
    skills: [
      'Unity Engine (Advanced)',
      'Unreal Engine (Intermediate)',
      'C# Programming (Proficient)',
      'C/C++ (Intermediate)',
      'Game Physics & Collision Systems',
      'AI Behavior Trees & State Machines',
      'UI/UX Design for Games',
      'Version Control (Git)',
    ],
  },
  {
    icon: '💻',
    title: 'Software Engineering',
    skills: [
      'Python (Proficient)',
      'SQL Databases',
      'Backend Development',
      'Software Architecture',
    ],
  },
  {
    icon: '🔧',
    title: 'Tools & Workflow',
    skills: [
      'Agile/Scrum Methodology',
      'Collaborative Team Development',
      'Rapid Prototyping',
      'Debugging & Optimization',
    ],
  },
];

export const contactInfo: ContactInfo[] = [
  {
    icon: '💼',
    title: 'GitHub',
    description: 'Check out my code repositories, ongoing projects, and contributions',
    linkText: EXTERNAL_LINKS.github,
    href: EXTERNAL_LINKS.github,
  },
  {
    icon: '🔗',
    title: 'LinkedIn',
    description: 'Professional network, career updates, and recommendations',
    linkText: 'linkedin.com/in/saurav-sharma-569097429',
    href: EXTERNAL_LINKS.linkedin,
  },
  {
    icon: '📧',
    title: 'Email',
    description: 'Direct contact for collaborations, job inquiries, and project discussions',
    linkText: EXTERNAL_LINKS.email,
    href: EXTERNAL_LINKS.emailHref || undefined,
    isTodo: true,
  },
];

export const navLinks = [
  { label: 'Home', href: '#home' },
  { label: 'Projects', href: '#projects' },
  { label: 'Research', href: '#research' },
  { label: 'About', href: '#about' },
  { label: 'Contact', href: '#contact' },
];

export const ROAD_END_Z = -192;
