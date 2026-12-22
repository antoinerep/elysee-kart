/**
 * Filtrage des ombres moins coûteux, à rendu équivalent. three r187 lit la carte 5 fois par pixel sur un disque tourné
 * par pixel, avec un sinus et un cosinus par lecture. Ici : une seule rotation, et les 3 lectures les plus écartées
 * d'abord. Si elles s'accordent (tout éclairé ou tout à l'ombre, presque tous les pixels), les 2 lectures du centre
 * n'y changeraient rien de visible et ne sont pas faites.
 * À installer avant la 1re compilation ; sans effet si three change ce code.
 */
import * as THREE from 'three';

const GOLDEN = 2.399963229728653;
/** Points du disque de Vogel (5 lectures), identiques à ceux de three pour une rotation nulle. */
export const DISK: readonly (readonly [number, number])[] = [0, 1, 2, 3, 4].map((i) => {
  const r = Math.sqrt((i + 0.5) / 5);
  return [Math.cos(i * GOLDEN) * r, Math.sin(i * GOLDEN) * r] as const;
});

/** Remplace le calcul de three dans `chunk` ; renvoie null si le code attendu n'y est pas. */
export function cheaperPcf(chunk: string): string | null {
  const start = chunk.indexOf('shadow = (\n', chunk.indexOf('float getShadow( sampler2DShadow'));
  const end = chunk.indexOf(') * 0.2;', start);
  if (start < 0 || end < 0 || chunk.slice(start, end).split('vogelDiskSample').length !== 6) return null;
  const tap = (i: number): string => `texture( shadowMap, vec3( shadowCoord.xy + rot * vec2( ${DISK[i][0].toFixed(6)}, ${DISK[i][1].toFixed(6)} ), shadowCoord.z ) )`;
  return (
    chunk.slice(0, start) +
    `float sp = sin( phi ), cp = cos( phi );
				mat2 rot = mat2( cp * radius.x, sp * radius.y, - sp * radius.x, cp * radius.y );
				shadow = ${tap(2)} + ${tap(3)} + ${tap(4)};
				if ( shadow > 0.001 && shadow < 2.999 ) shadow = ( shadow + ${tap(0)} + ${tap(1)} ) * 0.2;
				else shadow *= 0.333333;` +
    chunk.slice(end + ') * 0.2;'.length)
  );
}

export function installCheaperShadows(): boolean {
  const next = cheaperPcf(THREE.ShaderChunk.shadowmap_pars_fragment);
  if (next === null) return false;
  (THREE.ShaderChunk as Record<string, string>).shadowmap_pars_fragment = next;
  return true;
}
