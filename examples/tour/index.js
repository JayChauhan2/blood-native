import { services } from 'blood-native'
import 'blood-native/entry'

services.add('fonts', { load: () => require('expo-font').loadAsync({ Anton: require('./assets/Anton.ttf') }) })
services.add('heart', {
  addListener(_, run) {
    let beats = 0
    const timer = setInterval(() => run(++beats), 800)
    return { remove: () => clearInterval(timer) }
  },
})
