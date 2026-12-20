"""Fixed-architecture CPPN-LEO HyperNEAT ablation. CPU, no service or GPU needed."""
from pathlib import Path
import os
for key in ('OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','OMP_NUM_THREADS'):
    os.environ[key]='1'
import json, hashlib, math, sys, platform
import numpy as np

# Two 2 x 3 modules, classified by x-coordinate rather than memory layout.
XY=np.array([(x,y) for y in (-.5,0.,.5) for x in (-1.,-.6,.6,1.)])
N=len(XY)
PAIRS=np.column_stack((np.repeat(XY,N,axis=0),np.tile(XY,(N,1))))
OFF=~np.eye(N,dtype=bool)
SAME=(np.sign(XY[:,0,None])==np.sign(XY[None,:,0])) & OFF
CROSS=OFF & ~SAME
D2=((XY[:,None]-XY[None,:])**2).sum(axis=2)
TARGET=np.exp(-D2/.54)*OFF
TARGET/=TARGET.sum(axis=1).max()  # shared gain keeps operator symmetric
SHAPES=[(4,10),(10,),(10,10),(10,),(10,1),(1,),(10,1),(1,)]
SIZES=[math.prod(s) for s in SHAPES]
K=sum(SIZES)
POP,GEN,SIGMA=24,40,.06
def init(rng,count):
    parts=[rng.normal(0,s,(count,d)) for s,d in zip((.5,.1,.5,.1,.3,.05,.3,0.),SIZES)]
    parts[-1].fill(-.5)
    return np.hstack(parts)

def mutate(rng,parents,sigma=SIGMA):
    # Every scalar receives a separate draw. No initialization after selection.
    return parents + rng.normal(0,sigma,parents.shape)

def decode(genomes):
    p=len(genomes)
    w,b,v,c,a,h,l,o=[t.reshape((p,)+s) for t,s in zip(
        np.split(genomes,np.cumsum(SIZES)[:-1],axis=1),SHAPES)]
    x=np.tanh(PAIRS@w+b[:,None,:])
    x=np.tanh(x@v+c[:,None,:])
    def head(w,b):
        z=(x@w+b[:,None,:]).reshape(p,N,N)
        return (z+z.swapaxes(1,2))*.5
    return np.where((head(l,o)>0)&OFF,head(a,h),0.)

def loss(j,x):
    return np.mean(((j-TARGET)@x)**2,axis=(-1,-2))

def metrics(j):
    z=abs(j)
    intra,inter=z[SAME].mean(),z[CROSS].mean()
    return dict(active_edges=int(np.count_nonzero(j)//2),
                sparsity=1-np.count_nonzero(j)/OFF.sum(),cross_mean=inter,
                within_share=intra/(intra+inter) if intra+inter else 0.,
                symmetry_residual=float(np.max(abs(j-j.T))))

def fingerprint(a):
    return hashlib.sha256((str(a.shape)+'|<f8|').encode()+a.astype('<f8').tobytes()).hexdigest()

def pair(seed,generations=GEN):
    start,data,ev,re=np.random.SeedSequence(seed).spawn(4)
    first=init(np.random.default_rng(start),POP)
    sampler=np.random.default_rng(data)
    train,test=sampler.normal(size=(N,48)),sampler.normal(size=(N,192))
    out={'seed':seed,'start':fingerprint(first),'train':fingerprint(train),'test':fingerprint(test),
         'zero_mse':loss(np.zeros_like(TARGET),test),'block_mse':loss(SAME/5.,test)}
    for name,stream in [('inherit',ev),('restart',re)]:
        rng=np.random.default_rng(stream)
        pop=first.copy()
        history=[]
        for g in range(generations):
            j=decode(pop)
            scores=loss(j,train)
            order=np.argsort(scores,kind='stable')
            i=order[0]
            history.append([g,float(scores[i]),float(pop.std(axis=0).mean()),float(j.std(axis=0).mean()),
                            int(np.unique((j!=0).reshape(POP,-1),axis=0).shape[0])])
            if g==generations-1:
                break
            elite=pop[order[:POP//4]]
            n=POP-len(elite)
            kids=mutate(rng,elite[rng.integers(len(elite),size=n)]) if name=='inherit' else init(rng,n)
            pop=np.vstack((elite,kids))
        best=j[i]
        out[name]=dict(train_mse=scores[i],heldout_mse=loss(best,test),history=history,
                       cppn=pop[i].tolist(),matrix=best.tolist(),sha256=fingerprint(best),**metrics(best))
    return out

def main():
    runs=[pair(s) for s in range(30)]
    a,b=[np.array([r[k]['heldout_mse'] for r in runs]) for k in ('inherit','restart')]
    delta=b-a
    boot=np.random.default_rng(574).choice(delta,(10000,len(delta))).mean(axis=1)
    summary={'task':'symmetric-local-aggregation-v1','seeds':len(a),'population':POP,
       'generations':GEN,'elite':POP//4,'new_candidates_per_arm_seed':POP+(GEN-1)*(POP-POP//4),
       'evaluations_per_arm_seed':GEN*POP,'sigma':SIGMA,'cppn_parameters':K,'train_samples':48,'heldout_samples':192,
       'inherit_mean':a.mean(),'restart_mean':b.mean(),'paired_delta':delta.mean(),
       'paired_bootstrap_95':np.quantile(boot,[.025,.975]).tolist(),'inherit_wins':int((delta>0).sum()),
       'uniform_block_mean':np.mean([r['block_mse'] for r in runs]),'zero_mean':np.mean([r['zero_mse'] for r in runs]),
       'worst_symmetry_residual':max(r[k]['symmetry_residual'] for r in runs for k in ('inherit','restart'))}
    path=Path(sys.argv[1] if len(sys.argv)>1 else 'results')
    path.mkdir(parents=True,exist_ok=True)
    def write(name,doc):
        (path/name).write_text(json.dumps(doc,separators=(',',':'),sort_keys=True,allow_nan=False)+'\n')
    write('trials.json',dict(summary=summary,history_fields=['generation','training_mse','genome_std','matrix_std','distinct_masks'],runs=runs))
    # Fixed demonstration seed 7. Never select using held-out error.
    m=runs[7]['inherit']
    write('experiment.json',dict(summary=summary,topology=dict(seed=7,sha256=m['sha256'],points=XY.tolist(),
        matrix=m['matrix'],active_edges=m['active_edges'],sparsity=m['sparsity'],within_share=m['within_share']),
        paired=[[r['inherit']['heldout_mse'],r['restart']['heldout_mse']] for r in runs],
        runtime=dict(python=platform.python_version(),numpy=np.__version__,machine=platform.machine())))
    print(json.dumps(summary,indent=2))
if __name__=='__main__': main()
