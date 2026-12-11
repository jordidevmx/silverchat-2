import { runCli } from "./review/watcher.ts";

const code = await runCli(process.argv.slice(2));
process.exit(code);
