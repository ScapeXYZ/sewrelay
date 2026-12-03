param(
  [ValidateSet('Prepare', 'Inspect401', 'Settle401', 'FreshNigerian')] [string]$Mode = 'Prepare',
  [int]$VerifiedChargeMicrousd = -1
)
$ErrorActionPreference = 'Stop'
if ($Mode -eq 'Settle401') {
  if ($VerifiedChargeMicrousd -lt 0 -or $VerifiedChargeMicrousd -gt 292130) {
    throw 'Supply the verified charge for this exact request in whole microdollars.'
  }
  if ((Read-Host "After verifying the exact request charge, type SETTLE $VerifiedChargeMicrousd") -cne "SETTLE $VerifiedChargeMicrousd") {
    throw 'Settlement was not authorized.'
  }
}
Push-Location -LiteralPath (Join-Path $PSScriptRoot '..')
$evalRoot = Join-Path $env:LOCALAPPDATA 'SewRelay/groq-eval-20261201'
$names = @{ DB_OWNER = 'db-owner' }
if ($Mode -ne 'Inspect401') { $names.DB_APP = 'app' }
if ($Mode -in 'Prepare', 'FreshNigerian') { $names.SYNTHETIC_OWNER = 'owner-login' }
$previous = @{}
try {
  foreach ($entry in $names.GetEnumerator()) {
    $variable = "SEWRELAY_PREP_$($entry.Key)"
    $previous[$variable] = [Environment]::GetEnvironmentVariable($variable, 'Process')
    try {
      $file = Join-Path $evalRoot ($entry.Value + '.dpapi')
      $encrypted = (Get-Content -Raw -LiteralPath $file).Trim()
      $secure = ConvertTo-SecureString $encrypted
      [Environment]::SetEnvironmentVariable($variable, [Net.NetworkCredential]::new('', $secure).Password, 'Process')
    } catch {
      throw "Cannot load $($entry.Value).dpapi. Run as the Windows user who created it and restore the original file to its existing path if missing."
    }
  }
  node --experimental-strip-types scripts/prepare-openai-controlled-retest.mjs $Mode $VerifiedChargeMicrousd
  if ($LASTEXITCODE -ne 0) { throw 'Controlled retest preparation is blocked. See the status above.' }
} finally {
  foreach ($variable in $previous.Keys) {
    [Environment]::SetEnvironmentVariable($variable, $previous[$variable], 'Process')
  }
  Pop-Location
}
