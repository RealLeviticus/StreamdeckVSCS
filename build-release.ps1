<#
.SYNOPSIS
Builds both plugins and assembles a ready-to-distribute folder in dist\.

dist\StreamdeckVSCS\ ends up containing:
  - VscsStreamdeckBridge.dll                        (the vatSys plugin)
  - com.leviticus.streamdeck-vscs.streamDeckPlugin  (double-click to install on Stream Deck)
  - INSTALL.txt

Users copy the StreamdeckVSCS folder into their vatSys plugins directory, then
double-click the .streamDeckPlugin file inside it. Done.

Requirements: Visual Studio (MSBuild + .NET Framework 4.7.2 targeting pack),
Node.js 20+, and vatSys installed (or pass -VatSysDir).
#>
param(
	[string]$VatSysDir = "C:\Program Files (x86)\vatSys"
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

$csproj = Join-Path $root "StreamdeckVSCSvatSysPlugin\VscsStreamdeckBridge\VscsStreamdeckBridge.csproj"
$sdDir = Join-Path $root "StreamdeckVSCSPlugin\streamdeck-vscs"
$sdPackage = Join-Path $sdDir "com.leviticus.streamdeck-vscs.streamDeckPlugin"
$distDir = Join-Path $root "dist\StreamdeckVSCS"

# --- Locate MSBuild -----------------------------------------------------------
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
if (-not (Test-Path $vswhere)) {
	throw "vswhere.exe not found. Install Visual Studio (or Build Tools) with MSBuild."
}
$msbuild = & $vswhere -latest -requires Microsoft.Component.MSBuild -find "MSBuild\**\Bin\MSBuild.exe" | Select-Object -First 1
if (-not $msbuild) {
	throw "MSBuild not found via vswhere."
}

if (-not (Test-Path (Join-Path $VatSysDir "bin\vatSys.exe"))) {
	throw "vatSys not found at '$VatSysDir'. Pass -VatSysDir <path to vatSys install>."
}

# --- Build the vatSys bridge plugin (Release) ----------------------------------
Write-Host "Building vatSys bridge plugin..." -ForegroundColor Cyan
& $msbuild $csproj /nologo /verbosity:minimal /t:Rebuild /p:Configuration=Release "/p:VatSysDir=$VatSysDir"
if ($LASTEXITCODE -ne 0) { throw "MSBuild failed." }
$bridgeDll = Join-Path (Split-Path $csproj) "bin\Release\VscsStreamdeckBridge.dll"
if (-not (Test-Path $bridgeDll)) { throw "Bridge DLL not found at $bridgeDll." }

# --- Build + package the Stream Deck plugin ------------------------------------
Write-Host "Building Stream Deck plugin..." -ForegroundColor Cyan
Push-Location $sdDir
try {
	if (-not (Test-Path "node_modules")) {
		Write-Host "node_modules missing; running npm install..."
		npm install
		if ($LASTEXITCODE -ne 0) { throw "npm install failed." }
	}
	npm run package
	if ($LASTEXITCODE -ne 0) { throw "npm run package failed." }
}
finally {
	Pop-Location
}
if (-not (Test-Path $sdPackage)) { throw "Packaged plugin not found at $sdPackage." }

# --- Assemble the distribution folder ------------------------------------------
Write-Host "Assembling dist folder..." -ForegroundColor Cyan
if (Test-Path $distDir) { Remove-Item $distDir -Recurse -Force }
New-Item -ItemType Directory -Path $distDir -Force | Out-Null

Copy-Item $bridgeDll $distDir
Copy-Item $sdPackage $distDir

@"
StreamdeckVSCS - control the vatSys VSCS panel from a Stream Deck
=================================================================

Install (2 steps):

1. Copy this whole StreamdeckVSCS folder into your vatSys plugins folder:
      C:\Program Files (x86)\vatSys\bin\Plugins

2. Double-click com.leviticus.streamdeck-vscs.streamDeckPlugin (in this
   folder). Stream Deck will ask to install the plugin - accept it.

Then start vatSys, connect, and add the "VSCS Line" / "VSCS Mute" actions
to your Stream Deck keys.

Updating: replace this folder with the new version and double-click the
.streamDeckPlugin file again.
"@ | Set-Content (Join-Path $distDir "INSTALL.txt") -Encoding UTF8

$manifest = Get-Content (Join-Path $sdDir "com.leviticus.streamdeck-vscs.sdPlugin\manifest.json") -Raw | ConvertFrom-Json
$version = $manifest.Version
$dllVersion = (Get-Item $bridgeDll).VersionInfo.FileVersion
if ($dllVersion -ne $version) {
	Write-Warning "Version mismatch: manifest.json is $version but VscsStreamdeckBridge.dll is $dllVersion (update AssemblyInfo.cs or manifest.json)."
}

$zipPath = Join-Path $root "dist\StreamdeckVSCS-v$version.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Compress-Archive -Path $distDir -DestinationPath $zipPath

Write-Host ""
Write-Host "Done. Version $version" -ForegroundColor Green
Write-Host "  Folder: $distDir"
Write-Host "  Zip:    $zipPath"
