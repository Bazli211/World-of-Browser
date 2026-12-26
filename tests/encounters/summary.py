"""Python 3.10+, standard library. Run alongside the supplied JSONL files."""
from pathlib import Path
import json, statistics as st, math
def read(group):
    return [json.loads(s) for s in Path(__file__).with_name(group+'.jsonl').read_text().splitlines()]
def describe(rows):
    def col(k):return [r[k] for r in rows]
    def stats(v):return [st.median(v),sorted(v)[math.ceil(.90*len(v))-1],max(v)]
    def total(k):return sum(col(k))
    return dict(n=len(rows),complete=sum(bool(r['arrival'] and r['home']) for r in rows),
        falls=total('falls'), noNear=col('first').count(None),noLine=col('firstLine').count(None),
        outboundLine=sum(r['firstLine'] is not None and r['firstLine']<=r['arrival'] for r in rows if r['arrival']),
        lineBy300=sum(r['firstLine'] is not None and r['firstLine']-r['entered']<=300 for r in rows),
        maxNearGap=stats(col('longest')),maxLineGap=stats(col('longestLineGap')),
        episodes=stats(col('episodes')),kills=total('kills'),peak=max(col('peak')),
        roadPct=round(100*total('road')/total('samples'),2),
        routesNearHabitat=sum(v>0 for v in col('closeHabitat')),withinTwoAtStart=total('initialHabitat'))
series={k:read(k) for k in ('small','default','large','walk','other','late')}
for name,rows in series.items():
    n={'small':3,'default':24,'large':3}.get(name,12)
    assert [x['seed'] for x in rows]==list(range(1,n+1))
    for x in rows:
        assert x['size']=={'small':128,'large':1000}.get(name,256)
        assert x['destination']==('hollow' if name=='other' else 'spire')
        assert x['mode']==('walk' if name=='walk' else 'attack')
        assert x.get('idle',0)==(3000 if name=='late' else 0)
old=read('previous-18')
control=series['small']+series['default'][:12]+series['large']
assert len(control)==len(old)==18
for r in old:
    row,=[x for x in control if (x['size'],x['seed'])==(r['size'],r['seed'])]
    assert all(row[k]==v for k,v in r.items()), r
series['pairedAttack']=series['default'][:12]
print(json.dumps({k:describe(v) for k,v in series.items()},sort_keys=True,indent=2))
