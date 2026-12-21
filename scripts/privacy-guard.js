#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditStringPrivacy } from '../src/core/privacy-sanitizer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'data', 'dist', 'build', 'coverage']);
const IGNORED_FILES = new Set([
  // These files contain example credentials or paths.
  path.join('tests', 'rumah-kita.test.js'),
  path.join('scripts', 'sync-from-local-windows.ps1')
]);

function walkDirectory(dir, fileList = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDirectory(fullPath, fileList);
    } else if (entry.isFile()) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

const files = walkDirectory(ROOT_DIR).filter((file) => !IGNORED_FILES.has(path.relative(ROOT_DIR, file)));
let totalLeaks = 0;

for (const file of files) {
  const relPath = path.relative(ROOT_DIR, file);

  const content = fs.readFileSync(file, 'utf8');
  const report = auditStringPrivacy(content);
  if (!report.clean) {
    console.error(`Check sensitive patterns in ${relPath}:`, report.findings);
    totalLeaks += report.findings.length;
  }
}

if (totalLeaks > 0) {
  console.error(`\nReview ${totalLeaks} possible sensitive patterns.`);
  process.exit(1);
} else {
  console.log(`No matching patterns in ${files.length} files.`);
}
