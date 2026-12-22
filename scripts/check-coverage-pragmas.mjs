// Fails when tracked code holds a comment that hides lines from the coverage report (v8, c8 or
// istanbul "ignore"). The 85% minimum is met with tests, never by excluding code (AGENTS.md,
// "Testing"), so no such comment is allowed anywhere.
//
// Usage: pnpm lint:coverage
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const CODE_FILES = /\.(?:[cm]?[jt]sx?)$/;
const IGNORE_COMMENT = /\b(?:v8|c8|istanbul)\s+ignore\b/i;

const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter((file) => CODE_FILES.test(file));

const findings = [];
for (const file of files) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, index) => {
      if (IGNORE_COMMENT.test(line)) findings.push(`${file}:${index + 1}: ${line.trim()}`);
    });
}

if (findings.length > 0) {
  console.error(`Coverage-ignore comments found; cover the code with tests instead:\n${findings.join("\n")}`);
  process.exit(1);
}
console.log(`No coverage-ignore comments in ${files.length} tracked code files.`);
