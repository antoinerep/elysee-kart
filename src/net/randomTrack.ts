/** Circuit tiré au hasard à la création d'un salon (l'hôte peut le changer) : jamais le circuit d'essai s'il y a mieux. */
export function randomTrackId(tracks: readonly { id: string; available: boolean }[], rnd: () => number = Math.random): string {
  const open = tracks.filter((t) => t.available);
  const pool = open.filter((t) => t.id !== 'test');
  const from = pool.length ? pool : open;
  return from[Math.min(from.length - 1, Math.floor(rnd() * from.length))]?.id ?? 'test';
}
