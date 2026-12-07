const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const envPath = path.join(root, '.env');

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};

  return fs.readFileSync(filePath, 'utf8').split(/\r?\n/).reduce((env, line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (match) {
      let value = match[2];
      if ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      }
      env[match[1]] = value;
    }
    return env;
  }, {});
}

const envFile = readEnvFile(envPath);
const googleScriptUrl = process.env.GOOGLE_SCRIPT_URL || envFile.GOOGLE_SCRIPT_URL;
const deploymentId = process.env.DEPLOYMENT_ID || envFile.DEPLOYMENT_ID;

if (!googleScriptUrl || !deploymentId) {
  throw new Error('Set GOOGLE_SCRIPT_URL and DEPLOYMENT_ID in .env or the build environment.');
}

const url = new URL(googleScriptUrl);
if (url.protocol !== 'https:') {
  throw new Error('GOOGLE_SCRIPT_URL must use HTTPS.');
}

const config = { googleScriptUrl, deploymentId };
const outputPath = path.join(root, 'assets', 'js', 'config.js');
const output = `window.KIKUNDI_CONFIG = Object.freeze(${JSON.stringify(config)});\n`;

fs.writeFileSync(outputPath, output, 'utf8');
console.log('Generated assets/js/config.js from public API settings.');
