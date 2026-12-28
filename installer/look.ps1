# CI only: opens the installer and takes a picture of each page, so that a person can look at it.
param([string]$Exe, [string]$To)
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
[void](New-Item $To -ItemType Directory -Force)
$p = Start-Process $Exe -ArgumentList '/NOCANCEL' -PassThru
Start-Sleep 6
$sh = New-Object -ComObject WScript.Shell
for ($n = 1; $n -le 5; $n++) {
  $s = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $b = New-Object Drawing.Bitmap $s.Width, $s.Height
  [Drawing.Graphics]::FromImage($b).CopyFromScreen($s.Location, [Drawing.Point]::Empty, $s.Size)
  $b.Save("$To\$n.png")
  [void]$sh.AppActivate('부족의 신'); $sh.SendKeys('{ENTER}'); Start-Sleep 3
}
Get-Process | Where-Object { $_.ProcessName -like 'ClanGameOps-Setup*' } | Stop-Process -Force
exit 0
