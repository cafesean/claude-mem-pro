---
name: mem-on
description: Activate claude-mem capture + recall for THIS session (opt-in mode). Turns on memory observation and the end-of-session summary, and injects recalled context now. Use when you want this session remembered or handed off.
---

# /mem-on — activate memory for this session

claude-mem runs in **opt-in mode**: sessions start dormant (no capture, no recall) so
isolated or throwaway work costs nothing. This command turns memory **on** for the
current session — from here on, observations are captured, the session is summarized at
the end, and past context is recalled.

`$CLAUDE_PLUGIN_ROOT` is not set in this Bash environment, so resolve the plugin root
into `$CMPRO` first, then activate:

```bash
CMPRO=$(node -e 'const fs=require("fs"),os=require("os"),p=require("path");const cfg=process.env.CLAUDE_CONFIG_DIR||p.join(os.homedir(),".claude");const C=[];if(process.env.CLAUDE_PLUGIN_ROOT)C.push(process.env.CLAUDE_PLUGIN_ROOT);try{for(const k of Object.values(JSON.parse(fs.readFileSync(p.join(cfg,"plugins/known_marketplaces.json"),"utf8")))){const s=(k.source&&k.source.path)||k.installLocation;if(s)C.push(p.join(s,"plugin"),s);}}catch(e){}try{const b=p.join(cfg,"plugins/cache/cafesean/claude-mem-pro");for(const v of fs.readdirSync(b))C.push(p.join(b,v,"plugin"),p.join(b,v));}catch(e){}C.push(p.join(cfg,"plugins/marketplaces/cafesean/plugin"));for(const c of C)if(fs.existsSync(p.join(c,"scripts/worker-service.cjs"))){process.stdout.write(c);break;}')
# bun-runner resolves the bun runtime worker-service.cjs needs (it uses bun:sqlite);
# the piped '{}' satisfies bun-runner's stdin guard — the activation verb ignores stdin.
echo '{}' | node "$CMPRO/scripts/bun-runner.js" "$CMPRO/scripts/worker-service.cjs" activation on --cwd "$PWD"
```

Then:

- Relay the confirmation line to the user.
- If a `--- recalled context ---` block is printed, treat it as this session's memory
  context and briefly tell the user what was recalled.
- If it reports that a session could not be resolved, tell the user to run `/mem-on`
  again once the session has fully started (the SessionStart hook must have run once in
  this directory first).
