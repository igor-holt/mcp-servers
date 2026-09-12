"""IQLP antiderivative decoder — local evolution gate."""
from __future__ import annotations
from dataclasses import dataclass
import numpy as np
from scipy.special import erf
SQRT_PI_OVER_2 = 0.5 * np.sqrt(np.pi)
FEAT_DIM = 10
HIDDEN = 16
LENGTHSCALE = 1.6
COORDS = np.array([[0.00,0.00,0.00],[1.50,0.00,0.00],[2.20,1.20,0.00],[-0.50,0.90,0.00],[3.10,1.10,0.00]], dtype=np.float64)
Z = np.array([6,6,8,1,1], dtype=int)
VMAX = np.array([4.0,4.0,2.0,1.0,1.0])
TARGET = np.zeros((5,5), dtype=np.float64)
TARGET[0,1]=TARGET[1,0]=1.0
TARGET[1,2]=TARGET[2,1]=1.0
TARGET[0,3]=TARGET[3,0]=1.0
TARGET[2,4]=TARGET[4,2]=1.0
TARGET_VALENCE = TARGET.sum(axis=1)
PAIR_NAMES = {(0,1):"C1-C2",(1,2):"C2-O",(0,3):"C1-H",(2,4):"O-H"}
def potential_antiderivative(h):
    return 0.5 * (-np.cos(np.pi * h) / np.pi + SQRT_PI_OVER_2 * erf(h))
def evaluate(W_s, W_o):
    n = COORDS.shape[0]
    A = np.zeros((n,n))
    for i in range(n):
        for j in range(n):
            if i==j: continue
            delta = COORDS[j]-COORDS[i]; dist=float(np.linalg.norm(delta))
            feat=np.concatenate([COORDS[i],COORDS[j],delta,np.array([dist])])
            h=feat@W_s; phi=potential_antiderivative(h)
            raw=float(phi@W_o.reshape(-1))
            A[i,j]=raw*np.exp(-(dist**2)/(2.0*LENGTHSCALE**2))
    A=0.5*(A+A.T); np.fill_diagonal(A,0.0)
    z=Z; hh=(z[:,None]==1)&(z[None,:]==1)
    mask=np.ones((n,n)); mask[hh]=0.0; np.fill_diagonal(mask,0.0)
    bond=3.0/(1.0+np.exp(-8.0*A))*mask
    for _ in range(4):
        val=bond.sum(axis=1); scale=np.minimum(1.0,VMAX/(val+1e-6))
        bond=bond*np.minimum(scale[:,None],scale[None,:])*mask
    val=bond.sum(axis=1)
    graph_err=float(np.mean((bond-TARGET)**2))
    valence_err=float(np.mean((val-TARGET_VALENCE)**2))
    off=1.0-(TARGET>0).astype(np.float64); np.fill_diagonal(off,0.0)
    leak=float(np.sum(bond*off)); hit=float(np.sum(bond*TARGET)/(np.sum(TARGET)+1e-9))
    fitness=-4.0*graph_err-1.5*valence_err-0.6*leak+1.2*hit
    backbone={name:float(bond[i,j]) for (i,j),name in PAIR_NAMES.items()}
    return type('E',(),dict(fitness=float(fitness),bonds=bond,potential=A,valences=val,leak=leak,hit=hit,graph_err=graph_err,valence_err=valence_err,backbone=backbone))()
