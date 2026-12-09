' Lanza el supervisor de MiAgendaApp sin ninguna ventana visible.
' Uso: doble clic, o desde el Programador de tareas / carpeta de Inicio.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
root = fso.GetParentFolderName(WScript.ScriptFullName)
command = "powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File """ & root & "\run-hidden.ps1"""
sh.Run command, 0, False
