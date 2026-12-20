import { it } from 'vitest';
import { createTrack } from '../../src/track/cities/berlin';
it('p', () => { const t = createTrack(); const sc = t.shortcuts![0];
process.stdout.write(`\nL ${t.length} entry ${(sc.entryT*t.length).toFixed(1)} ${sc.entry.x.toFixed(1)} exit ${(sc.exitT*t.length).toFixed(1)} ${sc.exit.x.toFixed(1)} cps ${(t.checkpoints??[]).map(c=>(c*t.length).toFixed(0)).join(',')}\n`); });
