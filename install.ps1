param(
    [Parameter(Position = 0)]
    [ValidateSet("install", "doctor", "status", "uninstall")]
    [string]$Action = "install"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$installJs = Join-Path $scriptDir "scripts\install.mjs"

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if ($nodeCmd) {
    & $nodeCmd.Source $installJs $Action | Out-Host
    exit $LASTEXITCODE
}

$candidates = @(
    (Join-Path $env:LOCALAPPDATA "Programs\antigravity\Antigravity.exe")
)
foreach ($bin in $candidates) {
    if ($bin -and (Test-Path -LiteralPath $bin)) {
        $prev = $env:ELECTRON_RUN_AS_NODE
        $env:ELECTRON_RUN_AS_NODE = "1"
        try {
            & $bin $installJs $Action | Out-Host
            exit $LASTEXITCODE
        } finally {
            $env:ELECTRON_RUN_AS_NODE = $prev
        }
    }
}

[Console]::Error.WriteLine("Error: 未检测到 Node.js (>=18) 或本机 Antigravity.exe。")
exit 1
