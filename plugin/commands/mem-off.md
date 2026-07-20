---
name: mem-off
description: Deactivate claude-mem capture for THIS session — return it to dormant (no observation, no end-of-session summary). Use when you turned memory on but no longer want this session recorded.
---

# /mem-off — deactivate memory for this session

Return the current session to **dormant**: stop capturing observations and skip the
end-of-session summary. Already-recorded memory is kept; this only stops further capture
for this session.

`$CLAUDE_PLUGIN_ROOT` is not set in this Bash environment, so resolve the plugin root
into `$CMPRO` first, then deactivate:

```bash
CMPRO=$(node -e 'const fs=require("fs"),os=require("os"),p=require("path");const cfg=process.env.CLAUDE_CONFIG_DIR||p.join(os.homedir(),".claude");const C=[];if(process.env.CLAUDE_PLUGIN_ROOT)C.push(process.env.CLAUDE_PLUGIN_ROOT);try{for(const k of Object.values(JSON.parse(fs.readFileSync(p.join(cfg,"plugins/known_marketplaces.json"),"utf8")))){const s=(k.source&&k.source.path)||k.installLocation;if(s)C.push(p.join(s,"plugin"),s);}}catch(e){}try{const b=p.join(cfg,"plugins/cache/cafesean/claude-mem-pro");for(const v of fs.readdirSync(b))C.push(p.join(b,v,"plugin"),p.join(b,v));}catch(e){}C.push(p.join(cfg,"plugins/marketplaces/cafesean/plugin"));for(const c of C)if(fs.existsSync(p.join(c,"scripts/worker-service.cjs"))){process.stdout.write(c);break;}')
# bun-runner resolves the bun runtime worker-service.cjs needs (it uses bun:sqlite);
# the piped '{}' satisfies bun-runner's stdin guard — the activation verb ignores stdin.
echo '{}' | node "$CMPRO/scripts/bun-runner.js" "$CMPRO/scripts/worker-service.cjs" activation off --cwd "$PWD"
```

Relay the confirmation to the user.
