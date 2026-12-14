// Run locally with Node.js in a private directory. Never publish the output.
const {privateKey,publicKey}=require('node:crypto').generateKeyPairSync('rsa',{modulusLength:2048,publicExponent:65537});
const pem=privateKey.export({format:'pem',type:'pkcs8'}).trim().replace(/\n/g,'\\n');
const n=Buffer.from(publicKey.export({format:'jwk'}).n,'base64url').toString('hex');
require('node:fs').writeFileSync('PRIVATE-settings.txt','PRIVATE_KEY='+pem+'\nBRIDGE_PUBKEY_N='+n+'\n',{flag:'wx',mode:0o600});
