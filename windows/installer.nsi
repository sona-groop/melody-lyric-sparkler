; SPDX-License-Identifier: AGPL-3.0-or-later
; Copyright (C) 2026 Carol and Josh (jhdrummer3).
Unicode true
!include "MUI2.nsh"
Name "Song Spark"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Song Spark"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\SongSpark"
!define MUI_ICON "${SRC}/resources/app/icon.ico"
!insertmacro MUI_PAGE_LICENSE "${SRC}/LICENSE-SONG-SPARK.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\SongSpark.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Song Spark.lnk" "$INSTDIR\SongSpark.exe" "" "$INSTDIR\resources\app\icon.ico"
  CreateShortcut "$DESKTOP\Song Spark.lnk" "$INSTDIR\SongSpark.exe" "" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "Song Spark"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Song Spark.lnk"
  Delete "$DESKTOP\Song Spark.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Song Spark"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd
