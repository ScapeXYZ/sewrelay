param([switch]$OwnerPresent)

Add-Type -AssemblyName System.Net.Http

function New-PreviewAuthHandler {
    $handler = [Net.Http.HttpClientHandler]::new()
    $handler.AllowAutoRedirect = $false
    $handler.UseCookies = $false
    $handler.UseDefaultCredentials = $false
    $handler.UseProxy = $false
    return $handler
}

function Get-PreviewHeader($response, [string]$name) {
    $values = $null
    if ($response.Headers.TryGetValues($name, [ref]$values)) {
        $entries = @($values)
        if ($entries.Count -eq 1) { return $entries[0] }
    }
}

function Send-PreviewAuthRequest($request) {
    $client = [Net.Http.HttpClient]::new((New-PreviewAuthHandler))
    $client.MaxResponseContentBufferSize = 65536
    $client.Timeout = [TimeSpan]::FromSeconds(20)
    $response = $null
    try {
        # Fresh direct HTTP/1.1 connection, one GET, no redirect or retry loop.
        $response = $client.SendAsync($request).GetAwaiter().GetResult()
        $status = [int]$response.StatusCode
        $media = $response.Content.Headers.ContentType.MediaType
        $body = $null
        if ($status -ge 400 -and $status -le 599 -and $media -ieq 'application/json') {
            $body = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
        }
        return @{
            Status=$status
            Media=$media
            Body=$body
            Id=(Get-PreviewHeader $response 'X-Request-ID')
            Limit=(Get-PreviewHeader $response 'X-RateLimit-Limit')
            Remaining=(Get-PreviewHeader $response 'X-RateLimit-Remaining')
            Reset=(Get-PreviewHeader $response 'X-RateLimit-Reset')
            RetryAfter=(Get-PreviewHeader $response 'Retry-After')
        }
    } finally {
        if ($null -ne $response) { $response.Dispose() }
        $client.Dispose()
    }
}

function Invoke-PreviewAuthRequest($credential, [scriptblock]$send, [bool]$isReplacement) {
    $request = $null
    $secret = $null
    try {
        $secret = [Net.NetworkCredential]::new('', $credential).Password
        if ($secret -cnotmatch '\A[A-Za-z0-9._~-]{1,512}\z') { return @{Passed=$false} }
        $request = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Get,
            'https://api.textilecredit.com/v2/rfq/rfq_35e82eac23c944638d3acea85a35e152')
        $request.Version = [Version]'1.1'
        $request.Headers.ConnectionClose = $true
        $request.Headers.Authorization = [Net.Http.Headers.AuthenticationHeaderValue]::new('Bearer', $secret)
        try {
            $response = & $send $request
        } finally {
            $request.Headers.Authorization = $null
        }

        $status = [int]$response.Status
        $row = [ordered]@{httpStatus=$status}
        $id = $response.Id
        if ($id -is [string] -and $id -cmatch '\A(?:[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}|[0-9a-fA-F]{16,32}|req_[0-9a-fA-F]{8,64})\z' -and -not $id.Contains($secret)) {
            $row.requestId = $id
        }
        $row.timestamp = [DateTimeOffset]::UtcNow.ToString('o')
        foreach ($name in 'Limit','Remaining','Reset','RetryAfter') {
            $value = $response[$name]
            if ($value -is [string] -and $value -cmatch '\A[0-9]{1,9}\z' -and -not $value.Contains($secret)) {
                $row["rate$name"] = [int]$value
            }
        }
        $secret = $null

        if ($response.Media -ine 'application/json' -or $response.Body -isnot [string]) {
            return @{Passed=$false; Row=$row}
        }
        try { $parsed = ConvertFrom-Json -InputObject $response.Body -ErrorAction Stop }
        catch { return @{Passed=$false; Row=$row} }
        if ($response.Body -notmatch '\A\s*\{' -or $parsed -isnot [pscustomobject]) {
            return @{Passed=$false; Row=$row}
        }
        $code = $parsed.error.code
        if ($parsed.error -is [pscustomobject] -and $code -is [string] -and
            $code -cin 'unauthorized','not_found','forbidden','invalid_request','conflict','rate_limited','upstream_error','venue_unavailable','internal') {
            $row.errorCode = $code
        }
        $passed = if ($isReplacement) { $status -eq 404 -and $row.errorCode -ceq 'not_found' }
                  else { $status -eq 401 -and $row.errorCode -ceq 'unauthorized' }
        return @{Passed=$passed; Row=$row}
    } catch {
        # Transport and parsing exceptions can include untrusted response data.
        return @{Passed=$false}
    } finally {
        $secret = $null
        if ($null -ne $request) { $request.Dispose() }
    }
}

function Invoke-TextileAuthSequence {
    param([Security.SecureString]$Revoked, [scriptblock]$LoadReplacement, [scriptblock]$Send)
    $rows = [Collections.Generic.List[object]]::new()
    if ($null -eq $Revoked) { return @{Passed=$false; Rows=$rows.ToArray()} }
    if ($null -ne $Revoked) {
        try { $first = Invoke-PreviewAuthRequest $Revoked $Send $false }
        finally { $Revoked.Dispose(); $Revoked = $null }
        if ($first.Row) { $rows.Add($first.Row) }
        if (-not $first.Passed) { return @{Passed=$false; Rows=$rows.ToArray()} }
    }
    $replacement = $null
    try {
        $replacement = & $LoadReplacement
        if ($replacement -isnot [Security.SecureString]) { return @{Passed=$false; Rows=$rows.ToArray()} }
        $second = Invoke-PreviewAuthRequest $replacement $Send $true
        if ($second.Row) { $rows.Add($second.Row) }
        return @{Passed=$second.Passed; Rows=$rows.ToArray()}
    } catch {
        return @{Passed=$false; Rows=$rows.ToArray()}
    } finally {
        if ($replacement -is [Security.SecureString]) { $replacement.Dispose() }
    }
}

if ($MyInvocation.InvocationName -ne '.') {
    $ErrorActionPreference = 'Stop'
    $VerbosePreference = $DebugPreference = 'SilentlyContinue'
    $ProgressPreference = 'SilentlyContinue'
    $old = $null
    try {
        if (-not $OwnerPresent -or (Read-Host 'Within the approved morning window and personally present? Type RUN D4 STATUS') -cne 'RUN D4 STATUS') {
            throw 'Activation required'
        }
        if ((Read-Host 'Do you retain the original revoked key from its original source? Type YES to proceed') -cne 'YES') {
            [Console]::Error.WriteLine('D4 stopped. The original credential is required before either request.')
            exit 1
        }
        $old = Read-Host 'Enter the original revoked Textile key' -AsSecureString
        if ($old.Length -eq 0) { throw 'Original credential missing' }

        $repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
        $evidence = Join-Path $repo 'docs/evidence'
        $decisions = Join-Path $repo 'docs/DECISIONS.md'
        if (-not (Test-Path -LiteralPath $evidence -PathType Container) -or
            -not (Test-Path -LiteralPath $decisions -PathType Leaf)) { throw 'Evidence destinations missing' }
        $name = 'textile-d4-status-auth-' + [Guid]::NewGuid().ToString('N') + '.json'
        $journal = [IO.File]::Open((Join-Path $evidence $name), [IO.FileMode]::CreateNew)
        try {
            $result = Invoke-TextileAuthSequence -Revoked $old -Send ${function:Send-PreviewAuthRequest} -LoadReplacement {
                $keyPath = Join-Path $env:LOCALAPPDATA 'SewRelay/textile-key.dpapi'
                $file = Get-Item -LiteralPath $keyPath -ErrorAction Stop
                if ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Invalid credential path' }
                ConvertTo-SecureString ([IO.File]::ReadAllText($file.FullName).Trim()) -ErrorAction Stop
            }
            if ($null -ne $old) { $old.Dispose(); $old = $null }
            $record = [ordered]@{responses=$result.Rows}
            $json = ConvertTo-Json -InputObject $record -Depth 5
            $bytes = [Text.Encoding]::UTF8.GetBytes($json + [Environment]::NewLine)
            $journal.Write($bytes, 0, $bytes.Length)
        } finally { $journal.Dispose() }
        $outcome = if ($result.Passed) { 'RFQ status returned 401 unauthorized for the original and 404 not_found for the replacement.' } else { 'Authentication check stopped before acceptance.' }
        $summary = "`n- Textile D4 team testing. $outcome Evidence: docs/evidence/$name. No independent pilot was secured.`n"
        [IO.File]::AppendAllText($decisions, $summary)
        Write-Output $json
        if (-not $result.Passed) {
            if ($result.Rows.Count -gt 0 -and $result.Rows[0].httpStatus -ne 401) {
                [Console]::Error.WriteLine('Stop and contact Textile support using only the original key public prefix.')
            }
            exit 1
        }
    } catch {
        [Console]::Error.WriteLine('D4 stopped. Check local activation, credential availability and evidence paths.')
        exit 1
    } finally {
        if ($null -ne $old) { $old.Dispose() }
    }
}
