/** Puce de camp dessinée sur un canvas (étiquettes, minimap) : carré arrondi à la couleur du camp, bord et chevron blancs. */
import type { TeamId } from '../core/types';
import { TEAM_COLORS } from '../physics/tuning';

export function drawTeamChip(g: CanvasRenderingContext2D, team: TeamId, x: number, y: number, side: number): void {
  const h = side / 2;
  const b = side * 0.09;
  g.save();
  g.beginPath();
  g.roundRect(x - h, y - h, side, side, side * 0.24);
  g.fillStyle = '#fff';
  g.fill();
  g.beginPath();
  g.roundRect(x - h + b, y - h + b, side - 2 * b, side - 2 * b, side * 0.18);
  g.fillStyle = TEAM_COLORS[team];
  g.fill();
  const s = team === 'gauche' ? -1 : 1;
  g.beginPath();
  g.moveTo(x - s * side * 0.1, y - side * 0.22);
  g.lineTo(x + s * side * 0.13, y);
  g.lineTo(x - s * side * 0.1, y + side * 0.22);
  g.strokeStyle = '#fff';
  g.lineWidth = side * 0.15;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.stroke();
  g.restore();
}
