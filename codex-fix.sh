#!/bin/zsh
export PATH=/opt/homebrew/bin:/usr/local/bin:$HOME/.local/bin:/usr/bin:/bin:/usr/sbin:/sbin
cd ~/work/korttipeli
: > codex-fix.log
for m in gpt-6-sol gpt-5.6-sol gpt-6-astra; do
  echo "=== MODEL $m" >> codex-fix.log
  caffeinate -is codex exec -s workspace-write -C ~/work/korttipeli -m $m -c model_reasoning_effort="high" "$(cat CODEX_FIX_PROMPT.md)" < /dev/null >> codex-fix.log 2>&1
  rc=$?; echo "EXIT $rc" >> codex-fix.log
  tail -20 codex-fix.log | grep -q "not supported" || break
done
launchctl kickstart -k gui/$(id -u)/fi.korttipeli.demo-server
launchctl remove fi.korttipeli.codexfix
