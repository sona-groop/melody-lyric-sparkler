; SPDX-License-Identifier: AGPL-3.0-or-later
; Copyright (C) 2026 Carol and Josh (jhdrummer3).
Unicode true
!include "MUI2.nsh"
Name "Song Sparks"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Song Sparks"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SongSparks"
!define MUI_ICON "${SRC}/resources/app/icon.ico"
!insertmacro MUI_PAGE_LICENSE "${SRC}/LICENSE-SONG-SPARKS.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\SongSparks.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  ; The app was called Song Spark before 1.2.0, and Song Shaker before 1.5.0: take away the old program and its shortcuts.
  ; Songs and settings (in AppData\Roaming\Song Spark) stay, and Song Sparks uses them.
  Delete "$SMPROGRAMS\Song Spark.lnk"
  Delete "$DESKTOP\Song Spark.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Song Spark"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SongSpark"
  Delete "$SMPROGRAMS\Song Shaker.lnk"
  Delete "$DESKTOP\Song Shaker.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Song Shaker"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SongShaker"
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Song Sparks.lnk" "$INSTDIR\SongSparks.exe" "" "$INSTDIR\resources\app\icon.ico"
  CreateShortcut "$DESKTOP\Song Sparks.lnk" "$INSTDIR\SongSparks.exe" "" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "Song Sparks"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Song Sparks.lnk"
  Delete "$DESKTOP\Song Sparks.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Song Sparks"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd
