# Generate README preview image: composite a gameplay scene from real sprites
Add-Type -AssemblyName System.Drawing

$assets = "D:\Select\pvz-demo\assets"
$bmp = New-Object System.Drawing.Bitmap(1000, 600)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias

function LoadImg($name) { return [System.Drawing.Image]::FromFile((Join-Path $assets $name)) }

# top bar
$g.FillRectangle((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,61,42,24))), 0, 0, 1000, 64)

# lawn checker
$LAWN_X = 220; $COLS = 9; $ROWS = 5
$COLW = (1000 - 220) / 9; $ROWH = (600 - 64) / 5
for ($r = 0; $r -lt $ROWS; $r++) {
  for ($c = 0; $c -lt $COLS; $c++) {
    $color = if (($c + $r) % 2 -eq 0) { [System.Drawing.Color]::FromArgb(255,139,195,74) } else { [System.Drawing.Color]::FromArgb(255,156,204,101) }
    $g.FillRectangle((New-Object System.Drawing.SolidBrush($color)), ($LAWN_X + $c * $COLW), (64 + $r * $ROWH), ($COLW + 1), ($ROWH + 1))
  }
}

# house
$g.FillRectangle((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,239,233,216))), 0, 64, 220, 536)
$g.FillRectangle((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,109,76,47))), 140, 324, 72, 276)

# suns
$sun = LoadImg "sun.png"
$g.DrawImage($sun, 470, 70, 60, 60)
$g.DrawImage($sun, 700, 240, 60, 60)

# plants
function PlacePlant($img, $col, $row, $w, $h) {
  $x = 220 + $col * ((1000 - 220) / 9) + ((1000 - 220) / 9) / 2
  $y = 64 + $row * ((600 - 64) / 5) + ((600 - 64) / 5) / 2
  $g.DrawImage($img, [single]($x - $w / 2), [single]($y - $h + 14), [single]$w, [single]$h)
}
PlacePlant (LoadImg "sunflower_0.png") 1 1 78 84
PlacePlant (LoadImg "sunflower_0.png") 1 3 78 84
PlacePlant (LoadImg "peashooter_0.png") 3 1 78 84
PlacePlant (LoadImg "peashooter_0.png") 3 3 78 84
PlacePlant (LoadImg "snowpea_0.png") 4 2 78 84
PlacePlant (LoadImg "wallnut.png") 2 2 78 84

# peas
$peaBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,102,187,58))
foreach ($px in @(470, 560, 650)) { $g.FillEllipse($peaBrush, $px, 200, 12, 12) }
$iceBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,174,230,242))
$g.FillEllipse($iceBrush, 530, 415, 12, 12)

# zombies
$z0 = LoadImg "zombie_0.png"; $z1 = LoadImg "zombie_cone_0.png"
$g.DrawImage($z0, 690, 150, 92, 112)
$g.DrawImage($z1, 780, 360, 92, 112)
$g.FillRectangle((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(200,0,0,0))), 714, 140, 44, 6)
$g.FillRectangle((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,217,83,79))), 714, 140, 22, 6)

# cards
$sun2 = LoadImg "sunflower_0.png"; $pea2 = LoadImg "peashooter_0.png"; $sn2 = LoadImg "snowpea_0.png"; $wn2 = LoadImg "wallnut.png"
foreach ($pair in @(@($sun2,10),@($pea2,110),@($sn2,210),@($wn2,310))) {
  $g.FillRectangle((New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255,122,91,57))), $pair[1], 3, 86, 58)
  $g.DrawImage($pair[0], ($pair[1] + 23), 6, 40, 44)
}

# caption
$font = New-Object System.Drawing.Font("Microsoft YaHei", 14, [System.Drawing.FontStyle]::Bold)
$g.DrawString("PVZ Lite - gameplay preview (procedurally generated sprites)", $font, (New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)), 230, 570)

$bmp.Save("D:\Select\pvz-demo\preview.png", [System.Drawing.Imaging.ImageFormat]::Png)
Write-Host "preview.png generated"
$g.Dispose(); $bmp.Dispose()
