# scripts/setup_esp32_toolchain.ps1
#
# Windows equivalent of setup_esp32_toolchain.sh — installs the ESP-IDF
# toolchain via Espressif's own Installation Manager (eim) and does a
# first build of firmware-esp32/ for a target chip (default esp32c6, the
# real board this project is built against — see
# docs/03_Technical_PRD_Firmware_Simulator.md §9).
#
# PowerShell is the only shell Espressif's own eim tool supports on
# Windows (their docs are explicit about this), which is why this is a
# separate script rather than trying to make the bash one work there.
#
# Path-agnostic on purpose: this resolves the repo root from its own
# location on disk, never a hardcoded absolute path, so it works
# identically regardless of where the repo was cloned or whose machine
# it's on — this script exists specifically so someone other than
# Agnivo (e.g. the interviewer, on his own Windows machine) can run it.
#
# Run from PowerShell (not cmd.exe):
#   .\scripts\setup_esp32_toolchain.ps1
#   .\scripts\setup_esp32_toolchain.ps1 -Target esp32c3   # override the default

param(
    [string]$Target = "esp32c6"
)

$ErrorActionPreference = "Stop"

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot  = Split-Path -Parent $ScriptDir
$FwDir     = Join-Path $RepoRoot "firmware-esp32"

Write-Host "==> Target chip: $Target"
Write-Host "==> Firmware project: $FwDir"

if (-not (Test-Path $FwDir)) {
    Write-Error "ERROR: $FwDir not found. Run this script from anywhere inside the Wearables repo -- it locates firmware-esp32/ relative to its own path, not a hardcoded one, so the repo just needs to be intact."
    exit 1
}

# --- 1. Get eim onto PATH ---------------------------------------------------

$eimCmd = Get-Command eim -ErrorAction SilentlyContinue
if ($eimCmd) {
    Write-Host "==> eim already installed"
} else {
    Write-Host ""
    Write-Host "eim isn't installed yet. There's no single verified one-line" -ForegroundColor Yellow
    Write-Host "install command for Windows in this project (unlike the Homebrew" -ForegroundColor Yellow
    Write-Host "path already confirmed working on macOS), so this needs one manual" -ForegroundColor Yellow
    Write-Host "step: download the Windows release from Espressif's own page," -ForegroundColor Yellow
    Write-Host "unzip it, and add the folder containing eim.exe to your PATH:" -ForegroundColor Yellow
    Write-Host "  https://docs.espressif.com/projects/idf-im-cli/en/latest/installation.html" -ForegroundColor Yellow
    Write-Host "Then re-run this script -- it picks up from wherever eim ends up." -ForegroundColor Yellow
    exit 1
}

# --- 2. Install ESP-IDF itself (headless, latest stable) -------------------

Write-Host "==> Running eim install (headless)..."
eim -n true

# --- 3. Find where eim actually put it -- never assume a version number ----

$listOutput = eim list
Write-Host $listOutput

$match = $listOutput | Select-String -Pattern '\[([^\]]+esp-idf)\]' | Select-Object -Last 1
if (-not $match) {
    Write-Error "ERROR: couldn't parse an installed ESP-IDF path out of the 'eim list' output above. Run 'eim list' by hand and check what it reports."
    exit 1
}
$IdfInstallPath = $match.Matches[0].Groups[1].Value
Write-Host "==> Found ESP-IDF at: $IdfInstallPath"

# --- 4. Run the target-specific toolchain + Python venv install ------------

Write-Host "==> Installing $Target toolchain + Python venv (this is the slow step -- real downloads)..."
& "$IdfInstallPath\install.bat" $Target

# --- 5. Activate the environment for this script's remaining steps ---------

& "$IdfInstallPath\export.ps1"

# --- 6. Build firmware-esp32/ against the real target -----------------------

Write-Host "==> Building firmware-esp32/ for $Target..."
Set-Location $FwDir
idf.py set-target $Target
idf.py build

Write-Host ""
Write-Host "==> Done. Toolchain installed, firmware-esp32/ builds clean for $Target."
Write-Host ""
Write-Host "    To flash once a board is connected:"
Write-Host "      cd $FwDir"
Write-Host "      idf.py -p COMx flash monitor"
Write-Host "    (check Windows Device Manager > Ports (COM & LPT) after plugging in to find the COM port)"
Write-Host ""
Write-Host "    To use idf.py in a future new PowerShell window without re-running this script:"
Write-Host "      & `"$IdfInstallPath\export.ps1`""
