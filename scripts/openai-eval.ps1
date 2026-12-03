param(
  [Parameter(Mandatory)][ValidateSet('Migrate','Serve','Run','ControlledRetest','SingleCaseRetest')] [string]$Mode,
  [string]$QuoteManifest
)
$ErrorActionPreference='Stop'
Set-Location -LiteralPath (Join-Path $PSScriptRoot '..')
$evalRoot=Join-Path $env:LOCALAPPDATA 'SewRelay/groq-eval-20261201'
$psql='C:/dev/sewrelay-tools/postgresql/pgsql/bin/psql.exe'
function Read-EvalCredential($name) {
  $encrypted=(Get-Content -Raw -LiteralPath (Join-Path $evalRoot "$name.dpapi")).Trim()
  [Net.NetworkCredential]::new('',(ConvertTo-SecureString $encrypted)).Password
}
if ($Mode -eq 'Migrate') {
  $priorPassword=$env:PGPASSWORD
  $priorOptions=$env:PGOPTIONS
  $priorHostAddress=$env:PGHOSTADDR
  $env:PGPASSWORD=Read-EvalCredential 'db-owner'
  $env:PGOPTIONS=''
  $env:PGHOSTADDR='127.0.0.1'
  $connection=@('-X','-w','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','55496','-U','sewrelay_eval_owner','-d','sewrelay_groq_evaluation')
  function Read-MigrationState {
    $state=& $psql @connection -At -c "SELECT current_database(), current_user, inet_server_port(), (to_regprocedure('sewrelay.reserve_openai_call(integer,text,integer)') IS NOT NULL)::int, (EXISTS (SELECT FROM information_schema.columns WHERE table_schema='sewrelay' AND table_name='ai_call_reservations' AND column_name='openai_luna'))::int"
    if ($LASTEXITCODE -ne 0 -or $state -notmatch '^sewrelay_groq_evaluation\|sewrelay_eval_owner\|55496\|[01]\|[01]$') {
      throw 'Evaluation database identity or migrations cannot be verified.'
    }
    $state.Split('|')
  }
  try {
    $state=Read-MigrationState
    if ($state[3] -eq '0' -and $state[4] -eq '1') { throw 'Unexpected migration state.' }
    $base=& $psql @connection -At -c "SELECT count(*) FROM public.eval_migrations WHERE filename ~ '^(00[1-9]|01[0-8])_'"
    if ($LASTEXITCODE -ne 0 -or $base -ne '18') { throw 'The isolated migrations 001–018 receipt is incomplete.' }
    foreach ($entry in @(@{Index=3;File='019_openai_extraction.sql'},@{Index=4;File='020_openai_luna.sql'})) {
      $file=$entry.File
      $path=Join-Path 'db/migrations' $file
      $hash=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
      $receipt=& $psql @connection -At -c "SELECT sha256 FROM public.eval_migrations WHERE filename='$file'"
      if ($LASTEXITCODE -ne 0) { throw 'Could not verify migration receipt.' }
      if ($receipt -and ($receipt -ne $hash -or $state[$entry.Index] -ne '1')) { throw "The receipt and schema disagree for $file." }
      if ($state[$entry.Index] -eq '1') {
        Write-Host "$file already present in the schema."
        if (!$receipt) { Write-Host 'No checksum receipt exists for this earlier application.' }
        continue
      }
      & $psql @connection -q -f $path
      if ($LASTEXITCODE -ne 0) { throw "Migration failed: $file" }
      $state=Read-MigrationState
      if ($state[$entry.Index] -ne '1') { throw "Could not verify applied migration: $file" }
      & $psql @connection -q -c "INSERT INTO public.eval_migrations(filename,sha256) VALUES ('$file','$hash')"
      if ($LASTEXITCODE -ne 0) { throw "Migration applied, but receipt failed for $file. Do not replay it." }
      Write-Host "Applied and verified $file."
    }
    Write-Host 'Evaluation schema verified through 020. Existing ledger and trial data retained.'
  } finally {
    $env:PGPASSWORD=$priorPassword
    $env:PGOPTIONS=$priorOptions
    $env:PGHOSTADDR=$priorHostAddress
  }
  return
}
if ($Mode -eq 'Serve') {
  $priorDatabase=$env:SEWRELAY_DATABASE_URL
  $priorKey=$env:SEWRELAY_OPENAI_API_KEY
  $appPassword=[Uri]::EscapeDataString((Read-EvalCredential 'app'))
  $env:SEWRELAY_DATABASE_URL="postgresql://sewrelay_eval_app:${appPassword}@127.0.0.1:55496/sewrelay_groq_evaluation"
  Remove-Variable appPassword
  try {
    $env:SEWRELAY_LIVE_AI='0'
    Remove-Item Env:SEWRELAY_OPENAI_API_KEY -ErrorAction SilentlyContinue
    $env:SEWRELAY_LIVE_AI_PROVIDER='openai'
    $env:SEWRELAY_LIVE_AI_OWNER='ccc194a1-86da-4c77-b761-675ff2d1ef22'
    $env:SEWRELAY_LIVE_AI_DAILY_CAP='40'
    npm.cmd run build
    if ($LASTEXITCODE) { throw 'Build failed.' }
    if ((Read-Host 'Type ENABLE SYNTHETIC OPENAI after confirming project access, existing credit and auto-recharge off') -cne 'ENABLE SYNTHETIC OPENAI') { return }
    $secureKey=$null
    try {
      $keyFile=Join-Path $env:LOCALAPPDATA 'SewRelay/openai-key.dpapi'
      $secureKey=ConvertTo-SecureString (Get-Content -Raw -LiteralPath $keyFile).Trim()
      $selectedKey=[Net.NetworkCredential]::new('', $secureKey).Password
      if (!$selectedKey -or $selectedKey -match '\s') { throw 'Invalid credential format.' }
      $env:SEWRELAY_OPENAI_API_KEY=$selectedKey
    } catch {
      throw 'Cannot load a nonempty, whitespace-free OpenAI credential from the private DPAPI file.'
    } finally {
      Remove-Variable selectedKey -ErrorAction SilentlyContinue
      if ($null -ne $secureKey) { $secureKey.Dispose() }
    }
    $env:SEWRELAY_LIVE_AI='1'
    npm.cmd start -- --port 3018
    if ($LASTEXITCODE) { throw 'Evaluation server exited unsuccessfully.' }
  } finally {
    $env:SEWRELAY_LIVE_AI='0'
    $env:SEWRELAY_DATABASE_URL=$priorDatabase
    $env:SEWRELAY_OPENAI_API_KEY=$priorKey
  }
  return
}

if ([Console]::IsInputRedirected) { throw 'Evaluation requires an interactive owner terminal.' }
$priorManifest=$env:SEWRELAY_EVAL_CONTROLLED_QUOTES
$runnerArgs=@()
if ($Mode -in 'ControlledRetest','SingleCaseRetest') {
  if (!$QuoteManifest) { throw 'Provide the private quotation ID manifest for this retest mode.' }
  $env:SEWRELAY_EVAL_CONTROLLED_QUOTES=(Resolve-Path -LiteralPath $QuoteManifest).Path
  $runnerArgs=@('--controlled-retest')
  if ($Mode -eq 'SingleCaseRetest') { $runnerArgs=@('--single-case-retest') }
}
try {
  $env:SEWRELAY_EVAL_OWNER_PASSWORD=Read-EvalCredential 'owner-login'
  $env:SEWRELAY_EVAL_JUDGE_PASSWORD=Read-EvalCredential 'judge-login'
  $env:SEWRELAY_EVAL_DB_PASSWORD=Read-EvalCredential 'db-owner'
  node.exe scripts/openai-eval.mjs @runnerArgs
  if ($LASTEXITCODE) { throw 'Evaluation stopped. See the terminal and local report.' }
} finally {
  $env:SEWRELAY_EVAL_CONTROLLED_QUOTES=$priorManifest
  Remove-Item Env:SEWRELAY_EVAL_OWNER_PASSWORD,Env:SEWRELAY_EVAL_JUDGE_PASSWORD,Env:SEWRELAY_EVAL_DB_PASSWORD -ErrorAction SilentlyContinue
}
