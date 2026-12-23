/** Tricorne vu de face, commun au portrait de la carte et au médaillon de la minimap : `R` = rayon de la tête, (cx, cy) = son centre. */
export function paintTricorne(g: CanvasRenderingContext2D, cx: number, cy: number, R: number): void {
  const x = (u: number): number => cx + u * R;
  const y = (v: number): number => cy + v * R;
  g.fillStyle = '#1d1d24';
  g.beginPath();
  g.ellipse(cx, y(-0.86), R * 0.8, R * 0.52, 0, Math.PI, Math.PI * 2);
  g.fill();
  // Bord relevé : deux ailes, pointe au milieu du front, galon doré.
  g.fillStyle = '#2a2a33';
  g.strokeStyle = '#f2c14e';
  g.lineWidth = R * 0.075;
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(x(-1.38), y(-0.86));
  g.quadraticCurveTo(x(-0.7), y(-1.3), x(0), y(-0.92));
  g.quadraticCurveTo(x(0.7), y(-1.3), x(1.38), y(-0.86));
  g.quadraticCurveTo(x(0.75), y(-0.66), x(0), y(-0.46));
  g.quadraticCurveTo(x(-0.75), y(-0.66), x(-1.38), y(-0.86));
  g.closePath();
  g.fill();
  g.stroke();
}

/** Bandeau de sport tricolore vu de face, noué derrière ; mêmes repères que `paintTricorne`. */
export function paintHeadband(g: CanvasRenderingContext2D, cx: number, cy: number, R: number): void {
  const w = R * 0.095;
  g.lineWidth = w * 1.08;
  g.lineCap = 'butt';
  for (const [k, color] of ['#2458b8', '#f6f6f6', '#e23b3b'].entries()) {
    const y = cy - R * 0.6 + k * w;
    g.strokeStyle = color;
    g.beginPath();
    g.moveTo(cx - R * 1.01, y + R * 0.2);
    g.quadraticCurveTo(cx, y - R * 0.16, cx + R * 1.01, y + R * 0.2);
    g.stroke();
  }
}
