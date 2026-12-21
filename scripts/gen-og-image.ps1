# Generates public/og-image.png (1200x630) from the same layout as public/og-image.svg.
# Social/Slack/Teams previews do not render SVG, so the PNG is the meta-tag image.
# Windows-only (System.Drawing); the committed PNG is the artifact, run on demand:
#   powershell -ExecutionPolicy Bypass -File scripts/gen-og-image.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$W = 1200; $H = 630
$bmp = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$g.Clear([System.Drawing.ColorTranslator]::FromHtml('#16181D'))

function Brush([string]$hex) {
  New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($hex))
}

# Gradient rounded square (90,90 180x180, radius 40) + white waveform.
$rect = New-Object System.Drawing.Rectangle 90, 90, 180, 180
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$r = 40
$path.AddArc($rect.X, $rect.Y, $r * 2, $r * 2, 180, 90)
$path.AddArc($rect.Right - $r * 2, $rect.Y, $r * 2, $r * 2, 270, 90)
$path.AddArc($rect.Right - $r * 2, $rect.Bottom - $r * 2, $r * 2, $r * 2, 0, 90)
$path.AddArc($rect.X, $rect.Bottom - $r * 2, $r * 2, $r * 2, 90, 90)
$path.CloseFigure()
$grad = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect,
  ([System.Drawing.ColorTranslator]::FromHtml('#0A84FF')),
  ([System.Drawing.ColorTranslator]::FromHtml('#FF9F0A')),
  ([System.Drawing.Drawing2D.LinearGradientMode]::ForwardDiagonal)
$blend = New-Object System.Drawing.Drawing2D.ColorBlend 3
$blend.Colors = @(
  [System.Drawing.ColorTranslator]::FromHtml('#0A84FF'),
  [System.Drawing.ColorTranslator]::FromHtml('#BF5AF2'),
  [System.Drawing.ColorTranslator]::FromHtml('#FF9F0A')
)
$blend.Positions = @(0.0, 0.55, 1.0)
$grad.InterpolationColors = $blend
$g.FillPath($grad, $path)

$wavePen = New-Object System.Drawing.Pen ([System.Drawing.Color]::White), 14
$wavePen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
$wavePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$wavePen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
$pts = [System.Drawing.PointF[]]@(
  (New-Object System.Drawing.PointF 115, 205),
  (New-Object System.Drawing.PointF 165, 145),
  (New-Object System.Drawing.PointF 200, 225),
  (New-Object System.Drawing.PointF 235, 120),
  (New-Object System.Drawing.PointF 265, 180)
)
$g.DrawLines($wavePen, $pts)

# Text: SVG y is the baseline, GDI+ y is the top of the layout box.
function DrawText([string]$text, [float]$x, [float]$baselineY, [float]$sizePx, [string]$hex, [bool]$bold) {
  $style = if ($bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
  $font = New-Object System.Drawing.Font 'Segoe UI', $sizePx, $style, ([System.Drawing.GraphicsUnit]::Pixel)
  $g.DrawString($text, $font, (Brush $hex), $x, ($baselineY - $sizePx))
  $font.Dispose()
}
DrawText 'Schemarick' 310 185 84 '#F5F6F8' $true
DrawText 'Electronics encyclopedia & circuit simulator' 312 245 34 '#A7ADB8' $false
DrawText '13,362 components - 78 deep articles - live simulations' 90 520 36 '#409CFF' $false

$out = Join-Path $PSScriptRoot '..\public\og-image.png'
$bmp.Save((Resolve-Path (Split-Path $out)).Path + '\og-image.png', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Host "wrote $out"
