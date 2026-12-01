param(
    [ValidatePattern('^[a-z0-9][a-z0-9_-]{0,62}$')][string] $ProjectName = 'ojt2026_se_gateway_20261130',
    [ValidateRange(1024, 65535)][int] $HttpsPort = 8465,
    [ValidatePattern('^172\.(1[6-9]|2[0-9]|3[01])\.(0|[1-9][0-9]{0,2})\.0/24$')]
    [string] $ApiSubnet = '172.31.246.0/24',
    [switch] $NoCache
)

$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$runtime = Join-Path $lab '.runtime'
$tls = Join-Path $runtime 'tls-ojt'
$environmentFile = Join-Path $runtime 'lab.env'
$apiGateway = $ApiSubnet -replace '\.0/24$', '.10'
if ([int]($apiGateway.Split('.')[2]) -gt 255) { throw 'Enter a valid private 172.16–31.x.0/24 API subnet.' }

function Invoke-Docker([string[]] $Arguments) {
    $result = & docker @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Docker $($Arguments[0]) failed (exit $LASTEXITCODE)." }
    $result
}

$engine = Invoke-Docker @('info', '--format', '{{.OSType}}')
if ($engine -ne 'linux') { throw 'Switch Docker Desktop to Linux containers.' }

$existing = @(Invoke-Docker @('ps', '-aq', '--filter', "label=com.docker.compose.project=$ProjectName"))
if ($existing.Count) {
    $format = '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
    $workingDirs = @(Invoke-Docker (@('inspect', '--format', $format) + $existing))
    if ($workingDirs | Where-Object { $_ -ne $lab }) {
        throw "Project $ProjectName belongs to another checkout. Choose a different -ProjectName, -HttpsPort and -ApiSubnet."
    }
}
$volumes = @(Invoke-Docker @('volume', 'ls', '-q', '--filter', "label=com.docker.compose.project=$ProjectName"))
if ($volumes.Count -and !(Test-Path -LiteralPath $environmentFile -PathType Leaf)) {
    throw "Project $ProjectName already has volumes. Use their original checkout and runtime file, or select a new project."
}

$listeners = @(Get-NetTCPConnection -State Listen -LocalPort $HttpsPort -ErrorAction SilentlyContinue |
    Where-Object { $_.LocalAddress -in @('127.0.0.1', '0.0.0.0', '::', '::1') })
if ($listeners.Count) {
    $ownPort = @()
    $activeGateway = @(Invoke-Docker @('ps', '-q', '--filter', "label=com.docker.compose.project=$ProjectName",
            '--filter', 'label=com.docker.compose.service=gateway'))
    if ($activeGateway.Count -eq 1) { $ownPort = @(Invoke-Docker @('port', $activeGateway[0])) }
    if ($ownPort -notcontains "$HttpsPort/tcp -> 127.0.0.1:$HttpsPort") {
        throw "Loopback port $HttpsPort is in use. Choose a different -HttpsPort."
    }
}

function Get-CidrRange([string] $Cidr) {
    $parts = $Cidr.Split('/')
    if ($parts.Count -ne 2) { return }
    $address = [ipaddress]::Parse($parts[0])
    if ($address.AddressFamily -ne [System.Net.Sockets.AddressFamily]::InterNetwork) { return }
    $bytes = $address.GetAddressBytes()
    [Array]::Reverse($bytes)
    $number = [int64][BitConverter]::ToUInt32($bytes, 0)
    $width = [int64][Math]::Pow(2, 32 - [int]$parts[1])
    $first = $number - ($number % $width)
    [pscustomobject]@{ First = $first; Last = $first + $width - 1 }
}

$target = Get-CidrRange $ApiSubnet
$networkIds = @(Invoke-Docker @('network', 'ls', '-q'))
$networks = (Invoke-Docker (@('network', 'inspect') + $networkIds)) | Out-String | ConvertFrom-Json
foreach ($network in $networks) {
    if ($network.Name -eq "$($ProjectName)_api" -and
        $network.Labels.'com.docker.compose.project' -eq $ProjectName -and
        $network.IPAM.Config.Subnet -contains $ApiSubnet -and
        (Test-Path -LiteralPath $environmentFile -PathType Leaf)) { continue }
    foreach ($item in $network.IPAM.Config) {
        if (!$item.Subnet) { continue }
        $range = Get-CidrRange $item.Subnet
        if ($range -and $target.First -le $range.Last -and $range.First -le $target.Last) {
            throw "API subnet $ApiSubnet overlaps Docker network $($network.Name) ($($item.Subnet)). Choose a different -ApiSubnet."
        }
    }
}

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
if (!(Test-Path -LiteralPath $cert -PathType Leaf) -or !(Test-Path -LiteralPath $key -PathType Leaf)) {
    $binding = Get-Command openssl.exe -ErrorAction SilentlyContinue
    $openssl = if ($binding) { $binding.Source } else { 'C:/Program Files/Git/usr/bin/openssl.exe' }
    if (!(Test-Path -LiteralPath $openssl -PathType Leaf)) { throw 'Install Git for Windows with OpenSSL, or place openssl.exe on PATH.' }
    & $openssl req -x509 -newkey rsa:3072 -sha256 -nodes -days 30 -config (Join-Path $lab 'tls.cnf') -keyout $key -out $cert 2>$null
    if ($LASTEXITCODE -ne 0) { throw 'Unable to generate the isolated lab certificate.' }
}

$settings = @{
    OJT_LAB_HTTPS_PORT = [string]$HttpsPort
    OJT_LAB_API_SUBNET = $ApiSubnet
    OJT_LAB_API_ADDRESS = $apiGateway
    OJT_LAB_PROXY_REGEX = $apiGateway.Replace('.', '[.]')
    OJT_LAB_IMAGE_TAG = if ($ProjectName -eq 'ojt2026_se_gateway_20261130') { $null } else { $ProjectName }
}
$previous = @{}
foreach ($name in $settings.Keys) {
    $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
    [Environment]::SetEnvironmentVariable($name, $settings[$name], 'Process')
}
$compose = @('compose', '--project-name', $ProjectName, '--env-file', $environmentFile,
    '-f', (Join-Path $lab 'compose.yaml'))
try {
    if ($NoCache) {
        Invoke-Docker ($compose + @('build', '--no-cache', 'backend', 'frontend', 'gateway'))
    }
    $buildMode = if ($NoCache) { '--no-build' } else { '--build' }
    Invoke-Docker ($compose + @('up', '-d', $buildMode, '--wait', '--wait-timeout', '180'))
} finally {
    foreach ($name in $settings.Keys) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
}

Write-Output "Lab URL https://ojt.localhost:$HttpsPort (project $ProjectName, dedicated local certificate)."
