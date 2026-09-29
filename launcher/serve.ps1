# Serves the game folder on http://localhost:8765/ and opens it in the default browser.
# Uses only what ships with Windows, so nothing needs installing.
# Close this window to stop the game server.
param([int]$Port = 8765, [switch]$NoBrowser)

$root = Join-Path $PSScriptRoot 'game'
$url = "http://localhost:$Port/"

$types = @{
  '.html' = 'text/html; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.ogg'  = 'audio/ogg'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.map'  = 'application/json'
}

if (-not (Test-Path (Join-Path $root 'index.html'))) {
  Write-Host "Could not find the game files in: $root" -ForegroundColor Red
  Write-Host "Keep the 'game' folder next to this script."
  Read-Host 'Press Enter to close'
  exit 1
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
try {
  $listener.Start()
} catch {
  # The port is taken, most likely by this game already running. Just open it.
  Write-Host "The game seems to be running already. Opening it..."
  if (-not $NoBrowser) { Start-Process $url }
  exit 0
}

Write-Host ''
Write-Host '  Jeopardy: Pokemon Edition' -ForegroundColor Yellow
Write-Host "  Running at $url"
Write-Host '  Keep this window open while you play. Close it to stop.'
Write-Host ''
if (-not $NoBrowser) { Start-Process $url }

$rootFull = [System.IO.Path]::GetFullPath($root)

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  $res = $ctx.Response
  try {
    $path = [System.Uri]::UnescapeDataString($ctx.Request.Url.LocalPath)
    if ($path -eq '/') { $path = '/index.html' }
    $file = [System.IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/').Replace('/', '\')))

    # Never serve anything outside the game folder.
    if (-not $file.StartsWith($rootFull, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $file -PathType Leaf)) {
      $res.StatusCode = 404
      continue
    }

    $bytes = [System.IO.File]::ReadAllBytes($file)
    $ext = [System.IO.Path]::GetExtension($file).ToLower()
    $res.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
    $res.Headers.Add('Accept-Ranges', 'bytes')

    $start = 0
    $end = $bytes.Length - 1
    $range = $ctx.Request.Headers['Range']
    if ($range -and $range -match '^bytes=(\d*)-(\d*)$') {
      # Audio elements ask for byte ranges when playing and seeking.
      if ($Matches[1] -ne '') { $start = [int]$Matches[1] }
      if ($Matches[2] -ne '') { $end = [Math]::Min([int]$Matches[2], $bytes.Length - 1) }
      if ($Matches[1] -eq '' -and $Matches[2] -ne '') { $start = [Math]::Max(0, $bytes.Length - [int]$Matches[2]); $end = $bytes.Length - 1 }
      $res.StatusCode = 206
      $res.Headers.Add('Content-Range', "bytes $start-$end/$($bytes.Length)")
    }

    $length = $end - $start + 1
    $res.ContentLength64 = $length
    $res.OutputStream.Write($bytes, $start, $length)
  } catch {
    # A browser closing a connection early is normal; keep serving.
  } finally {
    $res.Close()
  }
}
