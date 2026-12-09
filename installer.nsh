; Cria a pasta de dados em C:\ProgramData\SistemaOS e libera gravação para os usuários do Windows.
; (desinstalar o programa NÃO apaga essa pasta)
!macro customInstall
  ReadEnvStr $0 "ProgramData"
  StrCmp $0 "" 0 +2
  StrCpy $0 "C:\ProgramData"
  CreateDirectory "$0\SistemaOS"
  nsExec::Exec 'icacls "$0\SistemaOS" /grant *S-1-5-32-545:(OI)(CI)M /T'
!macroend
