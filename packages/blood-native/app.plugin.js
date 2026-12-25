const {
  createRunOncePlugin,
  withAndroidManifest,
  withGradleProperties,
  withPodfileProperties,
  withXcodeProject,
} = require('expo/config-plugins')
const { name, version } = require('./package.json')

const IOS = '17.0'
const ANDROID = 28

const atLeast = (value, floor) => (Number.parseFloat(value ?? '0') >= Number.parseFloat(floor) ? value : floor)

function withIos(config) {
  config = withPodfileProperties(config, (next) => {
    next.modResults['ios.deploymentTarget'] = atLeast(next.modResults['ios.deploymentTarget'], IOS)
    return next
  })
  return withXcodeProject(config, (next) => {
    for (const entry of Object.values(next.modResults.pbxXCBuildConfigurationSection())) {
      const settings = entry.buildSettings
      if (!settings?.IPHONEOS_DEPLOYMENT_TARGET) continue
      settings.IPHONEOS_DEPLOYMENT_TARGET = atLeast(settings.IPHONEOS_DEPLOYMENT_TARGET, IOS)
    }
    return next
  })
}

function setProperty(properties, key, value) {
  const found = properties.find((item) => item.type === 'property' && item.key === key)
  if (found) found.value = value
  else properties.push({ type: 'property', key, value })
}

function withAndroid(config) {
  config = withGradleProperties(config, async (next) => {
    const found = next.modResults.find((item) => item.key === 'android.minSdkVersion')
    setProperty(next.modResults, 'android.minSdkVersion', String(atLeast(found?.value, ANDROID)))
    const { openProject } = await import('./tools/project.mjs')
    const { engine } = openProject(next.modRequest.projectRoot).options
    if (engine === 'native') setProperty(next.modResults, 'reactNativeArchitectures', 'arm64-v8a')
    return next
  })
  return withAndroidManifest(config, (next) => {
    for (const activity of next.modResults.manifest.application?.[0]?.activity ?? []) {
      const changes = activity.$['android:configChanges']
      if (changes && !changes.split('|').includes('fontScale')) activity.$['android:configChanges'] = `${changes}|fontScale`
    }
    return next
  })
}

module.exports = createRunOncePlugin((config) => withAndroid(withIos(config)), name, version)
