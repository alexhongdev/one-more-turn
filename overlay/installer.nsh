; Removes our entry from the Windows startup list and the downloaded update
; when the app is uninstalled. What the user wrote in the app is kept.
; An update also runs the uninstaller, so the entry stays in that case.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${OMT_STARTUP}"
    RMDir /r "$LOCALAPPDATA\${OMT_CACHE}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${OMT_STARTUP}"
  ${endIf}
!macroend
!macro customHeader
  !if "${PRODUCT_NAME}" == "Fate 6"
    !define OMT_STARTUP "one-more-turn-prod"
    !define OMT_CACHE "fate6-updater"
  !else
    !define OMT_STARTUP "one-more-turn-test"
    !define OMT_CACHE "fate6-test-updater"
  !endif
!macroend
