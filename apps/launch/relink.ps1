# Makes the shortcuts that point at start.cmd open without the black window. Names come from env vars (this file is ASCII).
$ErrorActionPreference = 'Stop'
$dir = $env:OPS_DIR.TrimEnd('\')
$cmd = [IO.Path]::Combine($dir, 'start.cmd'); $wsf = [IO.Path]::Combine($dir, 'apps\launch\open.wsf'); $ico = [IO.Path]::Combine($dir, 'installer\ops.ico')
$host1 = [IO.Path]::Combine($env:SystemRoot, 'System32\wscript.exe')
$sh = New-Object -ComObject Shell.Application
$menu = [IO.Path]::Combine([Environment]::GetFolderPath('Programs'), $env:OPS_NAME)
foreach ($at in [Environment]::GetFolderPath('Desktop'), $menu) {
  if (-not [IO.Directory]::Exists($at)) { continue }
  foreach ($f in [IO.Directory]::GetFiles($at, '*.lnk')) {
    if ([IO.Path]::GetFileNameWithoutExtension($f) -eq $env:OPS_PLAIN) { continue }
    $link = $sh.NameSpace($at).ParseName([IO.Path]::GetFileName($f)).GetLink
    if ($link.Path -ne $cmd) { continue }
    if ($at -eq $menu) {
      # keep one way to open with the black window, to see what went wrong
      $plain = [IO.Path]::Combine($menu, $env:OPS_PLAIN + '.lnk')
      if (-not [IO.File]::Exists($plain)) {
        [IO.File]::Copy($f, $plain)
        $p = $sh.NameSpace($menu).ParseName([IO.Path]::GetFileName($plain)).GetLink
        $p.Arguments = '--window'; $p.Save()
      }
    }
    $old = $link.Arguments
    $link.Path = $host1
    $link.Arguments = ('"' + $wsf + '" ' + $old).Trim()
    $link.WorkingDirectory = $dir
    if ([IO.File]::Exists($ico)) { $link.SetIconLocation($ico, 0) }
    $link.Save()
  }
}
