#!/usr/bin/env bash
# Execute each writer in its own Node process, with real engine module paths.
set -euo pipefail
i=$1
mkdir measurements
for n in "$((301+i))" "$((313+i))"; do
  # The historical road panel uses the eight original seeds.
  seeds=("$n")
  if (( (n-301)%3 == 0 ));then seeds+=("$((n-100))");fi
  for seed in "${seeds[@]}";do
    pids=()
    for edition in .rc1 .accepted .;do
      (node tests/forge/economy.mjs "$edition" "$seed" > "measurements/$seed${edition}.jsonl") &
      pids+=("$!")
    done
    for p in "${pids[@]}";do wait "$p";done
    cmp "measurements/$seed.accepted.jsonl" "measurements/$seed..jsonl"
    mv "measurements/$seed..jsonl" "measurements/$seed.candidate.jsonl"
    echo "MATCH $seed"
  done
done
(cd measurements && sha256sum *.jsonl)
# Keep machine-readable evidence even if the artifact expires.
python3 - <<'PY'
import glob, gzip, base64
for path in sorted(glob.glob('measurements/*.jsonl')):
 if '.accepted.' in path: continue
 enc=base64.b64encode(gzip.compress(open(path,'rb').read(),mtime=0)).decode()
 for i in range(0,len(enc),3500):print('F051_ROWS',path.split('/')[-1],i,enc[i:i+3500])
PY
