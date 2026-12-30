#!/usr/bin/env bash
# Linux CI only. Five isolated network namespaces with no outside connection.
# Browser A -> its own home gateway -> transit <- second gateway <- Browser B.
# All forwarding, address translation and test links exist inside the fixture.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${WOB_RUNNER:-}" = github-hosted
case "$1" in
 networks) export WOB_ROUTE=stun ;;
 restrictive) export WOB_ROUTE=turn ;;
 *) exit 2 ;;
esac
dir=$(mktemp -d)
base="wob-$$"
export WOB_NET="$base"
cleanup() {
 for n in a b ra rb transit; do
   sudo -n ip netns del "$base-$n" 2>/dev/null || true
 done
}
trap cleanup EXIT
in_net() {
 local n=$1
 shift
 sudo -n ip netns exec "$base-$n" "$@"
}
for n in a b ra rb transit; do
 sudo -n ip netns add "$base-$n"
 in_net "$n" ip link set lo up
done
in_net transit ip link add wan type bridge
in_net transit ip link set wan up
in_net transit ip addr add 10.99.0.1/24 dev wan
home() {
 local n=$1 m=$2 router="r$1"
 in_net "$n" ip link add wifi type veth peer name lan netns "$base-$router"
 in_net "$router" ip link add uplink type veth peer name "line$n" netns "$base-transit"
 in_net transit ip link set "line$n" master wan
 in_net transit ip link set "line$n" up
 in_net "$n" ip link set wifi up
 in_net "$n" ip addr add "192.168.$m.2/24" dev wifi
 in_net "$n" ip route add default via "192.168.$m.1"
 in_net "$router" ip link set lan up
 in_net "$router" ip addr add "192.168.$m.1/24" dev lan
 in_net "$router" ip link set uplink up
 in_net "$router" ip addr add "10.99.0.$m/24" dev uplink
 in_net "$router" sysctl -q -w net.ipv4.ip_forward=1
 # Two router policies. The first simulates stable one-to-one UDP
 # mappings in this disconnected lab. The second permits game traffic
 # only to the test relay and keeps the original masquerading gateways.
 if [[ "$WOB_ROUTE" == stun ]]; then
   in_net "$router" iptables -t nat -A POSTROUTING -p udp -o uplink -j SNAT --to-source "10.99.0.$m"
   in_net "$router" iptables -t nat -A PREROUTING -p udp -i uplink -d "10.99.0.$m" -j DNAT --to-destination "192.168.$m.2"
 else
   in_net "$router" iptables -t nat -A POSTROUTING -o uplink -j MASQUERADE
   in_net "$router" iptables -A FORWARD -i lan ! -d 10.99.0.1 -j DROP
 fi
}
home a 41
home b 42

# Only the network differs. Drop back to the unprivileged runner before launch.
# Pass Chrome's existing test pipes as standard streams across the namespace.
cat > "$dir/browser" <<'BROWSER'
#!/usr/bin/env bash
set -euo pipefail
case " $* " in
 */guest\ *) name=b ;;
 *) name=a ;;
esac
exec sudo -n ip netns exec "$WOB_NET-$name" runuser -u "$(id -un)" -- bash -c \
  'exec google-chrome "$@" 3<&0 4>&1 </dev/null >/dev/null' chrome "$@" <&3 >&4
BROWSER
cat > "$dir/fixture" <<'STUN'
#!/usr/bin/env bash
set -euo pipefail
exec sudo -n ip netns exec "$WOB_NET-transit" runuser -u "$(id -un)" -- "$WOB_STUN_BINARY" "$@" "$WOB_ROUTE"
STUN
chmod 700 "$dir/fixture" "$dir/browser"
WOB_STUN_BINARY="$FRIENDS_TEST_RELAY" FRIENDS_TEST_RELAY="$dir/fixture" CHROME_BIN="$dir/browser" node tests/friends/browser.mjs
