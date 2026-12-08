import type { CapacitorConfig } from '@capacitor/cli';

const isAdminTarget = process.env.CAP_APP_TARGET === 'admin';

const config: CapacitorConfig = {
  appId: isAdminTarget ? 'org.fuelfinder.admin' : 'org.fuelfinder.app',
  appName: isAdminTarget ? 'FF Admin' : 'Fuel Finder',
  webDir: 'build',
  ...(isAdminTarget ? { server: { androidScheme: 'https' } } : {}),
};

export default config;
