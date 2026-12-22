export interface LetterContent {
  enabled: boolean
  title: string
  greeting: string
  body: string
  invitationDate: string
  invitationLocation: string
  closing?: string
  signature: string
}

export interface MusicContent {
  enabled: boolean
  src?: string
  next?: { src: string; title: string }
  title: string
  loop?: boolean
  volume?: number
}

export interface SoftGateContent {
  enabled: boolean
  pin?: string
}

export interface ExperienceConfig {
  privateBuild: boolean
  letter: LetterContent
  music: MusicContent
  softGate: SoftGateContent
}

export const demoExperience: ExperienceConfig = {
  privateBuild: false,
  letter: {
    enabled: true,
    title: 'A small invitation',
    greeting: 'Dear friend,',
    body: 'There is a little winter world waiting inside this tree. Come wander through the lights, keep a few memories close and stay for one more quiet moment.',
    invitationDate: 'Whenever the first snow arrives',
    invitationLocation: 'Under the midnight tree',
    closing: 'Bring a warm coat and a little time.',
    signature: 'With warmth',
  },
  music: {
    enabled: true,
    src: `${import.meta.env?.BASE_URL ?? '/'}demo/snowfall.mp3`,
    title: 'Midnight snowfall',
    loop: true,
    volume: 0.6,
  },
  softGate: {
    enabled: false,
  },
}

export default demoExperience
