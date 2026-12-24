import type fr from '../fr/loading';

export default {
  'load.track': 'Loading {name}…',
  'load.mode': 'Loading…',
  'load.failed': 'Download failed. Check your connection. If the game has just been updated, reload it.',
  'load.reload': 'Reload the game',
  'load.close': 'Close',
  'load.waitCity': 'Waiting for a player whose track is still loading…',
  'load.stage.track': 'Building the scenery…',
  'load.stage.race': 'Lining up the drivers…',
  'load.stage.image': 'Final touches…',
} satisfies Record<keyof typeof fr, string>;
