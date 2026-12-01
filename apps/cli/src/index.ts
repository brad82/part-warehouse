import path from "node:path";
import { parseArgs } from "node:util";
import { runBoxLabels } from "./commands/boxLabels.js";
import { runImport } from "./commands/import.js";
import { config, resolveDbPath } from "./config.js";

const usage = `Usage: parts-warehouse <command> [options]

Commands:
  import --csv <path>
            Import a parts CSV into the database (re-runnable). Extra columns
            are matched to attributes by key or label; "Part type" sets the type.
            --csv <path>  CSV file (required)
            --project <slug>  Project in ${config.dataDir} (default: the
                          one active in the app)
            --db <path>   SQLite file; overrides --project

  box-labels [codes…]
            PDF of box labels, one per sub-assembly (A01…), on the bag
            label's DYMO 30857 badge. Print with
            lp -d <printer> -o media=w167h288 <file>.
            --all           Every sub-assembly
            --out <path>    PDF file (default: box-labels.pdf)
            --project <slug> / --db <path>  As for import`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    csv: { type: "string" },
    db: { type: "string" },
    project: { type: "string" },
    out: { type: "string" },
    all: { type: "boolean", default: false },
    help: { type: "boolean", short: "h" },
  },
});

const [command, ...args] = positionals;
let dbPath = "";
try {
  dbPath = resolveDbPath(values);
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
if (values.help) {
  console.log(usage);
} else if (command === "import") {
  if (!values.csv) {
    console.error(`import needs --csv <path>\n\n${usage}`);
    process.exit(1);
  }
  // npm runs scripts from apps/cli; resolve against where it was invoked.
  runImport({
    csvPath: path.resolve(process.env.INIT_CWD ?? process.cwd(), values.csv),
    dbPath,
  });
} else if (command === "box-labels") {
  await runBoxLabels({
    dbPath,
    codes: args,
    all: values.all,
    // npm runs scripts from apps/cli; resolve against where it was invoked.
    outPath: path.resolve(
      process.env.INIT_CWD ?? process.cwd(),
      values.out ?? "box-labels.pdf",
    ),
  }).catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  });
} else {
  console.error(command ? `Unknown command "${command}"\n\n${usage}` : usage);
  process.exitCode = 1;
}
