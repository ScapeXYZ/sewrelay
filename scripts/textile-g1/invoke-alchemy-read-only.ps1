param(
    [switch]$LiveOwner,
    [switch]$S1,
    [string]$StateDirectory
)
$ErrorActionPreference = 'Stop'

function Invoke-AlchemyReadOnly([Security.SecureString]$Credential, [string]$LiveStateDirectory, [switch]$S1) {
    $process = $null
    $bytes = $null
    $pointer = [IntPtr]::Zero
    try {
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Credential)
        try {
            $value = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
            if ($value -cnotmatch '\A[A-Za-z0-9_-]{1,256}\z') {
                throw 'alchemy-credential-required'
            }
            $bytes = [Text.Encoding]::ASCII.GetBytes($value)
        } finally {
            $value = $null
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
            $pointer = [IntPtr]::Zero
        }

        $info = [Diagnostics.ProcessStartInfo]::new()
        $info.FileName = (Get-Command node.exe -CommandType Application -ErrorAction Stop).Source
        $info.Arguments = '"' + (Join-Path $PSScriptRoot 'alchemy-read-only.mjs') + '" --credential-stdin'
        if ($LiveStateDirectory) {
            $directory = Get-Item -LiteralPath $LiveStateDirectory
            if (!$directory.PSIsContainer) { throw 'private-state-directory-required' }
            $liveFlag = if ($S1) { '--live-owner-s1' } else { '--live-owner' }
            $info.Arguments += ' ' + $liveFlag + ' "' + $directory.FullName.TrimEnd('\') + '"'
        }
        $info.UseShellExecute = $false
        $info.RedirectStandardInput = $true
        $info.RedirectStandardOutput = !$LiveStateDirectory
        $process = [Diagnostics.Process]::Start($info)
        $pipe = $process.StandardInput.BaseStream
        try {
            $pipe.Write($bytes, 0, $bytes.Length)
            $pipe.Flush()
        } finally {
            [Array]::Clear($bytes, 0, $bytes.Length)
            $pipe.Dispose()
        }
        if ($info.RedirectStandardOutput) {
            while ($null -ne ($line = $process.StandardOutput.ReadLine())) { Write-Output $line }
        }
        $process.WaitForExit()
        if ($process.ExitCode -ne 0) { throw 'Alchemy diagnostic held.' }
    } finally {
        if ($null -ne $bytes) { [Array]::Clear($bytes, 0, $bytes.Length) }
        if ($null -ne $process) {
            if (!$process.HasExited) { $process.Kill() }
            $process.Dispose()
        }
    }
}

if ($MyInvocation.InvocationName -ne '.') {
    if ($S1 -and !$LiveOwner) { throw 'live-cli-flag-required' }
    if (([bool]$LiveOwner) -ne ([bool]$StateDirectory)) { throw 'live-cli-flag-required' }
    if ([Console]::IsInputRedirected -or ($LiveOwner -and [Console]::IsOutputRedirected)) { throw 'interactive-terminal-required' }
    $credential = Read-Host 'Paste the Alchemy Celo API key (hidden)' -AsSecureString
    try { Invoke-AlchemyReadOnly -Credential $credential -LiveStateDirectory $StateDirectory -S1:$S1 }
    finally { if ($null -ne $credential) { $credential.Dispose() } }
}
