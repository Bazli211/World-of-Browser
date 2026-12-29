"""Aggregate downloaded survival-*.zip artifacts, independently of play.
Usage: python3 tests/survival/panels.py DIRECTORY [--confirm] > report.json
"""
import collections, json, math, statistics, sys, zipfile
from pathlib import Path

plan = json.loads(Path(__file__).with_name('cohorts.json').read_text())
path = Path(sys.argv[1])
confirm = '--confirm' in sys.argv
data = collections.defaultdict(list)
for seed in range(plan['development'][0],plan['development'][1]+1):
    with zipfile.ZipFile(path/f'survival-{seed}.zip') as archive:
        assert archive.testzip() is None
        groups = [('development','',plan['policies'])]
        if seed <= plan['extended'][1]:
            groups.append(('extended','-long',['parent','combined']))
        if confirm:
            groups.append(('confirmation','-confirm',['parent','combined']))
        for group,suffix,policies in groups:
            for name in policies:
                trials = list(map(json.loads,archive.read(name+suffix+'.jsonl').splitlines()))
                people = ['Explorer'] if group=='extended' else ['Explorer','Hunter','Warden']
                assert [(r['race'],r['persona']) for r in trials]==[(o,p) for o in [0,1] for p in people]
                for r in trials:
                    assert r['name']==name and r['seed']==seed+(100 if suffix=='-confirm' else 0)
                    assert r['limit']==plan['extendedDuration' if suffix=='-long' else 'duration']
                    assert r['natural']==(r['persona']=='Explorer')
                    assert r['earned']==r['ore']+3*r['rank']
                    assert len([x for x in r['intervals'] if x.get('paid')])==r['rank']
                    for x in r['intervals']:
                        if x.get('paid'):
                            assert x['before']==x['after']+3 and x['paid']>=x['funded']
                            if x['cause']=='walk':
                                assert x['arrivalClock']+1==x['clock'] and x['steps']>0
                    for origin in ['all','Demon' if r['race'] else 'Human']:
                        data[group,name,r['persona'],origin].append(r)

def distribution(seq):
    a = sorted(x for x in seq if x is not None)
    return dict(n=len(a),waiting=len(seq)-len(a),median=statistics.median(a) if a else None,
                p95=a[math.ceil(.95*len(a))-1] if a else None,maximum=a[-1] if a else None)

def summary(rows):
    intervals=[x for r in rows for x in r['intervals']]
    first=[r['intervals'][0] for r in rows if r['rank']]
    paid=[x for x in intervals if x.get('paid')]
    turns=sum(r['turns'] for r in rows)
    visits=sum(r['admitted']+r['service'] for r in rows)
    fields='kills xp gold earned mastery learn firstContact contacts departures firstDeparture defenses impacts launches exposure admitted service level rank reign defections captures'.split()
    measures={k:distribution([r[k] for r in rows]) for k in fields}
    for rank in (1,2,3):
        measures['rank'+str(rank)]=distribution([next((x.get('paid') for x in r['intervals'] if x['rank']==rank),None) for r in rows])
    for k,fn in [('fundWorld',lambda x:x['paid']-x['funded']),('fundLiving',lambda x:x['paidTurn']-x['turn']),
                 ('opportunityWorld',lambda x:x['paid']-x['opportunity'][0]),
                 ('opportunityLiving',lambda x:x['paidTurn']-x['opportunity'][1])]:
        measures[k]=distribution([fn(x) if x.get('paid') else None for x in intervals])
    delays=sorted([(x.get('paid',r['limit'])-x['funded'],r['seed'],r['race'],x['rank'],x.get('cause','waiting'))
                   for r in rows for x in r['intervals']],reverse=True)
    late=[dict(seed=r['seed'],race=r['race'],rank=r['rank'],interval=r['intervals'][-1]) for r in rows
          if r['intervals'] and 'paid' not in r['intervals'][-1]]
    rates={k:sum(r[k] for r in rows)*1000/turns for k in ('rank','kills','exposure','contacts','earned','xp','defenses','admitted')}
    deaths=[f for r in rows for f in r['falls']]
    rates['falls']=len(deaths)*1000/turns
    return dict(n=len(rows),fallFree=sum(not r['falls'] for r in rows),falls=len(deaths),
                deathsByRegion=collections.Counter(x['site'] for x in deaths),
                buyers=len(first),beforeFall=sum(not x['priorFalls'] for x in first),
                deliberate=sum(x['cause']=='walk' and not x['priorFalls'] for x in first),
                recovery=sum(x['afterFall'] for x in first),cause=collections.Counter(x['cause'] for x in paid),
                returned=sum(bool(r['seam'] and r['returned']) for r in rows),
                early=sum(x['rank']==3 and x['paid']<=plan['review']['by'] for x in paid),
                capped=sum(r['rank']==3 for r in rows),crowned=sum(r['reign']>0 for r in rows),
                livingTurns=turns,rates=rates,perAdmittedOrCamp=len(paid)/visits if visits else None,
                waiting=late,longest=delays[:5],measure=measures)

result={k:summary(v) for k,v in data.items()}
decision={}
for (group,name,persona,origin),s in result.items():
    ref=result[group,'parent',persona,origin]
    diffs={}
    for metric in ['kills','xp','gold','rank1','rank2','rank3','firstDeparture','fundWorld','opportunityWorld']:
        a,b=[r['measure'][metric]['median'] for r in (ref,s)]
        d=b-a if None not in (a,b) else None
        rel=d/a if d is not None and a else None
        diffs[metric]=dict(parent=a,current=b,delta=d,relative=rel,
            flag=bool(abs(rel)>plan['review']['medianShift'] if rel is not None else a!=b))
    s['differences']=diffs
    if origin!='all' or persona!='Explorer' or group=='extended':
        continue
    a,b=[result[group,name,persona,key] for key in ['Human','Demon']]
    g=plan['gates']
    tests=dict(survival=all(x['fallFree']>=g['survival'][int(x is not s)] for x in (s,a,b)),
        access=all(x['deliberate']>=g['deliberate'][int(x is not s)] for x in (s,a,b)),
        recovery=s['recovery']<=g['maxAfterFall']*s['buyers'] and s['buyers']>0,
        exploration=s['returned']>=g['returned'])
    dec=dict(tests=tests,meetsTargets=all(tests.values()),capFlag=s['early']>=plan['review']['earlyCap'],
             crownFlag=abs(a['crowned']-b['crowned'])/a['n']>plan['review']['crownGap'])
    decision[group+'/'+name]=dec
print(json.dumps(dict(decision=decision,panels={'/'.join(k):v for k,v in result.items()}),indent=2))
