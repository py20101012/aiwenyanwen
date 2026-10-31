param([Parameter(Mandatory=$true)][string]$SourcePath)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$sourceZip = [System.IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $SourcePath))
try {
  $sourceReader = [IO.StreamReader]::new($sourceZip.GetEntry('word/document.xml').Open())
  try { [xml]$sourceXml = $sourceReader.ReadToEnd() } finally { $sourceReader.Dispose() }
} finally { $sourceZip.Dispose() }
$sourceNs = [Xml.XmlNamespaceManager]::new($sourceXml.NameTable)
$sourceNs.AddNamespace('w','http://schemas.openxmlformats.org/wordprocessingml/2006/main')
$lessons = @()
foreach ($paragraph in $sourceXml.SelectNodes('//w:body/w:p',$sourceNs)) {
  $line = ($paragraph.SelectNodes('.//w:t',$sourceNs) | ForEach-Object { $_.InnerText }) -join ''
  if ($line -match '^(?:\d+[.、]\s*)?《([^》]+)》\s*(.+)$') {
    $lessons += [ordered]@{ number = $lessons.Count + 1; title = $Matches[1]; text = $Matches[2] }
  }
}
if ($lessons.Count -ne 100) { throw "Expected 100 lessons, got $($lessons.Count)" }
# Reproducible mechanical extraction, not an editorial rewrite of the supplied text.
$destination = Join-Path $PSScriptRoot '../lib/curriculum-source.json'
[IO.File]::WriteAllText($destination, ($lessons | ConvertTo-Json -Depth 4), [Text.UTF8Encoding]::new($false))
Write-Output "Imported $($lessons.Count) source texts."
