# WScript.Shell cannot write non-ANSI paths, so make an empty link first, then set the path through Shell.Application.
$ErrorActionPreference = 'Stop'
$tmp = Join-Path ([IO.Path]::GetTempPath()) ('ops-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($tmp)
$file = [IO.Path]::Combine($tmp, 'ops.lnk')
$link = (New-Object -ComObject WScript.Shell).CreateShortcut($file)
$link.TargetPath = "$env:SystemRoot\System32\cmd.exe"
$link.Save()
$real = (New-Object -ComObject Shell.Application).NameSpace($tmp).ParseName('ops.lnk').GetLink
$real.Path = $env:OPS_FILE
$real.WorkingDirectory = $env:OPS_DIR
$real.Save($file)
$to = [IO.Path]::Combine([Environment]::GetFolderPath('Desktop'), $env:OPS_NAME + '.lnk')
if (-not [IO.File]::Exists($to)) { [IO.File]::Move($file, $to) }
[IO.Directory]::Delete($tmp, $true)
