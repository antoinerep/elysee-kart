#!/bin/bash
# Publie la branche courante sur main, attend GitHub, puis vérifie que le site sert bien cette version. Sortie : quelques lignes.
# Tout doit être commité avant. En cas d'échec, affiche seulement les tests fautifs.
cd "$(dirname "$0")/.." || exit 1
R=antoinerep/elysee-kart; U=https://antoinerep.github.io/elysee-kart
git config user.email | grep -q noreply || { echo "adresse de commit non anonyme : arrêt"; exit 1; }
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "des changements ne sont pas commités : arrêt"; exit 1; }
git fetch -q; git merge --no-edit origin/main 2>&1 | tail -1
gh run list -R $R --workflow deploy.yml --limit 1 --json status --jq '.[0].status' | grep -q completed || { echo "une publication est déjà en cours : arrêt (la pousser l'annulerait)"; exit 1; }
git push -q origin HEAD:main || exit 1
SHA=$(git rev-parse HEAD); SHORT=${SHA:0:7}; echo "poussé $SHORT"
for i in $(seq 1 75); do
  sleep 8; r=$(gh run list -R $R --workflow deploy.yml --commit "$SHA" --limit 1 --json status,conclusion,databaseId --jq '.[0]|"\(.status) \(.conclusion) \(.databaseId)"')
  case "$r" in
    "completed success"*) break;;
    completed*) echo "échec GitHub"; gh run view "${r##* }" -R $R --log-failed 2>/dev/null | perl -pe 's/\e\[[0-9;]*m//g; s/^.*?Z //' | grep -E "FAIL|AssertionError|error TS" | awk '!v[$0]++' | cut -c1-240 | head -12; exit 1;;
  esac
done
for i in $(seq 1 30); do curl -s "$U/?x=$RANDOM" | grep -oE 'assets/main-[^"]+[.]js' | sort -u | sed "s#^#$U/#" | xargs curl -s | grep -q "$SHORT" && echo "en ligne $SHORT" && exit 0; sleep 6; done
echo "poussé et construit, mais le site n'est pas encore à jour"; exit 1
