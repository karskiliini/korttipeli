#!/bin/zsh
cd ~/work/korttipeli
exec caffeinate -is /Users/marski/.local/share/claude/versions/2.1.296 -p "$(cat ORCHESTRATOR_PROMPT.md)" --model opus --permission-mode acceptEdits --allowedTools "Bash,Edit,Write,Read,Task,Glob,Grep" --output-format stream-json --verbose
