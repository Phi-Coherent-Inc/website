// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Phi-Coherent Inc.
//
// phi_crypt_loader.mjs — loads the φCrypt WASM demo module that suits this engine.
//
// The build ships two modules with the same API (see web/CMakeLists.txt):
//   phi_crypt.js       createPhiCrypt      portable φSHAKE-W permutation, loads on every engine
//   phi_crypt_simd.js  createPhiCryptSimd  WebAssembly SIMD128 φSHAKE-W permutation, needs SIMD128
// A module containing SIMD128 instructions fails to validate on an engine without SIMD128, so the choice is
// made here, before either file is fetched.
//
//   import { loadPhiCrypt } from './phi_crypt_loader.mjs';
//   const M = await loadPhiCrypt();      // same API either way
//   M.phiCryptModule                     // 'simd' | 'portable' (read-only)

// A minimal hand-written module whose only instruction beyond i32.const is one SIMD128 instruction. Decoded:
//   00 61 73 6d  01 00 00 00     magic "\0asm", version 1
//   01 05 01 60 00 01 7b         type section (id 1, 5 bytes): 1 type, func () -> (v128)
//   03 02 01 00                  function section (id 3, 2 bytes): 1 function of type 0
//   0a 08 01 06 00               code section (id 10, 8 bytes): 1 body of 6 bytes, 0 local groups
//   41 00                          i32.const 0
//   fd 0f                          i8x16.splat      (the SIMD128 instruction; opcode 0xFD 0x0F, not a relaxed-SIMD one)
//   0b                             end
// WebAssembly.validate returns true exactly when the engine accepts SIMD128. The function need not be exported or
// called: validate type-checks every function body. An engine without SIMD128 rejects this module already at the type
// section, because 0x7b (v128) is an unknown value type there, and in any case at opcode 0xFD.
export const SIMD_PROBE = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x08, 0x01, 0x06, 0x00, 0x41, 0x00, 0xfd, 0x0f, 0x0b,
]);

// Evaluated at every call (not cached), so a test can stub WebAssembly.validate.
export function simdSupported() {
  try { return typeof WebAssembly === 'object' && WebAssembly.validate(SIMD_PROBE) === true; } catch { return false; }
}

// baseUrl: URL of the directory holding the two modules (default: the directory of this file).
export async function loadPhiCrypt({ baseUrl = new URL('./', import.meta.url) } = {}) {
  const base = baseUrl instanceof URL ? baseUrl : new URL(String(baseUrl));
  const load = async (file) => (await import(new URL(file, base).href)).default();
  let M, which;
  if (simdSupported()) {
    try { M = await load('phi_crypt_simd.js'); which = 'simd'; }
    catch (e) { console.warn('phi_crypt: the SIMD module did not load, using the portable one:', e); }
  }
  if (!M) { M = await load('phi_crypt.js'); which = 'portable'; }
  Object.defineProperty(M, 'phiCryptModule', { value: which, enumerable: true, writable: false, configurable: false });
  return M;
}
