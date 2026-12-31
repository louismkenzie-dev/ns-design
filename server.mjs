#!/usr/bin/env node
import { start } from './server/app.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

start({
  port: value('--port') ? Number(value('--port')) : undefined,
  open: !flag('--no-open'),
}).catch((err) => {
  console.error('NS Design could not start:', err.message);
  process.exit(1);
});
