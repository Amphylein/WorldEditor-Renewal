'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ac=fs.realpathSync(process.argv[2]||'.');if(path.basename(ac).toLowerCase()!=='ac_work-editor-test')throw Error('Use disposable checkout');
const editor=path.join(ac,'metin2_client','Srcs','Client','WorldEditor'),backup=path.join(ac,'amphy-modern-ui-backup');
const manifest=JSON.parse(fs.readFileSync(path.join(backup,'manifest.json'),'utf8'));
for(const m of manifest){if(path.isAbsolute(m.p)||m.p.split(/[\\/]/).includes('..'))throw Error('Invalid manifest');const p=path.join(editor,m.p);if(crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')!==m.sha)throw Error('Changed after install: '+p);if(m.exists&&!fs.existsSync(path.join(backup,m.p)))throw Error('Missing backup');}
for(const m of manifest){const p=path.join(editor,m.p);if(m.exists)fs.copyFileSync(path.join(backup,m.p),p);else fs.unlinkSync(p);}
fs.renameSync(backup,backup+'-restored-'+Date.now());console.log('Legacy source restored. Rebuild before use.');
