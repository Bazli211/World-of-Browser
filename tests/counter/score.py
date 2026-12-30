"""Score CSV files without silently dropping draws, timeouts or missing cells."""
import collections as c,statistics as st,sys,gzip,csv,json,math
from pathlib import Path
def read(f):
 with gzip.open(f,'rt') as z:
  for r in csv.DictReader(z):yield r
def rate(a):
 n=a['H']+a['D']
 return round(100*a['H']/n,5) if n else None
def span(rs):
 rr=list(map(rate,rs.values()))
 return None if None in rr else round(max(rr)-min(rr),4)
def score(f):
 cells=c.defaultdict(lambda:c.defaultdict(c.Counter))
 kinds=['role','swap','mirror','rank','level','dispute','title','follow','first']
 tabs=c.defaultdict(lambda:c.defaultdict(c.Counter))
 total=c.Counter(); sums=c.Counter();ages=[]; seen=set()
 for r in read(f):
  key=tuple(r[x] for x in ['level','build','rank','path'])
  sel=key+tuple(r[x] for x in ['offset','swap','role'])
  assert sel not in seen;seen.add(sel)
  result=r['out'];total[result]+=1
  cell=cells[key];cell['all'][result]+=1
  for k in kinds:
   side=r[k] if k not in ('dispute','follow') else str(int(int(r[k])>0))
   tabs[k][side][result]+=1
   if k in ('role','swap','mirror'):cell[k+side][result]+=1
  for k in ['close','far','wall','reverse','first','dispute','follow','pursuit','hShot','dShot','hSpell','dSpell','hPulse','dPulse']:sums[k]+=int(r[k])
  sums['rawTie']+=int(r['hp'])*int(r['dcap'])==int(r['dp'])*int(r['hcap'])
  ages.append(int(r['age']))
 detail=[]; levels=c.defaultdict(list)
 for key,v in cells.items():
  a=v['all'];p=rate(a);levels[key[0]].append(p)
  gaps={k:span({j:q for j,q in v.items() if j.startswith(k)}) for k in ('role','swap','mirror')}
  detail.append(dict(key=key,counts=a,share=p,splits=v,gaps=gaps,thin=a['H']+a['D']<32,tail=p is None or not 35<=p<=65,flag=any(t==None or t>5 for t in gaps.values())))
 assert len(set(sum(x['counts'].values())for x in detail))==1
 scores={k:round(st.mean(v),6) if None not in v else None for k,v in levels.items()}
 overall=None if None in scores.values() else round(st.mean(scores.values()),5)
 n=len(ages)
 row=dict(n=n,total=total,titles={k:sum(a.values())for k,a in tabs['title'].items()},sum=sums,pooled=rate(total),levels=scores,score=overall,median=st.median(ages),p95=sorted(ages)[math.ceil(.95*n)-1],tabs=tabs,cells=detail,flags={k:sum(q[k]for q in detail)for k in ('tail','thin','flag')},competitive=bool(n==99456 and len(cells)==96 and overall and 45<=overall<=55 and all(40<=t<=60 for t in scores.values())))
 return row
if __name__=='__main__':
 for name in sys.argv[1:]:
  f=Path(name)
  row=score(f)
  f.with_suffix('').with_suffix('.json').write_text(json.dumps(row))
  print(f.stem,row['n'],row['total'],row['score'],list(row['levels'].values()),row['median'],row['p95'],row['flags'])
