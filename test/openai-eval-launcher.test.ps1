$ErrorActionPreference = 'Stop'
$launcher = Join-Path $PSScriptRoot '../scripts/openai-eval.ps1'
$global:synthetic = 'offline-selected-credential'
$global:activation = 'ENABLE SYNTHETIC OPENAI'
$global:steps = [Collections.Generic.List[string]]::new()
$env:SEWRELAY_OPENAI_API_KEY = 'offline-inherited-credential'

function Get-Content {
  param([switch]$Raw, [string]$LiteralPath)
  $file = Split-Path -Leaf $LiteralPath
  $global:steps.Add($file)
  switch ($file) {
    'app.dpapi' { 'offline-db'; break }
    'openai-key.dpapi' {
      if ($null -eq $global:synthetic) { throw 'Synthetic DPAPI failure' }
      return 'offline-dpapi'
    }
    default { throw 'Unexpected credential path' }
  }
}
function ConvertTo-SecureString {
  param([string]$String)
  $value = if ($String -eq 'offline-dpapi') { $global:synthetic } else { $String }
  $secure = [Security.SecureString]::new()
  foreach ($character in $value.ToCharArray()) { $secure.AppendChar($character) }
  return $secure
}
function Read-Host {
  param($Prompt)
  $global:steps.Add('prompt')
  return $global:activation
}
function npm.cmd {
  $global:steps.Add($args[0])
  if ($args[0] -eq 'run' -and ($env:SEWRELAY_LIVE_AI -ne '0' -or (Test-Path Env:SEWRELAY_OPENAI_API_KEY))) {
    throw 'Build inherited live dispatch or a credential'
  }
  if ($args[0] -eq 'start') {
    'if (process.env.SEWRELAY_OPENAI_API_KEY !== "offline-selected-credential" || process.env.SEWRELAY_LIVE_AI !== "1") process.exit(7)' | & node -
  } else {
    $global:LASTEXITCODE = 0
  }
}
function Check-Launch($expected, [bool]$fails) {
  $global:steps.Clear()
  $failed = $false
  try { & $launcher -Mode Serve } catch { $failed = $true; if (!$fails) { Write-Output $_.Exception.Message } }
  if (($global:steps -join ',') -cne $expected -or $failed -ne $fails -or
      $env:SEWRELAY_OPENAI_API_KEY -cne 'offline-inherited-credential' -or $env:SEWRELAY_LIVE_AI -ne '0') {
    throw "Unexpected launcher steps or state: $($global:steps -join ',')"
  }
}
Check-Launch 'app.dpapi,run,prompt,openai-key.dpapi,start' $false
foreach ($global:synthetic in @('', 'offline credential', $null)) {
  Check-Launch 'app.dpapi,run,prompt,openai-key.dpapi' $true
}
$global:activation = ''
Check-Launch 'app.dpapi,run,prompt' $false
Write-Output 'Launcher inheritance, rejection, cancellation and restoration passed.'
