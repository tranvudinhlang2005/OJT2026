$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$runtime = Join-Path $lab '.runtime'
$tls = Join-Path $runtime 'tls-ojt'
$environmentFile = Join-Path $runtime 'lab.env'
New-Item -ItemType Directory -Path $tls -Force | Out-Null

function New-LabSecret {
    [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLowerInvariant()
}

if (-not (Test-Path -LiteralPath $environmentFile)) {
    @(
        "LAB_SCHEMA_PASSWORD=$(New-LabSecret)"
        "LAB_APP_PASSWORD=$(New-LabSecret)"
        "LAB_JWT_SECRET=$(New-LabSecret)"
    ) | Set-Content -LiteralPath $environmentFile -Encoding ascii
}

$cert = Join-Path $tls 'tls.crt'
$key = Join-Path $tls 'tls.key'
if (!(Test-Path -LiteralPath $cert) -or !(Test-Path -LiteralPath $key)) {
    $binding = Get-Command openssl.exe -ErrorAction SilentlyContinue
    $openssl = if ($binding) { $binding.Source } else { 'C:/Program Files/Git/usr/bin/openssl.exe' }
    if (-not (Test-Path -LiteralPath $openssl)) { throw 'Install Git for Windows with OpenSSL, or place openssl.exe on PATH.' }
    & $openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 30 -config (Join-Path $lab 'tls.cnf') -keyout $key -out $cert 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'Unable to generate the isolated lab certificate.' }
}

docker compose --project-name ojt2026_se_gateway_20261130 --env-file $environmentFile -f (Join-Path $lab 'compose.yaml') up -d --build
if ($LASTEXITCODE -ne 0) { throw 'Integration stack failed to start.' }
Write-Output 'Lab URL https://ojt.localhost:8465 (dedicated local certificate).'
