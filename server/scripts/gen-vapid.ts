// (getPrivateKey() poistaa etunollat, joten täytetään 32 tavuun.)
// Generoi VAPID-avainpari Web Pushille: node server/scripts/gen-vapid.ts [mailto:osoite]
import { createECDH } from 'node:crypto';

const ecdh = createECDH('prime256v1');
ecdh.generateKeys();
const subject = process.argv[2] ?? 'mailto:admin@example.com';
console.log(`VAPID_PUBLIC_KEY=${ecdh.getPublicKey().toString('base64url')}`);
console.log(`VAPID_PRIVATE_KEY=${Buffer.from(ecdh.getPrivateKey().toString('hex').padStart(64, '0'), 'hex').toString('base64url')}`);
console.log(`VAPID_SUBJECT=${subject}`);
