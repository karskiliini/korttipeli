#!/bin/zsh
export PATH=/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin
cd ~/work/korttipeli
while launchctl list | grep -q fi.korttipeli.codexfix; do sleep 30; done
P="Korjaa seuraavat korttipeliprojektissa (engine/, server/, web/, ios/). Lue ensin SPEC.md §10, rules/paskahousu.md ja PROGRESS.md:n viimeiset käyttäjän merkinnät. Toteuta web- ja iOS-UI:hin, lisää testit mahdollisuuksien mukaan, aja testit ja committaa jokainen korjaus erikseen. Lopuksi lisää PROGRESS.md:hen lyhyt merkintä 'Codex-jono 15.10.' ja committaa se.

$(cat CODEX_QUEUE.md)"
echo "=== QUEUE START $(date)" > codex-queue.log
caffeinate -is codex exec -s workspace-write -C ~/work/korttipeli -m gpt-5.6-sol -c model_reasoning_effort="high" "$P" < /dev/null >> codex-queue.log 2>&1
echo "EXIT $?" >> codex-queue.log
launchctl kickstart -k gui/$(id -u)/fi.korttipeli.demo-server
launchctl remove fi.korttipeli.codexqueue
