param([string] $OutputDirectory = (Join-Path $PSScriptRoot '../.runtime/qa'))

$ErrorActionPreference = 'Stop'
$url = 'https://ojt.localhost:8465/'
$gateway = 'ojt2026_se_gateway_20261130-gateway-1'
$cert = Join-Path $PSScriptRoot '../.runtime/tls-ojt/tls.crt'
$null = New-Item -ItemType Directory -Path $OutputDirectory -Force
$resultPath = Join-Path $OutputDirectory 'waf-results.json'
if (Test-Path -LiteralPath $resultPath) { throw 'Select a fresh evidence directory.' }

$sentAt = (Get-Date).ToUniversalTime().ToString('o')
$trace = @(curl.exe -q --noproxy ojt.localhost --resolve 'ojt.localhost:8465:127.0.0.1' --cacert $cert --max-time 15 -sv -H 'User-Agent;' -o NUL $url 2>&1 | ForEach-Object { $_.ToString() })
$curlExit = $LASTEXITCODE
$request = $trace -match '^> (GET / HTTP/|Host:|User-Agent:)'
$response = $trace -match '^< (HTTP/|X-WAF-Request-Id:)'
$status = [regex]::Match(($response -join [Environment]::NewLine), '(?m)^< HTTP/\S+\s+(\d{3})').Groups[1].Value
$edgeId = [regex]::Match(($response -join [Environment]::NewLine), '(?im)^< X-WAF-Request-Id:\s*([a-f0-9]{32})').Groups[1].Value
$event = $null
$access = $null
if ($edgeId) {
    for ($attempt = 0; $attempt -lt 8; $attempt++) {
        $matchesFromGateway = @(docker logs --since 2m $gateway 2>$null | Select-String -SimpleMatch $edgeId)
        foreach ($line in $matchesFromGateway) {
            $entry = $line.Line | ConvertFrom-Json
            if ($entry.wafEdgeId -eq $edgeId) { $event = $entry }
            if ($entry.edgeId -eq $edgeId) { $access = $entry }
        }
        if ($event -and $access) { break }
        Start-Sleep -Milliseconds 250
    }
}

$sentEmptyUserAgent = @($request | Where-Object { $_ -match '^> User-Agent:\s*$' }).Count -eq 1
$passed = $curlExit -eq 0 -and $sentEmptyUserAgent -and $status -eq '200' -and
    $access.status -eq 200 -and $event.ruleIds -contains 920330 -and $event.ruleIds -notcontains 920350

$result = [ordered]@{
    testId = 'SEC-03'
    status = if ($passed) { 'PASS' } else { 'FAIL' }
    sentAtUtc = $sentAt
    origin = $url
    curlExit = $curlExit
    request = $request
    response = $response
    edgeId = $edgeId
    gatewayEvent = $event
    gatewayAccess = $access
}
$result | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $resultPath -Encoding utf8
$result | ConvertTo-Json -Depth 8
if (-not $passed) { exit 1 }
