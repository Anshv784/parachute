#!/usr/bin/env bash
# Build (SBPF v3: devnet only deploys v3 since SIMD-0500) + IDL + deploy to devnet.
set -eo pipefail
cd "$(dirname "$0")/.."
PROGRAM=FRkWfzj2fGRPxugAwNvjqsg4miiMXTELqRFCKXTZGfKw
KEY=~/.config/solana/parachute-devnet.json
cargo build-sbf --tools-version v1.53 --arch v3
anchor idl build -o target/idl/parachute.json
cp target/idl/parachute.json app/src/idl/
rm -rf target/debug
solana program deploy target/deploy/parachute.so --program-id $PROGRAM -k $KEY -u https://api.devnet.solana.com --max-sign-attempts 60
solana program close --buffers -k $KEY -u devnet >/dev/null 2>&1 || true
solana program dump $PROGRAM /tmp/parachute_dump.so -u devnet >/dev/null
python3 -c "import sys; a=open('/tmp/parachute_dump.so','rb').read(); b=open('target/deploy/parachute.so','rb').read(); sys.exit(0 if a[:len(b)]==b else 1)" && echo "deployed program matches the build"
