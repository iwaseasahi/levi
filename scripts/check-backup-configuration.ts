import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const scriptNames = [
  "production-backup.sh",
  "production-restore.sh",
  "production-promote-restore.sh",
  "check-production-backups.sh",
  "rehearse-backup.sh",
];
const scriptPaths = scriptNames.map((name) =>
  path.join(repositoryRoot, "scripts", name),
);

const syntaxCheck = spawnSync("bash", ["-n", ...scriptPaths], {
  encoding: "utf8",
});
if (syntaxCheck.status !== 0) {
  throw new Error(syntaxCheck.stderr || syntaxCheck.stdout);
}

const backupScript = readFileSync(scriptPaths[0]!, "utf8");
assert.match(backupScript, /-aes-256-gcm/);
assert.match(backupScript, /rsa_padding_mode:oaep/);
assert.match(backupScript, /operational" -type f -mmin \+2880 -delete/);
assert.match(backupScript, /hourly" -type f -mmin \+2880 -delete/);
assert.match(backupScript, /weekly" -type f -mmin \+43200 -delete/);
assert.match(backupScript, /daily" -type f -mmin \+43200 -delete/);
assert.match(backupScript, /capacity_limit.*80/);
assert.match(backupScript, /LEVI_COMPOSE_PROJECT_NAME/);

const restoreScript = readFileSync(scriptPaths[1]!, "utf8");
assert.match(restoreScript, /Restored database reconciliation failed/);
assert.match(restoreScript, /invalidate-restored-sessions\.sql/);
assert.match(restoreScript, /restored-session-count\.sql/);
assert.match(restoreScript, /Restored Slide reconciliation failed/);
assert.match(restoreScript, /remaining_sessions.*!= "0"/s);
assert.match(restoreScript, /LEVI_COMPOSE_PROJECT_NAME/);
assert.match(restoreScript, /backup_root_real}\/operational/);
assert.match(restoreScript, /backup_root_real}\/weekly/);
assert.match(restoreScript, /backup_root_real}\/hourly/);
assert.match(restoreScript, /backup_root_real}\/daily/);

const promoteScript = readFileSync(scriptPaths[2]!, "utf8");
assert.match(promoteScript, /approval_reference/);
assert.match(promoteScript, /proved_database.*restore_database/s);
assert.match(promoteScript, /compose stop proxy app/);

const weeklyTimer = readFileSync(
  path.join(
    repositoryRoot,
    "deploy/production/systemd/levi-backup-weekly.timer",
  ),
  "utf8",
);
assert.match(weeklyTimer, /OnCalendar=Mon \*-\*-\* 03:20:00/);
assert.doesNotMatch(weeklyTimer, /OnCalendar=\*-\*-\* 03:20:00/);
for (const retiredUnit of [
  "levi-backup-hourly.service",
  "levi-backup-hourly.timer",
  "levi-backup-daily.service",
  "levi-backup-daily.timer",
]) {
  assert.equal(
    existsSync(
      path.join(repositoryRoot, "deploy/production/systemd", retiredUnit),
    ),
    false,
  );
}

const rehearsalScript = readFileSync(scriptPaths[4]!, "utf8");
assert.match(rehearsalScript, /production-backup\.sh" operational/);
assert.match(rehearsalScript, /production-backup\.sh" weekly/);
assert.match(rehearsalScript, /backup_root}\/weekly/);

const healthScript = readFileSync(scriptPaths[3]!, "utf8");
assert.match(healthScript, /weekly.*-mmin -11520/s);
assert.doesNotMatch(healthScript, /latest_hourly/);

const backupRoot = mkdtempSync(path.join(tmpdir(), "levi-backup-health."));
try {
  const weeklyDirectory = path.join(backupRoot, "weekly");
  const archive = path.join(weeklyDirectory, "fixture.tar.cms");
  mkdirSync(weeklyDirectory);
  writeFileSync(
    path.join(backupRoot, "df"),
    `#!/usr/bin/env bash
printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n'
printf 'fixture 1000 100 900 %s%% /fixture\\n' "$BACKUP_TEST_DISK_USE"
`,
    { mode: 0o755 },
  );
  const checkHealth = (diskUse: string) =>
    spawnSync("bash", [scriptPaths[3]!], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${backupRoot}:${process.env.PATH ?? ""}`,
        LEVI_ALLOW_NON_ROOT_FOR_REHEARSAL: "true",
        LEVI_BACKUP_ROOT: backupRoot,
        LEVI_BACKUP_CAPACITY_PERCENT: "80",
        BACKUP_TEST_DISK_USE: diskUse,
      },
    });

  const missingArchive = checkHealth("10");
  assert.equal(missingArchive.status, 1, missingArchive.stderr);
  assert.match(missingArchive.stderr, /No encrypted weekly Levi backup/);

  writeFileSync(archive, "synthetic archive for the freshness check");
  const stale = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000);
  utimesSync(archive, stale, stale);
  const staleArchive = checkHealth("10");
  assert.equal(staleArchive.status, 1, staleArchive.stderr);
  assert.match(staleArchive.stderr, /No encrypted weekly Levi backup/);

  const current = new Date();
  utimesSync(archive, current, current);
  const withoutRestoreProof = checkHealth("10");
  assert.equal(withoutRestoreProof.status, 0, withoutRestoreProof.stderr);
  assert.match(
    withoutRestoreProof.stdout,
    /Backup health passed: .*capacity_percent=10/,
  );

  const atCapacity = checkHealth("80");
  assert.equal(atCapacity.status, 1, atCapacity.stderr);
  assert.match(atCapacity.stderr, /filesystem usage is 80% \(limit 80%\)/);
} finally {
  rmSync(backupRoot, { recursive: true, force: true });
}

console.log("Backup and restore configuration passed safety invariants.");
