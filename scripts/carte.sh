#!/bin/bash
# Où est quoi, sans ouvrir de gros fichiers : scripts/carte.sh <mot> [mot…]
# Fichiers de src/ (lignes, rôle) et chapitres de DESIGN.md (plage de lignes à lire avec sed -n 'a,bp').
cd "$(dirname "$0")/.." || exit 1
[ $# = 0 ] && { sed -n 2,3p "$0"; for d in src/*/; do echo "$d $(find "$d" -name '*.ts' | wc -l | tr -d ' ') fichiers"; done; exit; }
m=$(IFS='|'; echo "$*")
echo "== src"; find src -name '*.ts' | sort | while read -r f; do
  r=$(head -6 "$f" | grep -m1 -E '^ ?(/\*\*|\*|//) *[^ /*]' | sed -E 's#^ ?(/\*\*|\*|//) *##;s# *\*/$##' | cut -c1-110)
  echo "$f $(wc -l < "$f" | tr -d ' ')l $r"; done | grep -iE "$m" | head -25
echo "== DESIGN.md"; awk -v n="$(wc -l < DESIGN.md)" '/^#+ /{if(t)print s"-"NR-1" "t; s=NR; t=$0} END{print s"-"n" "t}' DESIGN.md | grep -iE "$m" | cut -c1-140 | head -12
echo "== tests"; ls tests/unit tests/e2e | grep -iE "$m" | tr '\n' ' ' | cut -c1-600; echo
