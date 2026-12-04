$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'preview-auth-check.ps1')
function Assert($condition, $label) { if (-not $condition) { throw "FAIL: $label" }; Write-Output "PASS: $label" }
$sample = 'synthetic-textile-key-for-offline-test'
$key = [Security.SecureString]::new()
foreach ($character in $sample.ToCharArray()) { $key.AppendChar($character) }
$key.MakeReadOnly()
$newSample = 'synthetic-replacement-key-for-offline-test'
$newKey = [Security.SecureString]::new()
foreach ($character in $newSample.ToCharArray()) { $newKey.AppendChar($character) }
$seen = [Collections.Generic.List[object]]::new()
$stub = {
    param($request)
    $expected = if ($seen.Count -eq 0) { $sample } else { $newSample }
    $seen.Add(($request.Method.Method -ceq 'GET' -and $request.Content -eq $null -and
        $request.RequestUri.AbsoluteUri -ceq 'https://api.textilecredit.com/v2/rfq/rfq_35e82eac23c944638d3acea85a35e152' -and
        $request.Headers.Authorization.Scheme -ceq 'Bearer' -and
        $request.Headers.Authorization.Parameter -ceq $expected))
    if ($seen.Count -eq 1) {
        return @{Status=401; Media='application/json'; Body='{"error":{"code":"unauthorized"}}'; Id=$sample}
    }
    return @{Status=404; Media='application/json'; Body='{"error":{"code":"not_found","message":"synthetic-replacement-key-for-offline-test"}}'; Id='550e8400-e29b-41d4-a716-446655440000'; Remaining='10'}
}
$result = Invoke-TextileAuthSequence -Revoked ($key.Copy()) -LoadReplacement { $newKey.Copy() } -Send $stub
Assert ($result.Passed -and $seen.Count -eq 2 -and $seen[0] -and $seen[1]) 'fixed bodyless GET, unchanged distinct bearer values, two requests'
Assert ($result.Rows[0].errorCode -ceq 'unauthorized' -and $result.Rows[1].errorCode -ceq 'not_found') 'expected status and code pairs'
Assert (($result | ConvertTo-Json -Depth 5) -notmatch 'synthetic-|Bearer|message') 'allowlisted output only'
foreach ($status in 200,302,403,404,429,500) {
    $sent = [Collections.Generic.List[int]]::new()
    $loads = [Collections.Generic.List[int]]::new()
    $result = Invoke-TextileAuthSequence -Revoked ($key.Copy()) -LoadReplacement { $loads.Add(1); $newKey.Copy() } -Send {
        $sent.Add(1); @{Status=$status; Media='application/json'; Body='{"error":{"code":"not_found"}}'}
    }
    Assert (-not $result.Passed -and $sent.Count -eq 1 -and $loads.Count -eq 0) "old HTTP $status blocks and never loads replacement"
}
foreach ($bad in '<html>', '{"error":{"code":"not_found"}}', '{"error":{"code":["unauthorized"]}}') {
    $result = Invoke-TextileAuthSequence -Revoked ($key.Copy()) -LoadReplacement { throw 'replacement must not load' } -Send {
        @{Status=401; Media='application/json'; Body=$bad}
    }
    Assert (-not $result.Passed -and $result.Rows.Count -eq 1) 'unexpected old 401 content stops'
}
$result = Invoke-TextileAuthSequence -LoadReplacement { $newKey.Copy() } -Send $stub
Assert (-not $result.Passed -and $result.Rows.Count -eq 0 -and $seen.Count -eq 2) 'missing original sends nothing'
$result = Invoke-TextileAuthSequence -Revoked ($key.Copy()) -LoadReplacement { $newKey.Copy() } -Send { throw "Authorization: Bearer $sample" }
Assert (-not $result.Passed -and ($result | ConvertTo-Json) -notmatch 'Authorization|synthetic-') 'transport exception redaction'
foreach ($status in 401,404,302) {
    $sent = [Collections.Generic.List[int]]::new()
    $result = Invoke-TextileAuthSequence -Revoked ($key.Copy()) -LoadReplacement { $newKey.Copy() } -Send {
        $sent.Add(1)
        if ($sent.Count -eq 1) { return @{Status=401; Media='application/json'; Body='{"error":{"code":"unauthorized"}}'} }
        return @{Status=$status; Media='text/html'; Body=$newSample}
    }
    Assert (-not $result.Passed -and $sent.Count -eq 2 -and ($result | ConvertTo-Json) -notmatch 'synthetic-') 'unexpected replacement response stops without retry'
}
$handler = New-PreviewAuthHandler
try { Assert (-not $handler.AllowAutoRedirect -and -not $handler.UseCookies -and -not $handler.UseDefaultCredentials) 'transport disables redirects and implicit credentials' }
finally { $handler.Dispose(); $key.Dispose(); $newKey.Dispose() }
