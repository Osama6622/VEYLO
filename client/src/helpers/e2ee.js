/**
 * VEYLO Client-Side End-to-End Encryption (E2EE)
 * Uses standard audited W3C Web Crypto primitives only:
 * - ECDH (NIST P-256) key agreement
 * - HKDF-SHA256 key derivation scoped per conversationId
 * - AES-256-GCM authenticated encryption with fresh 96-bit random IV per message
 */

const INFO_BYTES = new TextEncoder().encode('VEYLO-E2EE-v1');

function getSubtle() {
  const c = globalThis.crypto;
  if (!c?.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment');
  }
  return c;
}

export function bytesToBase64(bytes) {
  let binary = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(u8) {
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
}

export function encodePublicJwk(jwk) {
  const json = JSON.stringify(jwk);
  return bytesToBase64(new TextEncoder().encode(json));
}

export function decodePublicJwk(encoded) {
  const bytes = base64ToBytes(encoded);
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json);
}

export async function ensureUserE2EEKeys(userId, serverPublicKey = '', syncPublicKeyFn = null) {
  if (!userId) return { publicKeyEncoded: '' };
  const cryptoApi = getSubtle();
  const privStorageKey = `veylo_e2ee_priv_${userId}`;
  const pubStorageKey = `veylo_e2ee_pub_${userId}`;

  let privJson = localStorage.getItem(privStorageKey);
  let pubEncoded = localStorage.getItem(pubStorageKey);

  if (!privJson || !pubEncoded) {
    const keyPair = await cryptoApi.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits']
    );
    const privJwk = await cryptoApi.subtle.exportKey('jwk', keyPair.privateKey);
    const pubJwk = await cryptoApi.subtle.exportKey('jwk', keyPair.publicKey);
    privJson = JSON.stringify(privJwk);
    pubEncoded = encodePublicJwk(pubJwk);
    localStorage.setItem(privStorageKey, privJson);
    localStorage.setItem(pubStorageKey, pubEncoded);
  }

  if (pubEncoded !== serverPublicKey && typeof syncPublicKeyFn === 'function') {
    await syncPublicKeyFn(pubEncoded);
  }

  return { publicKeyEncoded: pubEncoded };
}

export async function deriveConversationAesKey({ conversationId, myUserId, peerPublicKeyEncoded }) {
  const cryptoApi = getSubtle();
  const privJson = localStorage.getItem(`veylo_e2ee_priv_${myUserId}`);
  if (!privJson || !peerPublicKeyEncoded) {
    throw new Error('Missing E2EE key material');
  }

  const myPrivateJwk = JSON.parse(privJson);
  const peerPublicJwk = decodePublicJwk(peerPublicKeyEncoded);

  const myPrivateKey = await cryptoApi.subtle.importKey(
    'jwk',
    myPrivateJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    ['deriveBits']
  );

  const peerPublicKey = await cryptoApi.subtle.importKey(
    'jwk',
    peerPublicJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await cryptoApi.subtle.deriveBits(
    { name: 'ECDH', public: peerPublicKey },
    myPrivateKey,
    256
  );

  const hkdfKey = await cryptoApi.subtle.importKey(
    'raw',
    sharedBits,
    'HKDF',
    false,
    ['deriveKey']
  );

  const salt = new TextEncoder().encode(String(conversationId));
  return cryptoApi.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: toArrayBuffer(salt),
      info: toArrayBuffer(INFO_BYTES),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptDirectMessage({
  conversationId,
  myUserId,
  peerPublicKeyEncoded,
  plaintext,
}) {
  const cryptoApi = getSubtle();
  const aesKey = await deriveConversationAesKey({
    conversationId,
    myUserId,
    peerPublicKeyEncoded,
  });

  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const encodedText = new TextEncoder().encode(String(plaintext));

  const encryptedBuf = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    toArrayBuffer(encodedText)
  );

  return {
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuf)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptDirectMessage({
  conversationId,
  myUserId,
  peerPublicKeyEncoded,
  ciphertext,
  iv,
}) {
  if (!ciphertext || !iv || !peerPublicKeyEncoded) return null;
  try {
    const cryptoApi = getSubtle();
    const aesKey = await deriveConversationAesKey({
      conversationId,
      myUserId,
      peerPublicKeyEncoded,
    });
    const cipherBytes = base64ToBytes(ciphertext);
    const ivBytes = base64ToBytes(iv);
    const decryptedBuf = await cryptoApi.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(ivBytes) },
      aesKey,
      toArrayBuffer(cipherBytes)
    );
    return new TextDecoder().decode(new Uint8Array(decryptedBuf));
  } catch {
    return null;
  }
}
