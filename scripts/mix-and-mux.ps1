param(
  [Parameter(Mandatory=$true)][string]$ProjectName,
  [string]$RawVideo = "",
  [string]$AudioFile = "",
  [string]$AssFile = "",
  [string]$WordsJson = ""
)

$ErrorActionPreference = "Stop"
$root = "C:\Users\hp\Desktop\L8NOVA-PRODUCTION"
if (-not $RawVideo)  { $RawVideo  = "$root\06_TEMP\${ProjectName}_raw.mp4" }
if (-not $AssFile)   { $AssFile   = "$root\06_TEMP\${ProjectName}_audio\subtitles.ass" }
if (-not $WordsJson) { $WordsJson = "$root\06_TEMP\${ProjectName}_audio\words.json" }
$out = "$root\05_OUTPUT\${ProjectName}_final.mp4"

if (-not $AudioFile) {
  $hit = Get-ChildItem "$root\03_INPUT\voiceovers" -File |
    Where-Object { $_.Extension -match '^\.(wav|mp3|m4a|ogg)$' } |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if (-not $hit) { throw "Aucun fichier audio trouve dans $root\03_INPUT\voiceovers" }
  $AudioFile = $hit.FullName
}

Write-Host "Video brute :" $RawVideo
Write-Host "Audio       :" $AudioFile
Write-Host "Sous-titres :" $AssFile

$tmpAss = "$root\06_TEMP\sub_tmp.ass"
Copy-Item $AssFile $tmpAss -Force
Push-Location "$root\06_TEMP"
try {
  ffmpeg -y -i $RawVideo -i $AudioFile `
    -map 0:v:0 -map 1:a:0 `
    -vf "ass=sub_tmp.ass" `
    -c:v libx264 -preset medium -crf 18 `
    -c:a aac -b:a 192k -shortest `
    $out
} finally {
  Pop-Location
  if (Test-Path $tmpAss) { Remove-Item $tmpAss -Force }
}

Write-Host "`n--- Verification pistes (ffprobe) ---"
ffprobe -v error -show_entries stream=codec_type,codec_name -of default=nw=1 $out

if (Test-Path $WordsJson) {
  Write-Host "`n--- Controle qualite (qa-check.py) ---"
  python "$root\04_WORKSPACE\L8NOVA_ENGINE\scripts\qa-check.py" $out --words $WordsJson
}
