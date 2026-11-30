#!/bin/sh
# Tests scripts/regulus-plugin-check.sh with a fake release served from files:
# the package holds a shell script that stands for `regulus`.
#
# Usage: scripts/test-regulus-plugin-check.sh
set -eu

here=$(cd "$(dirname "$0")" && pwd)
script=$here/regulus-plugin-check.sh
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failures=0
n=0

case $(uname -m) in
x86_64 | amd64) arch=amd64 ;;
aarch64 | arm64) arch=arm64 ;;
*) echo "skip: no package name for $(uname -m)"; exit 0 ;;
esac

# A release with the fake regulus: `plugin check DIR` fails when DIR holds a
# file named bad; `verify-release` fails when $work/verify-fails exists.
release() { # release VERSION
	d=$work/rel/v$1
	mkdir -p "$d" "$work/pkg-$1"
	cat >"$work/pkg-$1/regulus" <<FAKE
#!/bin/sh
case "\$1" in
verify-release) [ ! -e "$work/verify-fails" ] ;;
plugin) shift; [ "\$1" = check ] || exit 2; shift; [ ! -e "\$1/bad" ] ;;
*) exit 2 ;;
esac
FAKE
	chmod +x "$work/pkg-$1/regulus"
	tar -czf "$d/regulus_$1_linux_$arch.tar.gz" -C "$work/pkg-$1" regulus
	(cd "$d" && sha256sum "regulus_$1_linux_$arch.tar.gz" | sed 's/ \*/  /' >checksums.txt)
	echo '{}' >"$d/checksums.txt.sigstore.json"
}

# expect NAME WANT_STATUS VERSION_LINE DIR...
expect() {
	n=$((n + 1))
	name=$1 want=$2 pin=$3
	shift 3
	printf '%s\n' "$pin" >"$work/pin"
	set +e
	REGULUS_VERSION_FILE=$work/pin REGULUS_RELEASE_BASE_URL=file://$work/rel sh "$script" "$@" >"$work/out" 2>&1
	got=$?
	set -e
	if [ "$got" -ne "$want" ]; then
		echo "FAIL $n: $name: status $got, want $want"
		sed 's/^/    /' "$work/out"
		failures=$((failures + 1))
	fi
}

mkdir -p "$work/good" "$work/bad"
touch "$work/bad/bad"
release 0.5.0
release 0.5.1-beta.1

expect "no release named" 0 "# nothing yet" "$work/good"
expect "an empty file" 0 "" "$work/good"
expect "a good plugin" 0 "0.5.0" "$work/good"
expect "a prerelease with a comment" 0 "0.5.1-beta.1  # first with the command" "$work/good"
expect "a refused plugin" 1 "0.5.0" "$work/bad"
expect "one refused among several" 1 "0.5.0" "$work/good" "$work/bad"
expect "not a version" 1 "latest" "$work/good"
expect "a leading v" 1 "v0.5.0" "$work/good"
expect "a release that does not exist" 1 "0.9.9" "$work/good"
expect "no directory" 2 "0.5.0"

touch "$work/verify-fails"
expect "a signature that does not verify" 1 "0.5.0" "$work/good"
rm "$work/verify-fails"

echo "tampered package" >>"$work/rel/v0.5.0/regulus_0.5.0_linux_$arch.tar.gz"
expect "a package that does not match checksums.txt" 1 "0.5.0" "$work/good"

if [ "$failures" -ne 0 ]; then
	echo "$failures of $n cases failed"
	exit 1
fi
echo "regulus-plugin-check: $n cases ok"
