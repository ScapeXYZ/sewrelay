param(
  [Parameter(Mandatory=$true)][ValidateSet('initialize','put','get','verify','expire','put-run','get-run')][string]$Operation,
  [Parameter(Mandatory=$true)][string]$Directory,
  [ValidatePattern('^[a-f0-9]{64}$')][string]$Slot
)
$ErrorActionPreference='Stop'
try {
  if ($env:OS -ne 'Windows_NT') { throw 'Windows required' }
  $target=[IO.Path]::GetFullPath($Directory)
  $temp=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
  if ([IO.Path]::GetDirectoryName($target) -ine $temp -or [IO.Path]::GetFileName($target) -notmatch '^sewrelay-g1-vault-[A-Za-z0-9]+$') { throw 'Invalid vault path' }
  $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
  function CheckAcl([string]$p) {
    $item=Get-Item -Force -LiteralPath $p
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Reparse point' }
    $acl=Get-Acl -LiteralPath $p
    $rules=@($acl.GetAccessRules($true,$true,[Security.Principal.SecurityIdentifier]))
    if (!$acl.AreAccessRulesProtected -or $acl.GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value -or
      $rules.Count -ne 1 -or $rules[0].IdentityReference.Value -ne $sid.Value -or
      $rules[0].AccessControlType -ne [Security.AccessControl.AccessControlType]::Allow -or
      $rules[0].FileSystemRights -ne [Security.AccessControl.FileSystemRights]::FullControl) { throw 'Insecure vault ACL' }
  }
  function Restrict([string]$p,[bool]$isDirectory) {
    if ($isDirectory) { $acl=New-Object Security.AccessControl.DirectorySecurity }
    else { $acl=New-Object Security.AccessControl.FileSecurity }
    $acl.SetOwner($sid)
    $acl.SetAccessRuleProtection($true,$false)
    $acl.AddAccessRule([Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','Allow'))
    Set-Acl -LiteralPath $p -AclObject $acl
    CheckAcl $p
  }
  if ($Operation -eq 'initialize') {
    $item=Get-Item -Force -LiteralPath $target
    if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or
      @(Get-ChildItem -Force -LiteralPath $target).Count -ne 0 -or
      (Get-Acl -LiteralPath $target).GetOwner([Security.Principal.SecurityIdentifier]).Value -ne $sid.Value) { throw 'Expected empty owned directory' }
    Restrict $target $true
    return
  }
  CheckAcl $target
  if (!$Slot) { throw 'Expected slot' }
  $file=Join-Path $target ($Slot+'.dpapi')
  if ($Operation -cin 'put','put-run') {
    $token=[Console]::In.ReadToEnd()
    if ($Operation -eq 'put-run') {
      $value=$token | ConvertFrom-Json
      if ($value.id -cnotmatch '^rfq_[A-Za-z0-9_-]{1,256}$' -or
        $value.claim -cnotmatch '^rfqc_[A-Za-z0-9_-]{1,512}$') { throw 'Invalid run claim' }
    } elseif ($token -cnotmatch '^rfqc_[A-Za-z0-9_-]{1,512}$') { throw 'Invalid token' }
    $secure=ConvertTo-SecureString -String $token -AsPlainText -Force
    $encrypted=ConvertFrom-SecureString $secure
    $stream=[IO.File]::Open($file,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
    try { $bytes=[Text.Encoding]::ASCII.GetBytes($encrypted); $stream.Write($bytes,0,$bytes.Length); $stream.Flush($true) }
    finally { $stream.Dispose(); $secure.Dispose() }
    Restrict $file $false
  } else {
    CheckAcl $file
    if ($Operation -eq 'expire') {
      $event=[Console]::In.ReadToEnd() | ConvertFrom-Json
      if ($event.status -cnotin 'filled','failed','expired','no_quote','released' -or
        $event.now -isnot [long] -and $event.now -isnot [int] -or $event.now -lt 0) { throw 'Invalid retention observation' }
      $retention=Join-Path $target ($Slot+'.retention')
      if (Test-Path -LiteralPath $retention) { CheckAcl $retention }
      if ($event.status -cin 'failed','expired') {
        if (!(Test-Path -LiteralPath $retention)) {
          $stream=[IO.File]::Open($retention,[IO.FileMode]::CreateNew)
          try {
            $bytes=[Text.Encoding]::ASCII.GetBytes([string]($event.now+86400000))
            $stream.Write($bytes,0,$bytes.Length)
            $stream.Flush($true)
          } finally { $stream.Dispose() }
          Restrict $retention $false
        }
        $until=[long][IO.File]::ReadAllText($retention)
        if ($event.now -lt $until) { return }
      }
      Remove-Item -LiteralPath $file
      if (Test-Path -LiteralPath $retention) { Remove-Item -LiteralPath $retention }
      [Console]::Out.Write('deleted')
      return
    }
    if ($Operation -cin 'get','get-run') {
      $encrypted=[IO.File]::ReadAllText($file)
      $secure=ConvertTo-SecureString -String $encrypted
      try {
        $pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
        try { [Console]::Out.Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
      } finally { $secure.Dispose() }
    }
  }
} catch {
  [Console]::Error.WriteLine('Claim vault operation rejected.')
  exit 1
}

