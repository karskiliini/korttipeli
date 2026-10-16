#!/bin/zsh
export PATH=/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin
cd ~/work/korttipeli
echo "=== RUN $(date)" >> codex-loop.log
caffeinate -is codex exec -s workspace-write -C ~/work/korttipeli -m gpt-5.6-sol -c model_reasoning_effort="high" "$(cat CODEX_ORCHESTRATOR.md)" < /dev/null >> codex-loop.log 2>&1
echo "EXIT $? $(date)" >> codex-loop.log
# commit outside the sandbox
git add -A && git commit -qm "Codex: $(date +%d.%m.\ %H:%M) ajon muutokset" >> codex-loop.log 2>&1 || true
launchctl kickstart -k gui/$(id -u)/fi.korttipeli.demo-server
# taukoa ajojen välillä; jos IDLE, pidempi tauko
# IDLE-merkintä kirjoitetaan ## Tehty -osioon (ei Seuraavaksi); katso Tehtyn loppu
if awk '/^## Tehty/{f=1;next} /^## /{f=0} f' PROGRESS.md | tail -40 | grep -q "IDLE: ei tehtäviä"; then sleep 1800; else sleep 60; fi
