export interface Project {
  title: string;
  description: string;
  tagline: string;
  tags: string[];
  image: string;
  link?: string;
  repo?: string;
  isOpenSource: boolean;
  wip?: boolean;
  isPrivate?: boolean;
}

export const thumbImage = (image: string) => image.replace('/images/', '/images/thumbs/');
export const screenImage = (image: string) => image.replace('/images/', '/images/screens/');

export const personalProjects: Project[] = [
  {
    title: 'preaim',
    description: 'Browser aim trainer with movement and shooting modeled on Valorant. Scenarios on Valorant-inspired maps for prefiring, crosshair placement and aim, with leaderboards',
    tagline: 'valorant-like aim trainer',
    tags: ['Rust', 'WASM', 'WebGPU', 'axum', 'PostgreSQL', 'JS', 'Docker'],
    image: '/images/preaim.webp',
    link: 'https://preaim.win',
    isOpenSource: false,
  },
  {
    title: 'pureReaction',
    description: 'Minimal web-based tool for measuring reaction time',
    tagline: 'reaction time tester',
    tags: ['Blood', 'WASM', 'JS', 'HTML', 'CSS'],
    image: '/images/purereaction.webp',
    link: 'https://purereaction.kryo.dev/',
    repo: 'https://github.com/kryo1337/purereaction',
    isOpenSource: true,
  },
  {
    title: 'valdog',
    description: 'Windows tray app that detects your live Valorant match and shows the full lobby roster in a web app',
    tagline: 'live valorant lobby viewer',
    tags: ['Go', 'Fyne', 'WebSocket', 'TS', 'React', 'PostgreSQL'],
    image: '/images/valdog.webp',
    link: 'https://valdog.kryo.dev',
    repo: 'https://github.com/kryo1337/valdog',
    isOpenSource: true,
  },
  {
    title: 'infiniteJumps',
    description: 'Web-based movement game that recreates Source engine bhop and surf mechanics',
    tagline: 'source-style bhop & surf movement game',
    tags: ['TS', 'Three.js', 'HTML', 'CSS', 'Firebase'],
    image: '/images/infinitejumps.webp',
    link: 'https://infinitejumps.kryo.dev/',
    repo: 'https://github.com/kryo1337/infinitejumps',
    isOpenSource: true,
  },
  {
    title: 'kurwahub',
    description: 'Matchmaking hub for Valorant with ELO-based ranking, a leaderboard, map veto and player stats. For Polish players only',
    tagline: 'valorant matchmaking hub',
    tags: ['.NET', 'PostgreSQL', 'Redis', 'SignalR', 'React', 'TS', 'Docker'],
    image: '/images/arektly.webp',
    isOpenSource: false,
    wip: true,
  },
  {
    title: 'letsgamba',
    description: 'Real-time multiplayer betting platform with a 3D roulette table and Twitch integration',
    tagline: 'twitch-integrated roulette',
    tags: ['React', 'Three.js', 'TS', '.NET', 'SignalR', 'PostgreSQL', 'Docker'],
    image: '/images/letsgamba.webp',
    link: 'https://letsgamba.tv',
    isOpenSource: false,
    wip: true,
  },
  {
    title: 'YTVOD Pipeline',
    description: 'Automated Valorant VOD pipeline that scrapes pro matches, downloads VODs, processes footage, generates thumbnails, and uploads to YouTube with Telegram notifications',
    tagline: 'automated valorant VODs',
    tags: ['Python', 'OpenCV', 'YouTube API', 'Twitch API', 'SOOP API', 'Telegram API', 'FFmpeg', 'yt-dlp'],
    image: '/images/ytvod.webp',
    link: 'https://www.youtube.com/@ValoBengBeng',
    isOpenSource: false,
  },
  {
    title: 'tracker',
    description: 'Life tracker: daily routine, gym workouts, supplements, habit limits, journal, subscriptions, body weight, with real-time sync and push reminders',
    tagline: 'personal life tracker',
    tags: ['.NET', 'PostgreSQL', 'SignalR', 'Hangfire', 'React', 'TS', 'PWA', 'Docker'],
    image: '/images/tracker.webp',
    isOpenSource: false,
    isPrivate: true,
  },
];
