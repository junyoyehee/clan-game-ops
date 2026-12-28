# Reads, saves or deletes one entry of Windows Credential Manager. The key comes in on stdin, never as an argument.
param([ValidateSet('read', 'save', 'drop')][string]$do, [string]$name)
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class OpsVault {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Cred {
    public int Flags; public int Type; public string TargetName; public string Comment;
    public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
    public int BlobSize; public IntPtr Blob; public int Persist; public int AttributeCount;
    public IntPtr Attributes; public string TargetAlias; public string UserName;
  }
  [DllImport("advapi32.dll", EntryPoint = "CredReadW", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredRead(string target, int type, int flags, out IntPtr cred);
  [DllImport("advapi32.dll", EntryPoint = "CredWriteW", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredWrite(ref Cred cred, int flags);
  [DllImport("advapi32.dll", EntryPoint = "CredDeleteW", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool CredDelete(string target, int type, int flags);
  [DllImport("advapi32.dll")] static extern void CredFree(IntPtr cred);
  const int NotFound = 1168;
  static void Fail() { throw new Exception("credential error " + Marshal.GetLastWin32Error()); }
  public static string Read(string name) {
    IntPtr p;
    if (!CredRead(name, 1, 0, out p)) { if (Marshal.GetLastWin32Error() == NotFound) return ""; Fail(); }
    try {
      Cred c = (Cred)Marshal.PtrToStructure(p, typeof(Cred));
      return c.UserName + "\n" + Marshal.PtrToStringUni(c.Blob, c.BlobSize / 2);
    } finally { CredFree(p); }
  }
  public static void Save(string name, string user, string key) {
    Cred c = new Cred();
    c.Type = 1; c.TargetName = name; c.UserName = user; c.Persist = 2;
    c.BlobSize = key.Length * 2; c.Blob = Marshal.StringToCoTaskMemUni(key);
    try { if (!CredWrite(ref c, 0)) Fail(); } finally { Marshal.ZeroFreeCoTaskMemUnicode(c.Blob); }
  }
  public static void Drop(string name) {
    if (!CredDelete(name, 1, 0) && Marshal.GetLastWin32Error() != NotFound) Fail();
  }
}
'@
if ($do -eq 'read') { [Console]::Out.Write([OpsVault]::Read($name)) }
if ($do -eq 'drop') { [OpsVault]::Drop($name) }
if ($do -eq 'save') {
  $in = [Console]::In.ReadToEnd().Trim() -split "\r?\n"
  if ($in.Count -ne 2) { throw 'two lines expected' }
  [OpsVault]::Save($name, $in[0], $in[1])
}
