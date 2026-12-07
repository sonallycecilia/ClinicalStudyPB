// S4-QA-03: config plugin usado só no build de teste do E2E Mobile (CI e cópia local).
// O APK release bloqueia HTTP sem TLS, e a API de teste roda em http://10.0.2.2 (o host visto pelo emulador).
// Este plugin libera HTTP apenas para 10.0.2.2. O app.json não é alterado: o plugin entra por um
// app.config.js temporário, criado no build do E2E e apagado no final.
const path = require('path');
const fs = require('fs');

const { withAndroidManifest, withDangerousMod } = require(
  require.resolve('expo/config-plugins', { paths: [process.cwd()] }),
);

const RESOURCE_NAME = 's4qa03_network_security_config';
const XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">10.0.2.2</domain>
  </domain-config>
</network-security-config>
`;

function withS4qa03Cleartext(config) {
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const dir = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${RESOURCE_NAME}.xml`), XML);
      return modConfig;
    },
  ]);
  return withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    if (!application) throw new Error('S4-QA-03: AndroidManifest sem <application>.');
    application.$['android:networkSecurityConfig'] = `@xml/${RESOURCE_NAME}`;
    return modConfig;
  });
}

module.exports = withS4qa03Cleartext;
