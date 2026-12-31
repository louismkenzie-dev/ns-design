// Making the NS Design method available in every Claude Code and Codex session on this computer.
import fs from 'node:fs';
import path from 'node:path';
import { APP_DIR, PACK_DIR, CACHE_DIR, HOME, VERSION } from './config.mjs';

const TARGETS = [
  { key: 'claude', label: 'Claude', dir: path.join(HOME, '.claude', 'skills', 'ns-design') },
  { key: 'codex', label: 'Codex', dir: path.join(HOME, '.agents', 'skills', 'ns-design') },
];

const listDirs = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() || d.isSymbolicLink()).map((d) => d.name).sort(); } catch { return []; } };

export function skillsStatus() {
  const targets = TARGETS.map((t) => {
    let version = null;
    try { version = JSON.parse(fs.readFileSync(path.join(t.dir, '.ns-design.json'), 'utf8')).version; } catch { /* not installed */ }
    return { key: t.key, label: t.label, dir: t.dir, installed: !!version, version, current: version === VERSION };
  });
  return {
    targets,
    others: {
      claude: listDirs(path.join(HOME, '.claude', 'skills')).filter((n) => n !== 'ns-design'),
      codex: listDirs(path.join(HOME, '.agents', 'skills')).filter((n) => n !== 'ns-design'),
    },
  };
}

function writeSkill(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const skill = fs.readFileSync(path.join(PACK_DIR, 'skill', 'SKILL.md'), 'utf8').replaceAll('{{NS_DESIGN_HOME}}', APP_DIR);
  fs.writeFileSync(path.join(dir, 'SKILL.md'), skill);
  fs.cpSync(path.join(PACK_DIR, 'method'), path.join(dir, 'method'), { recursive: true });
  fs.cpSync(path.join(PACK_DIR, 'prompts'), path.join(dir, 'prompts'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.ns-design.json'), JSON.stringify({ version: VERSION, installedAt: Date.now(), from: APP_DIR }, null, 2));
}

export function installSkills() {
  for (const t of TARGETS) writeSkill(t.dir);
  return skillsStatus();
}

/** Removing never deletes: the folders are moved into NS Design's own cache. */
export function removeSkills() {
  const trash = path.join(CACHE_DIR, 'removed-skills');
  fs.mkdirSync(trash, { recursive: true });
  for (const t of TARGETS) {
    if (fs.existsSync(path.join(t.dir, '.ns-design.json'))) fs.renameSync(t.dir, path.join(trash, `${t.key}-${Date.now()}`));
  }
  return skillsStatus();
}
