import type { ExperienceConfig } from '../src/content/experience'

export default {
  privateBuild: true,
  softGate: { enabled: false },
  music: { enabled: false, title: 'Your track', loop: true, volume: .45 },
  letter: {
    enabled: true,
    title: 'A winter invitation',
    greeting: 'Dear friend,',
    body: 'This sample letter is yours to replace. Add the memory you want to share and a few lines about your plans.',
    invitationDate: 'Add a date and time',
    invitationLocation: 'Add a meeting place',
    closing: 'Until then,',
    signature: 'Your name',
  },
} satisfies ExperienceConfig
