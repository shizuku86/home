param([string]$Email = 'home@shizuku86.com')

$ErrorActionPreference = 'Stop'
if ($Email -notmatch '^[^@\s]+@[^@\s]+\.[^@\s]+$') { throw 'Specify a valid email address.' }

$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$apiDirectory = (Resolve-Path (Join-Path $repositoryRoot 'apps/api')).Path
$backupDirectory = Join-Path $repositoryRoot 'recovery-backups'
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupPath = Join-Path $backupDirectory "before-passkey-recovery-$timestamp.sql"
$escapedEmail = $Email.Replace("'", "''")

New-Item -ItemType Directory -Force -Path $backupDirectory | Out-Null
Push-Location $apiDirectory
try {
  Write-Host 'Checking the account and registered passkey count.'
  pnpm exec wrangler d1 execute DB --remote --command "SELECT u.email, COUNT(p.id) AS passkey_count FROM user u LEFT JOIN passkey p ON p.user_id = u.id WHERE lower(u.email) = lower('$escapedEmail') GROUP BY u.id, u.email"
  if ($LASTEXITCODE -ne 0) { throw 'Unable to inspect the account.' }

  Write-Host "Exporting D1 to $backupPath."
  pnpm exec wrangler d1 export DB --remote --output $backupPath
  if ($LASTEXITCODE -ne 0) { throw 'Backup failed. Recovery has been stopped.' }

  $confirmationText = "REMOVE PASSKEYS $Email"
  Write-Warning 'This operation deletes every passkey for the account.'
  Write-Host "Enter this text exactly to continue: $confirmationText"
  $confirmation = Read-Host
  if ($confirmation -cne $confirmationText) {
    Write-Host 'Confirmation did not match. No data was changed.'
    exit 1
  }

  pnpm exec wrangler d1 execute DB --remote --command "DELETE FROM passkey WHERE user_id IN (SELECT id FROM user WHERE lower(email) = lower('$escapedEmail'))"
  if ($LASTEXITCODE -ne 0) { throw 'Unable to remove the passkeys.' }

  Write-Host 'Passkeys removed. Sign in with the password and register new passkeys.'
  Write-Host "Backup created before recovery: $backupPath"
}
finally { Pop-Location }
