// The door: how a boxed-in engine asks NS Design to take a picture for it.
//
// Codex runs its commands inside a sandbox that cannot start a browser or the Mac's own web view. So while a Codex
// step is running, NS Design keeps a small folder open inside the brand (".nsd-door"). A picture command run in
// there leaves a note in it, NS Design carries out that one command outside the sandbox, and the answer comes back
// the same way. Only the two picture commands go through, and both refuse any file outside the brand folder.
import fs from 'node:fs';
import path from 'node:path';

export const DOOR = '.nsd-door';
const WAIT_MS = 110000;

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (err) { return err.code !== 'ESRCH'; } };
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Called first thing by a picture command. Returns when there is no door open; otherwise answers and exits. */
export function relay(tool) {
  if (process.env.NSD_DIRECT) return;
  const door = path.join(process.cwd(), DOOR);
  let open;
  try { open = JSON.parse(fs.readFileSync(path.join(door, 'open.json'), 'utf8')); } catch { return; }
  if (!alive(Number(open.pid))) return; // left behind by a copy of the app that is gone
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const ask = path.join(door, `${id}.ask.json`);
  const answer = path.join(door, `${id}.answer.json`);
  fs.writeFileSync(`${ask}.part`, JSON.stringify({ tool, args: process.argv.slice(2) }));
  fs.renameSync(`${ask}.part`, ask);
  const until = Date.now() + WAIT_MS;
  while (Date.now() < until) {
    pause(120);
    let r;
    try { r = JSON.parse(fs.readFileSync(answer, 'utf8')); } catch { continue; }
    try { fs.unlinkSync(answer); } catch { /* the app tidies up */ }
    if (r.stdout) process.stdout.write(r.stdout);
    if (r.stderr) process.stderr.write(r.stderr);
    process.exit(Number(r.code) || 0);
  }
  console.error(`${tool}: NS Design did not answer in time.`);
  process.exit(2);
}

/** Is this path really inside the folder, once links are followed? The file itself does not have to exist yet. */
export function reallyInside(root, target) {
  let at = path.resolve(target);
  while (!fs.existsSync(at) && path.dirname(at) !== at) at = path.dirname(at);
  try {
    const base = fs.realpathSync(root);
    const real = fs.realpathSync(at);
    return real === base || real.startsWith(base + path.sep);
  } catch { return false; }
}
