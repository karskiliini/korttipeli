#!/bin/zsh
export PATH=/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin
cd ~/work/korttipeli
C=$(ls -1 $HOME/.local/share/claude/versions/ | sort -V | tail -1)
echo "=== RUN $(date)" >> claude-run.log
caffeinate -is $HOME/.local/share/claude/versions/$C -p "$(cat ORCHESTRATOR_PROMPT.md)" --model opus --permission-mode acceptEdits --allowedTools "Bash,Edit,Write,Read,Task,Glob,Grep" --output-format stream-json --verbose < /dev/null > claude-last.log 2>&1
RC=$?
tail -c 200000 claude-last.log >> claude-run.log
echo "EXIT $RC $(date)" >> claude-run.log
git add -A && git commit -qm "Claude: $(date +%d.%m.\ %H:%M) ajon muutokset" >> claude-run.log 2>&1 || true
launchctl kickstart -k gui/$(id -u)/fi.korttipeli.demo-server
if grep "\"type\":\"result\"" claude-last.log | grep -qiE "usage limit|limit reached|\"is_error\":true.*limit"; then echo "LIMIT $(date)" >> claude-run.log; sleep 3600
elif awk '/^## Seuraavaksi/{f=1;next} /^## /{f=0} f' PROGRESS.md | grep -q "IDLE: ei tehtäviä"; then sleep 1800; else sleep 60; fi
