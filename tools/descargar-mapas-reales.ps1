# Descarga y ensambla mapas reales desde repositorios open-source en GitHub
# Uso: powershell -ExecutionPolicy Bypass -File tools\descargar-mapas-reales.ps1

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Net.Http

$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$gamesDir = Join-Path $root "web\games"
$tmpDir = Join-Path $env:TEMP "gamemaps_dl"
New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null

$http = [System.Net.Http.HttpClient]::new()
$http.DefaultRequestHeaders.Add("User-Agent", "GameMaps-Downloader/1.0")
$http.Timeout = [TimeSpan]::FromMinutes(5)

function Save-Jpeg($bmp, $outPath, [int]$quality = 88) {
    $dir = Split-Path -Parent $outPath
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
    $ep = [System.Drawing.Imaging.EncoderParameters]::new(1)
    $ep.Param[0] = [System.Drawing.Imaging.EncoderParameter]::new([System.Drawing.Imaging.Encoder]::Quality, [long]$quality)
    $bmp.Save($outPath, $codec, $ep)
}

function Stitch-Tiles($urlTemplate, $cols, $rows, $outPath, [bool]$yFirst = $false, $bgHex = "#101820") {
    $tileSize = 256
    $w = $cols * $tileSize
    $h = $rows * $tileSize
    $canvas = [System.Drawing.Bitmap]::new($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($canvas)
    $g.Clear([System.Drawing.ColorTranslator]::FromHtml($bgHex))

    $tasks = @()
    for ($x = 0; $x -lt $cols; $x++) {
        for ($y = 0; $y -lt $rows; $y++) {
            $u = $urlTemplate.Replace("{x}", "$x").Replace("{y}", "$y")
            $tasks += [PSCustomObject]@{ x = $x; y = $y; url = $u; task = $http.GetByteArrayAsync($u) }
        }
    }

    foreach ($t in $tasks) {
        try {
            $bytes = $t.task.GetAwaiter().GetResult()
            $ms = [System.IO.MemoryStream]::new($bytes)
            $img = [System.Drawing.Image]::FromStream($ms)
            $px = $t.x * $tileSize
            $py = $t.y * $tileSize
            $g.DrawImage($img, $px, $py, $tileSize, $tileSize)
            $img.Dispose()
            $ms.Dispose()
        } catch {
            # Tile ausente (borde del mapa): se deja el fondo
        }
    }

    Save-Jpeg $canvas $outPath 88
    $g.Dispose()
    $canvas.Dispose()
    $fi = Get-Item $outPath
    Write-Output "OK $outPath -> ${w}x${h} ($([math]::Round($fi.Length / 1KB)) KB)"
}

# 1. GTA IV (interactive-game-maps/grand_theft_auto_iv)
Write-Output "Descargando GTA IV..."
$gta4Path = Join-Path $gamesDir "gta4\map.jpg"
$bytes4 = $http.GetByteArrayAsync("https://raw.githubusercontent.com/interactive-game-maps/grand_theft_auto_iv/master/full_map.jpg").GetAwaiter().GetResult()
[System.IO.File]::WriteAllBytes($gta4Path, $bytes4)
$img4 = [System.Drawing.Image]::FromFile($gta4Path)
Write-Output "OK $gta4Path -> $($img4.Width)x$($img4.Height) ($([math]::Round((Get-Item $gta4Path).Length / 1KB)) KB)"
$img4.Dispose()

# 2. GTA V (CreepPork/GTAV-Maps, zoom 4: 6x6 = 1536x1536; zoom 5: 10x10 = 2560x2560)
Write-Output "Descargando y ensamblando GTA V (atlas zoom 5)..."
Stitch-Tiles "https://raw.githubusercontent.com/CreepPork/GTAV-Maps/master/atlas/5-{x}_{y}.png" 10 10 (Join-Path $gamesDir "gta5\map.jpg") $false "#0fa8d2"

# 3. KCD 1 (kingdomcomemap/kingdomcomemap.github.io, zoom 3: 8x8 = 2048x2048)
Write-Output "Descargando y ensamblando KCD 1 (zoom 3)..."
Stitch-Tiles "https://raw.githubusercontent.com/kingdomcomemap/kingdomcomemap.github.io/master/map/3_{x}_{y}.jpg" 8 8 (Join-Path $gamesDir "kcd1\map.jpg") $false "#1c1917"

# 4. The Witcher 3 - Velen & Novigrad (witcher3map/witcher3map-maps, hos_velen zoom 3: 8x8 = 2048x2048)
Write-Output "Descargando y ensamblando The Witcher 3 (Velen/Novigrad zoom 3)..."
Stitch-Tiles "https://raw.githubusercontent.com/witcher3map/witcher3map-maps/master/hos_velen/3/{x}/{y}.png" 8 8 (Join-Path $gamesDir "witcher3\map.jpg") $false "#12161c"

# 5. GTA VI (rolux/gta6map, latest.png redimensionado a max 4096px)
Write-Output "Descargando GTA VI (rolux/gta6map latest.png)..."
$gta6Raw = Join-Path $tmpDir "gta6_latest.png"
if (-not (Test-Path $gta6Raw)) {
    $bytes6 = $http.GetByteArrayAsync("https://raw.githubusercontent.com/rolux/gta6map/main/latest.png").GetAwaiter().GetResult()
    [System.IO.File]::WriteAllBytes($gta6Raw, $bytes6)
}
$src6 = [System.Drawing.Image]::FromFile($gta6Raw)
$maxDim = 4096
$scale = [Math]::Min($maxDim / $src6.Width, $maxDim / $src6.Height)
if ($scale -gt 1) { $scale = 1 }
$nw = [int][Math]::Round($src6.Width * $scale)
$nh = [int][Math]::Round($src6.Height * $scale)
$bmp6 = [System.Drawing.Bitmap]::new($nw, $nh)
$g6 = [System.Drawing.Graphics]::FromImage($bmp6)
$g6.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g6.DrawImage($src6, 0, 0, $nw, $nh)
$gta6Path = Join-Path $gamesDir "gta6\map.jpg"
Save-Jpeg $bmp6 $gta6Path 90
$g6.Dispose()
$bmp6.Dispose()
$src6.Dispose()
Write-Output "OK $gta6Path -> ${nw}x${nh} ($([math]::Round((Get-Item $gta6Path).Length / 1KB)) KB)"

$http.Dispose()
Write-Output "Listo."
