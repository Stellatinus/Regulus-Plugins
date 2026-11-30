#!/bin/sh
# Runs `regulus plugin check` of the Regulus release named in
# tools/regulus-version on plugin directories, so that CI applies the hub's own
# manifest rules instead of a copy of them (Stellatinus/Regulus#500).
#
# Usage: scripts/regulus-plugin-check.sh DIR...
#
# It downloads the release's package for this machine, checks it against the
# release's checksums.txt, checks the signature of checksums.txt with the
# package's own `regulus verify-release` (the same check install.sh makes; it
# proves the files are the release workflow's only if the package is honest, so
# it is no stronger than that), and runs the command. It exits 0 when every
# directory is accepted, 1 when one is refused or the release cannot be got and
# checked, and 2 on a wrong command line. When tools/regulus-version names no
# release it says so and exits 0: the check is not on yet.
#
# Environment (for the tests): REGULUS_VERSION_FILE (the file to read) and
# REGULUS_RELEASE_BASE_URL (default https://github.com/Stellatinus/Regulus/releases/download).
set -eu

here=$(cd "$(dirname "$0")" && pwd)
pin_file=${REGULUS_VERSION_FILE:-$here/../tools/regulus-version}
base=${REGULUS_RELEASE_BASE_URL:-https://github.com/Stellatinus/Regulus/releases/download}

die() {
	echo "regulus-plugin-check: $*" >&2
	exit 1
}

[ "$#" -gt 0 ] || { echo "usage: $0 DIR..." >&2; exit 2; }
[ -f "$pin_file" ] || die "$pin_file does not exist"

version=$(sed 's/#.*//' "$pin_file" | tr -d ' \t\r' | grep . | head -n 1 || true)
if [ -z "$version" ]; then
	echo "regulus-plugin-check: $pin_file names no Regulus release yet; skipped (pluginctl's copy of the rules still runs)"
	exit 0
fi
printf '%s\n' "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+(-(alpha|beta)\.[0-9]+)?$' ||
	die "'$version' in $pin_file is not a release version such as 0.5.0 or 0.5.0-beta.1"

case $(uname -m) in
x86_64 | amd64) arch=amd64 ;;
aarch64 | arm64) arch=arm64 ;;
*) die "no Regulus package for $(uname -m)" ;;
esac
tag=v$version
name=regulus_${version}_linux_${arch}.tar.gz

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
proto='=https'
[ -z "${REGULUS_RELEASE_BASE_URL:-}" ] || proto='=all'
fetch() { curl -fsSL --proto "$proto" --tlsv1.2 --retry 3 -o "$2" "$1" || die "could not download $1"; }

fetch "$base/$tag/checksums.txt" "$work/checksums.txt"
fetch "$base/$tag/checksums.txt.sigstore.json" "$work/checksums.txt.sigstore.json"
fetch "$base/$tag/$name" "$work/$name"

line=$(grep "  $name\$" "$work/checksums.txt" || true)
[ -n "$line" ] || die "$name is not listed in checksums.txt of $tag"
want=${line%% *}
got=$(sha256sum "$work/$name" | cut -d ' ' -f 1)
[ "$want" = "$got" ] || die "$name does not match checksums.txt of $tag"

mkdir "$work/pkg"
tar -xzf "$work/$name" -C "$work/pkg"
regulus=$(find "$work/pkg" -type f -name regulus | head -n 1)
[ -n "$regulus" ] || die "$name holds no regulus executable"
chmod +x "$regulus"
"$regulus" verify-release --tag "$tag" "$work/checksums.txt" "$work/checksums.txt.sigstore.json" >/dev/null 2>&1 ||
	die "the signature of checksums.txt is not valid for the release workflow at $tag"

status=0
for dir in "$@"; do
	"$regulus" plugin check "$dir" || {
		rc=$?
		[ "$rc" -ne 2 ] || die "Regulus $version answered with a usage error: does it have 'regulus plugin check'? Name a release that does in $pin_file"
		status=1
	}
done
exit "$status"
