import type { CapacitorConfig } from '@capacitor/cli'

// When we go to the App Store: `npm run build && npx cap add ios && npx cap open ios`
const config: CapacitorConfig = {
  appId: 'com.knickstape.app',
  appName: 'Knicks Tape',
  webDir: 'dist',
  ios: {
    contentInset: 'never',
    backgroundColor: '#07101d',
    preferredContentMode: 'mobile',
  },
}

export default config
