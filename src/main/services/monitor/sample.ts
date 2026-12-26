// Read only system counters. No user-controlled content is interpolated into the command.
export const sample = `export LC_ALL=C
test -r /proc/stat && test -r /proc/meminfo && test -r /proc/loadavg || exit 2
awk '/^cpu / {printf "%.0f %.0f\\n", $2+$3+$4+$5+$6+$7+$8+$9, $5+$6; exit}' /proc/stat
awk '/^MemTotal:/ {t=$2} /^MemAvailable:/ {a=$2} END {print t,a}' /proc/meminfo
df -Pk / | awk 'END {print $2,$3}'
awk '{print $1}' /proc/loadavg`;
