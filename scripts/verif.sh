#!/bin/bash
# Vérification courte : types, compilation et tests CONCERNÉS, en parallèle. N'affiche que le verdict et les échecs.
#   scripts/verif.sh                    tests déduits des fichiers modifiés depuis origin/main (ou $BASE)
#   scripts/verif.sh trump i18n         tests unitaires dont le nom contient ces mots
#   scripts/verif.sh trump --e2e mobile ajoute les tests navigateur dont le nom contient « mobile »
#   scripts/verif.sh --liste            montre les tests déduits, sans rien lancer
# Journaux complets : dossier affiché à la fin en cas d'échec.
cd "$(dirname "$0")/.." || exit 1
units=(); e2e=(); mode=u; liste=0
for a in "$@"; do case "$a" in --e2e) mode=e;; --liste) liste=1;; *) if [ $mode = e ]; then e2e+=("$a"); else units+=("$a"); fi;; esac; done
if [ ${#units[@]} = 0 ]; then
  while read -r f; do
    b=$(basename "$f" .ts)
    case "$f" in
      tests/unit/*.test.ts) units+=("${b%.test}");;
      src/core/types.ts|src/physics/tuning.ts|src/main.ts|src/i18n/index.ts) ;; # touchent tout : nommer les tests à la main
      src/i18n/*) units+=(i18n);;
      src/track/props/*/*) units+=("track-$(echo "$f" | cut -d/ -f4)");; # la ville, pas les autres circuits
      src/track/cities/*) units+=("track-$b");;
      src/*.ts) while read -r t; do [ -n "$t" ] && units+=("$(basename "$t" .test.ts)"); done < <(grep -lE "/$b'" tests/unit/*.test.ts 2>/dev/null | head -6);;
    esac
  done < <({ git diff --name-only "${BASE:-origin/main}" --; git ls-files -o --exclude-standard; } | sort -u)
  units=($(printf '%s\n' "${units[@]}" | sort -u))
fi
echo "tests : ${units[*]:-aucun}${e2e:+ | navigateur : ${e2e[*]}}"
[ $liste = 1 ] && exit 0
D=$(mktemp -d "${TMPDIR:-/tmp}/verif.XXXXXX"); clean() { sed 's/\x1b\[[0-9;]*m//g' "$1"; }
npx tsc --noEmit > "$D/tsc" 2>&1 & T=$!
npx vite build > "$D/build" 2>&1 & B=$!
files=(); for u in "${units[@]}"; do for f in tests/unit/*"$u"*.test.ts; do [ -f "$f" ] && files+=("$f"); done; done
U=; [ ${#units[@]} -gt 0 ] && { npx vitest run "${files[@]:-aucun-fichier}" --maxWorkers "${WORKERS:-2}" --testTimeout 200000 > "$D/unit" 2>&1 & U=$!; }
ko=0
wait $T && echo "types : ok" || { ko=1; echo "types : ÉCHEC"; head -5 "$D/tsc"; }
wait $B && echo "compilation : ok" || { ko=1; echo "compilation : ÉCHEC"; clean "$D/build" | grep -iE "error" | head -5; }
if [ -n "$U" ]; then wait $U || ko=1; clean "$D/unit" | grep -E "^ *FAIL|AssertionError|^ *Tests |Error:|No test files" | awk '!v[$0]++' | cut -c1-240 | head -20; fi
if [ ${#e2e[@]} -gt 0 ] && [ $ko = 0 ]; then
  C=playwright.config.ts; [ -f pw.tmp.config.ts ] && C=pw.tmp.config.ts
  npx playwright test -c $C "${e2e[@]/#/e2e/}" --workers 1 --reporter=line > "$D/e2e" 2>&1 || ko=1
  clean "$D/e2e" | grep -E "^ +[0-9]+\) |Error:|[0-9]+ (passed|failed|flaky)" | awk '!v[$0]++' | cut -c1-240 | tail -12
fi
[ $ko = 0 ] && { rm -r "$D"; echo "VERDICT : ok"; } || echo "VERDICT : ÉCHEC (journaux : $D)"
exit $ko
