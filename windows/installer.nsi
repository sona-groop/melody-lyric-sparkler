; SPDX-License-Identifier: AGPL-3.0-or-later
; Copyright (C) 2026 Carol and Josh (jhdrummer3).
Unicode true
!include "MUI2.nsh"
Name "Melody Sparkler"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\Melody Sparkler"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define UKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\MelodySparkler"
!define MUI_ICON "${SRC}/resources/app/icon.ico"
!insertmacro MUI_PAGE_LICENSE "${SRC}/LICENSE-MELODY-SPARKLER.txt"
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\MelodySparkler.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  ; The app was called Song Spark before 1.2.0, Song Shaker before 1.5.0, Song Sparks before 1.6.0, Sparkling Song Studio before 1.7.0, and Melody Lyric Sparkler before 1.9.0: take away the old program and its shortcuts.
  ; Songs and settings (in AppData\Roaming\Song Spark) stay, and Melody Sparkler uses them.
  Delete "$SMPROGRAMS\Song Spark.lnk"
  Delete "$DESKTOP\Song Spark.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Song Spark"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SongSpark"
  Delete "$SMPROGRAMS\Song Shaker.lnk"
  Delete "$DESKTOP\Song Shaker.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Song Shaker"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SongShaker"
  Delete "$SMPROGRAMS\Song Sparks.lnk"
  Delete "$DESKTOP\Song Sparks.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Song Sparks"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SongSparks"
  Delete "$SMPROGRAMS\Sparkling Song Studio.lnk"
  Delete "$DESKTOP\Sparkling Song Studio.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Sparkling Song Studio"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\SparklingSongStudio"
  Delete "$SMPROGRAMS\Melody Lyric Sparkler.lnk"
  Delete "$DESKTOP\Melody Lyric Sparkler.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Melody Lyric Sparkler"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\MelodyLyricSparkler"
  SetOutPath "$INSTDIR"
  File /r "${SRC}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\Melody Sparkler.lnk" "$INSTDIR\MelodySparkler.exe" "" "$INSTDIR\resources\app\icon.ico"
  CreateShortcut "$DESKTOP\Melody Sparkler.lnk" "$INSTDIR\MelodySparkler.exe" "" "$INSTDIR\resources\app\icon.ico"
  WriteRegStr HKCU "${UKEY}" "DisplayName" "Melody Sparkler"
  WriteRegStr HKCU "${UKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\Melody Sparkler.lnk"
  Delete "$DESKTOP\Melody Sparkler.lnk"
  RMDir /r "$LOCALAPPDATA\Programs\Melody Sparkler"
  DeleteRegKey HKCU "${UKEY}"
SectionEnd
