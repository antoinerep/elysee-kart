/** Circuit à montrer quand le mode en grise certains : `sel` s’il convient, sinon le premier disponible qui convient. */
export function fitTrackIndex(tracks: readonly { readonly id: string; readonly available: boolean }[], sel: number, unfit: (id: string) => boolean): number {
  const id = tracks[sel]?.id;
  if (id === undefined || !unfit(id)) return sel;
  const next = tracks.findIndex((t) => t.available && !unfit(t.id));
  return next >= 0 ? next : sel;
}
