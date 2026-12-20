param([string]$Output)
Add-Type -AssemblyName System.Windows.Forms
$dialog = New-Object System.Windows.Forms.OpenFileDialog
$dialog.Title = 'Select Audio'
$dialog.Filter = 'Audio|*.wav;*.mp3;*.ogg;*.flac;*.m4a;*.aac|All Files|*.*'
if ($dialog.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    [System.IO.File]::WriteAllText($Output, $dialog.FileName, [System.Text.Encoding]::UTF8)
}
