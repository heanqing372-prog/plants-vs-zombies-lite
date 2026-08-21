# Plants vs Zombies (lite) - sprite generator
# Draws PvZ-style cartoon sprites with System.Drawing, outputs transparent PNGs.
Add-Type -AssemblyName System.Drawing

$out = Join-Path $PSScriptRoot "assets"
New-Item -ItemType Directory -Force -Path $out | Out-Null

function New-Canvas([int]$w, [int]$h) {
    $bmp = New-Object System.Drawing.Bitmap($w, $h)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)
    return [pscustomobject]@{ Bmp = $bmp; G = $g }
}

function Save-Png($cv, [string]$name) {
    $cv.Bmp.Save((Join-Path $out $name), [System.Drawing.Imaging.ImageFormat]::Png)
    $cv.G.Dispose()
    $cv.Bmp.Dispose()
}

function C([int]$r, [int]$g, [int]$b) { return [System.Drawing.Color]::FromArgb(255, $r, $g, $b) }

function Fill-Ellipse($g, [double]$x, [double]$y, [double]$w, [double]$h, $color) {
    $b = New-Object System.Drawing.SolidBrush($color)
    $g.FillEllipse($b, [single]$x, [single]$y, [single]$w, [single]$h)
    $b.Dispose()
}

function Fill-Rect($g, [double]$x, [double]$y, [double]$w, [double]$h, $color) {
    $b = New-Object System.Drawing.SolidBrush($color)
    $g.FillRectangle($b, [single]$x, [single]$y, [single]$w, [single]$h)
    $b.Dispose()
}

function Fill-Poly($g, $pts, $color) {
    $b = New-Object System.Drawing.SolidBrush($color)
    $g.FillPolygon($b, $pts)
    $b.Dispose()
}

function Draw-Line($g, [double]$x1, [double]$y1, [double]$x2, [double]$y2, $color, [double]$width) {
    $p = New-Object System.Drawing.Pen($color, [single]$width)
    $p.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $p.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $g.DrawLine($p, [single]$x1, [single]$y1, [single]$x2, [single]$y2)
    $p.Dispose()
}

function Draw-Arc($g, [double]$x, [double]$y, [double]$w, [double]$h, [double]$a1, [double]$a2, $color, [double]$width) {
    $p = New-Object System.Drawing.Pen($color, [single]$width)
    $g.DrawArc($p, [single]$x, [single]$y, [single]$w, [single]$h, [single]$a1, [single]$a2)
    $p.Dispose()
}

# Draws petalCount ellipse petals evenly around (cx,cy), each rotated around the center.
function Draw-Petals($g, [double]$cx, [double]$cy, [int]$petalCount, [double]$petW, [double]$petH, [double]$dist, $color) {
    $prev = $g.Transform
    $step = 360.0 / $petalCount
    for ($i = 0; $i -lt $petalCount; $i++) {
        $t = New-Object System.Drawing.Drawing2D.Matrix
        $t.Translate([single]$cx, [single]$cy)
        $t.Rotate([single]($i * $step))
        $g.Transform = $t
        $b = New-Object System.Drawing.SolidBrush($color)
        $g.FillEllipse($b, [single](-$petW / 2), [single](-$dist - $petH / 2), [single]$petW, [single]$petH)
        $b.Dispose()
    }
    $g.Transform = $prev
}

function Draw-SimpleFace($g, [double]$cx, [double]$cy, [double]$eyeW, [double]$eyeH, [double]$eyeGap, [double]$eyeDy, $eyeColor, [switch]$Smile, [switch]$Frown) {
    Fill-Ellipse $g ($cx - $eyeGap - $eyeW / 2) ($cy + $eyeDy) $eyeW $eyeH $eyeColor
    Fill-Ellipse $g ($cx + $eyeGap - $eyeW / 2) ($cy + $eyeDy) $eyeW $eyeH $eyeColor
    if ($Smile) {
        Draw-Arc $g ($cx - 12) ($cy - 4) 24 16 25 155 (C 20 20 20) 2.5
    }
    if ($Frown) {
        Draw-Arc $g ($cx - 12) ($cy - 8) 24 16 205 335 (C 20 20 20) 2.5
    }
}

# ============ Sunflower (96x112) ============
function New-Sunflower([double]$swayX, [double]$swayY) {
    $cv = New-Canvas 96 112
    $g = $cv.G
    $stem = C 58 150 42
    Draw-Line $g (48 + $swayX * 0.3) 78 (48 + $swayX * 0.3) 108 $stem 9
    # leaves
    Fill-Ellipse $g (26 + $swayX * 0.2) 82 28 13 (C 96 180 62)
    Fill-Ellipse $g (44 + $swayX * 0.2) 88 28 13 (C 76 160 50)
    # petals
    Draw-Petals $g (48 + $swayX) (44 + $swayY) 13 20 34 26 (C 255 214 42)
    Draw-Petals $g (48 + $swayX) (44 + $swayY) 13 12 24 26 (C 255 196 30)
    # disk
    Fill-Ellipse $g (26 + $swayX) (22 + $swayY) 44 44 (C 124 78 38)
    Fill-Ellipse $g (32 + $swayX) (28 + $swayY) 32 32 (C 98 60 28)
    # face
    Draw-SimpleFace $g (48 + $swayX) (40 + $swayY) 5.5 8 8.5 0 (C 30 20 10) -Smile
    return $cv
}
$cv = New-Sunflower 0 0;   Save-Png $cv "sunflower_0.png"
$cv = New-Sunflower 3 2.5; Save-Png $cv "sunflower_1.png"

# ============ Peashooter (96x104), tubeLen controls recoil ============
function New-Peashooter([double]$headOff, [double]$tubeLen, $headColor, $darkColor, $eyeColor) {
    $cv = New-Canvas 96 104
    $g = $cv.G
    $stem = $darkColor
    Draw-Line $g 48 62 48 100 $stem 9
    Fill-Ellipse $g 28 78 26 13 (C 96 180 62)
    Fill-Ellipse $g 48 84 26 13 (C 76 160 50)
    # mouth tube
    Fill-Rect $g (56 + $headOff) 42 (36 + $tubeLen) 18 $headColor
    Fill-Ellipse $g (52 + $headOff) 38 18 26 $headColor
    Fill-Ellipse $g (88 + $headOff + $tubeLen) 38 20 26 $darkColor
    # head
    Fill-Ellipse $g (14 + $headOff) 20 64 64 $headColor
    Fill-Ellipse $g (20 + $headOff) 26 52 52 (C 255 255 255)
    # eyes
    Fill-Ellipse $g (28 + $headOff) 36 16 18 $eyeColor
    Fill-Ellipse $g (50 + $headOff) 36 16 18 $eyeColor
    Fill-Ellipse $g (32 + $headOff) 40 8 10 (C 20 20 20)
    Fill-Ellipse $g (54 + $headOff) 40 8 10 (C 20 20 20)
    # angry brows
    Draw-Line $g (28 + $headOff) 33 (42 + $headOff) 36 (C 40 90 30) 3
    Draw-Line $g (70 + $headOff) 36 (56 + $headOff) 33 (C 40 90 30) 3
    return $cv
}
$cv = New-Peashooter 0 8 (C 88 190 70) (C 60 150 46) (C 250 255 240); Save-Png $cv "peashooter_0.png"
$cv = New-Peashooter 3 0 (C 88 190 70) (C 60 150 46) (C 250 255 240); Save-Png $cv "peashooter_1.png"

# ============ Snow pea (same shape, different palette) ============
$cv = New-Peashooter 0 8 (C 110 205 205) (C 60 160 165) (C 220 250 250); Save-Png $cv "snowpea_0.png"
$cv = New-Peashooter 3 0 (C 110 205 205) (C 60 160 165) (C 220 250 250); Save-Png $cv "snowpea_1.png"

# ============ Wall-nut (92x88) ============
$cv = New-Canvas 92 88
$g = $cv.G
Fill-Ellipse $g 6 6 80 80 (C 176 131 79)      # shell
Fill-Ellipse $g 14 14 64 64 (C 214 176 127)   # inner
Draw-Line $g 46 14 46 22 (C 120 85 45) 3      # top crack
Draw-Line $g 40 16 46 22 (C 120 85 45) 3
Draw-Line $g 46 22 52 30 (C 120 85 45) 3
Draw-SimpleFace $g 46 44 7 11 10 0 (C 70 45 20) -Frown
Fill-Ellipse $g 26 66 12 6 (C 110 80 45)
Fill-Ellipse $g 54 66 12 6 (C 110 80 45)
Save-Png $cv "wallnut.png"

# ============ Zombie (96x122), legSwap alternates walk frames ============
function New-Zombie([switch]$legSwap, [switch]$Cone) {
    $cv = New-Canvas 96 122
    $g = $cv.G
    $skin = C 150 170 110
    $suit = C 104 88 62
    $pants = C 72 66 58
    $shoe = C 45 40 35
    # legs
    if ($legSwap) {
        Fill-Rect $g 34 84 13 28 $pants
        Fill-Rect $g 50 84 13 28 $pants
        Fill-Ellipse $g 30 108 19 9 $shoe
        Fill-Ellipse $g 46 108 19 9 $shoe
    } else {
        Fill-Rect $g 50 84 13 28 $pants
        Fill-Rect $g 34 84 13 28 $pants
        Fill-Ellipse $g 46 108 19 9 $shoe
        Fill-Ellipse $g 30 108 19 9 $shoe
    }
    # body
    Fill-Rect $g 31 54 35 36 $suit
    Fill-Rect $g 35 60 27 6 (C 84 72 50)      # collar area
    Fill-Poly $g ([System.Drawing.PointF[]]@((New-Object System.Drawing.PointF(43,60)), (New-Object System.Drawing.PointF(53,60)), (New-Object System.Drawing.PointF(48,74)))) (C 150 46 46)  # red tie
    # arms reaching forward
    Fill-Rect $g 12 58 22 9 $suit
    Fill-Rect $g 12 74 22 9 $suit
    Fill-Ellipse $g 8 56 12 12 $skin
    Fill-Ellipse $g 8 72 12 12 $skin
    if ($Cone) {
        # traffic cone (drawn first, base overlapped by head)
        Fill-Poly $g ([System.Drawing.PointF[]]@((New-Object System.Drawing.PointF(30,24)), (New-Object System.Drawing.PointF(66,24)), (New-Object System.Drawing.PointF(48,0)))) (C 232 137 58)
        Draw-Line $g 30 24 48 0 (C 178 100 34) 2
        Draw-Line $g 48 0 66 24 (C 178 100 34) 2
    }
    # head
    Fill-Ellipse $g 26 20 44 46 $skin
    # eyes
    Fill-Ellipse $g 33 32 8 10 (C 30 30 28)
    Fill-Ellipse $g 52 32 8 10 (C 30 30 28)
    Fill-Ellipse $g 35 34 3 4 (C 220 230 200)
    Fill-Ellipse $g 54 34 3 4 (C 220 230 200)
    # mouth
    Fill-Ellipse $g 36 46 24 14 (C 45 40 30)
    Fill-Rect $g 39 46 4 5 (C 240 240 235)
    Fill-Rect $g 45 46 4 5 (C 240 240 235)
    Fill-Rect $g 51 46 4 5 (C 240 240 235)
    return $cv
}
$cv = New-Zombie -legSwap;              Save-Png $cv "zombie_0.png"
$cv = New-Zombie -legSwap:$false;       Save-Png $cv "zombie_1.png"
$cv = New-Zombie -legSwap -Cone;        Save-Png $cv "zombie_cone_0.png"
$cv = New-Zombie -legSwap:$false -Cone; Save-Png $cv "zombie_cone_1.png"

# ============ Sun (76x76) ============
$cv = New-Canvas 76 76
$g = $cv.G
Draw-Petals $g 38 38 12 16 30 24 (C 255 198 26)
Fill-Ellipse $g 14 14 48 48 (C 255 217 59)
Fill-Ellipse $g 20 20 36 36 (C 255 228 92)
Draw-SimpleFace $g 38 37 5 8 9 1 (C 180 120 20) -Smile
Save-Png $cv "sun.png"

Write-Host "Sprites generated:"
Get-ChildItem $out | Select-Object Name, Length
