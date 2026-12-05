$ErrorActionPreference = 'Stop'
$root = Join-Path ([IO.Path]::GetTempPath()) ('sewrelay-alchemy-input-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$copy = Join-Path $root 'invoke-alchemy-read-only.ps1'
$child = Join-Path $root 'alchemy-read-only.mjs'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'invoke-alchemy-read-only.ps1') -Destination $copy
@'
const chunks=[];
for await(const chunk of process.stdin) chunks.push(chunk);
const credential=Buffer.concat(chunks).toString('utf8');
if(credential!=='synthetic-Paste_42'||process.argv.some(item=>item.includes(credential))||
  Object.values(process.env).some(item=>item.includes(credential))||
  !process.argv.includes('--credential-stdin')) process.exit(7);
console.log('Private input bytes verified.');
'@ | Set-Content -Encoding ascii -LiteralPath $child
. $copy
$secure = ConvertTo-SecureString 'synthetic-Paste_42' -AsPlainText -Force
try {
  $output = Invoke-AlchemyReadOnly -Credential $secure
  if (($output -join "`n") -cne 'Private input bytes verified.' -or
      ($output -join "`n").Contains('synthetic-Paste_42')) {
    throw 'Private input test failed.'
  }
  Write-Output 'PASS: secure input reached the stub child only through stdin.'
  foreach ($invalid in @('', 'synthetic-Paste_42 ', "synthetic`nPaste")) {
    $candidate = [Security.SecureString]::new()
    foreach ($character in $invalid.ToCharArray()) { $candidate.AppendChar($character) }
    try {
      try {
        Invoke-AlchemyReadOnly -Credential $candidate
        throw 'Invalid input did not stop.'
      } catch {
        if ($_.Exception.Message -cne 'alchemy-credential-required') { throw }
      }
    } finally { $candidate.Dispose() }
  }
  Write-Output 'PASS: empty, spaced and multiline credentials rejected before child startup.'
} finally {
  $secure.Dispose()
  Remove-Item -LiteralPath $copy,$child
  Remove-Item -LiteralPath $root
}
