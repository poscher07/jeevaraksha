const { withMainActivity } = require('expo/config-plugins')

const getRefreshRateRequest = (language, indent) => {
  const nestedIndent = `${indent}  `

  if (language === 'kt') {
    return [
      `${indent}if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {`,
      `${nestedIndent}window.decorView.post {`,
      `${nestedIndent}  val display = window.decorView.display`,
      `${nestedIndent}  val preferredMode = display?.supportedModes?.maxByOrNull { it.refreshRate }`,
      `${nestedIndent}  if (preferredMode != null) {`,
      `${nestedIndent}    window.setPreferredDisplayModeId(preferredMode.modeId)`,
      `${nestedIndent}  }`,
      `${nestedIndent}}`,
      `${indent}}`,
    ].join('\n')
  }

  if (language === 'java') {
    return [
      `${indent}if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {`,
      `${nestedIndent}window.getDecorView().post(() -> {`,
      `${nestedIndent}  android.view.Display display = window.getDecorView().getDisplay();`,
      `${nestedIndent}  if (display != null) {`,
      `${nestedIndent}    android.view.Display.Mode preferredMode = null;`,
      `${nestedIndent}    for (android.view.Display.Mode mode : display.getSupportedModes()) {`,
      `${nestedIndent}      if (preferredMode == null || mode.getRefreshRate() > preferredMode.getRefreshRate()) {`,
      `${nestedIndent}        preferredMode = mode;`,
      `${nestedIndent}      }`,
      `${nestedIndent}    }`,
      `${nestedIndent}    if (preferredMode != null) {`,
      `${nestedIndent}      window.setPreferredDisplayModeId(preferredMode.getModeId());`,
      `${nestedIndent}    }`,
      `${nestedIndent}  }`,
      `${nestedIndent}});`,
      `${indent}}`,
    ].join('\n')
  }

  throw new Error(`Unsupported MainActivity language: ${language}`)
}

module.exports = function withHighRefreshRate(config) {
  return withMainActivity(config, (config) => {
    const { contents, language } = config.modResults
    if (contents.includes('setPreferredDisplayModeId')) return config

    const onCreateCall = contents.match(/^([ \t]*)super\.onCreate\([^)]*\);?/m)
    if (!onCreateCall) {
      throw new Error(
        'Unable to configure the high refresh rate: MainActivity onCreate was not found.'
      )
    }

    const injectedCode = getRefreshRateRequest(language, onCreateCall[1])
    config.modResults.contents = contents.replace(
      onCreateCall[0],
      `${onCreateCall[0]}\n${injectedCode}`
    )
    return config
  })
}
