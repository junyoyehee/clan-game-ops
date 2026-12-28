# Builds dist\ClanGameOps-Setup.exe. Needs git, Inno Setup 6 and internet (Node.js is taken from nodejs.org and checked).
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
Set-Location $root
$dist = Join-Path $root 'dist'; $files = Join-Path $dist 'files'
if (Test-Path $files) { Remove-Item $files -Recurse -Force }
[void](New-Item $files -ItemType Directory -Force)
# 1. only what git tracks at HEAD, without tests and workflows
git archive --format=zip -o "$dist\ops.zip" HEAD apps packages installer package.json package-lock.json start.cmd README.md
if ($LASTEXITCODE) { throw 'git archive failed' }
Expand-Archive "$dist\ops.zip" $files -Force
# 2. Node.js, checked against the published hash
$base = 'https://nodejs.org/dist/latest-v24.x'
$line = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content -split "`n" | Where-Object { $_ -match 'node-v[\d.]+-win-x64\.zip$' }
$sum, $zip = $line.Trim() -split '\s+'
Invoke-WebRequest "$base/$zip" -OutFile "$dist\$zip" -UseBasicParsing
if ((Get-FileHash "$dist\$zip" -Algorithm SHA256).Hash -ne $sum) { throw 'Node.js hash mismatch' }
Expand-Archive "$dist\$zip" "$dist\n" -Force
Move-Item "$dist\n\$($zip -replace '\.zip$','')" "$files\node"
# 3. mark: which version this is. The launcher updates itself from here, and leaves the shortcuts to the installer
[IO.File]::WriteAllText("$files\installed.txt", (git rev-parse HEAD).Trim())
# 4. pictures
Add-Type -AssemblyName System.Drawing
foreach ($n in 'side', 'small') {
  $i = [Drawing.Image]::FromFile("$PSScriptRoot\$n.png")
  $b = New-Object Drawing.Bitmap $i.Width, $i.Height, ([Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [Drawing.Graphics]::FromImage($b); $g.Clear([Drawing.Color]::White); $g.DrawImage($i, 0, 0, $i.Width, $i.Height)
  $b.Save("$dist\$n.bmp", [Drawing.Imaging.ImageFormat]::Bmp); $g.Dispose(); $b.Dispose(); $i.Dispose()
}
# 5. compile
$iscc = @("${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) { throw 'Inno Setup 6 is missing: https://jrsoftware.org/isdl.php' }
$ver = (Get-Content package.json -Raw | ConvertFrom-Json).version
& $iscc /Q "/DOpsFiles=$files" "/DOpsVer=$ver" "$PSScriptRoot\ops.iss"
if ($LASTEXITCODE) { throw 'ISCC failed' }
Get-Item "$dist\ClanGameOps-Setup.exe" | Select-Object Name, Length
