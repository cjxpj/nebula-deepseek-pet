param([string]$Output)
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.OpenFileDialog
$dialog.Title = 'Select Image'
$dialog.Filter = 'Images|*.png;*.jpg;*.jpeg;*.gif;*.bmp;*.webp|All Files|*.*'
if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    [System.IO.File]::WriteAllText($Output, $dialog.FileName, [System.Text.Encoding]::UTF8)
}
