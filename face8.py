"""V8 Mandarin facial control for new and cached campus narration."""
import math
import re
import numpy as np
import articulation as art

def delta(changes):
    d=np.zeros((21,3),'f')
    for i,k,x in changes:d[i,k]+=x
    return d
def face(j,r,s,emotion,eyebrow,blink=0):
    u=min(1,max(0,(r-.08)/.87))
    spread=min(1,max(0,-r/.72))
    weight=min(1,j/.32)
    u*=weight
    spread*=weight
    opening=j*1.10+.30*u+.05*spread
    strength=.011*(1-emotion)-.004*spread-.004*u
    lift=.005*spread+.003*max(0,emotion)*weight
    jaw=min(1.53,opening)
    d=delta([(17,2,-.025*u),(17,1,lift),(14,1,strength),(20,1,strength*.84),
             (1,1,-.010*eyebrow),(2,1,-.010*eyebrow),
             (13,1,-.002*emotion),(16,1,-.002*emotion)])
    return [0,0,0,blink,0,jaw,0,0,0,0],d
def controls(c,t,j):
    # An anticipatory transition, a short apex, then relaxation before the next vowel.
    q=np.zeros(5)
    for l,r,i,ph in c['phones']:
        if t<l-.15 or t>r+.13:continue
        kind=0;peak=.43;gain=1.
        if ph in ('o','uo'):kind=0
        elif ph in ('ong','iong','ou'):kind=0;gain=.86
        elif ph in ('u','v'):kind=1;gain=.94 if ph=='u' else .82
        elif ph in ('iu','ao','iao'):kind=1;peak=.82;gain=.74 if ph=='iu' else .54
        elif ph in ('ui','ua','uan','uang','uai','un','ve','van','vn'):kind=1;peak=.12;gain=.42
        elif ph in ('i','in','ing','ie','ian','ei','ai'):kind=2;gain=1 if ph=='i' else .65;peak=.76 if ph in ('ei','ai') else .38
        elif ph in ('a','ang','an','ia','iang','ai','ao','iao'):kind=3;peak=.27;gain=.94 if ph in ('a','ia') else .63
        else:continue
        mid=l+(r-l)*peak
        width=np.clip((r-l)*.37,.033,.068)
        gap=max(0,abs(t-mid)-min(.019,.16*(r-l)))
        q[kind]=max(q[kind],gain*np.exp(-.5*(gap/width)**2))
    q[:4]*=min(1,max(0,j/.25))
    return q[:4]
def shape(v,d,c,t,j):
    o,u,i,a=controls(c,t,j)
    level=max(o,u)
    if level>.001:
        mix=o/(o+u)
        # /o/: taller opening. /u/: purse more and keep the lower lip higher.
        v[5]+=level*((1.06+.58*mix)-v[5])
        for idx,k,target in [(14,1,.022+.005*mix),(20,1,.006),(20,2,.009+.003*mix),
                             (17,2,-.026+.001*mix),(17,1,0),(19,2,-.0015)]:
            d[idx,k]+=(target-d[idx,k])*level
    if i>.001:
        i*=1-level
        d[17,1]+=.004*i
        d[14,1]-=.003*i
        v[5]+=(.57-v[5])*i*.68
    if a>.001:
        v[5]+=a*(1-level)*(1.77-v[5])
    return v,d

def halfway(a):
    # Cubic Hermite interpolant with monotone harmonic-mean tangents at interior nodes.
    diff=np.diff(a,axis=0)
    tangent=np.zeros_like(a)
    prev,nxt=diff[:-1],diff[1:]
    tangent[1:-1]=np.divide(2*prev*nxt,prev+nxt,out=np.zeros_like(prev),where=prev*nxt>0)
    mid=.5*(a[:-1]+a[1:])+.125*(tangent[:-1]-tangent[1:])
    return np.clip(mid,np.minimum(a[:-1],a[1:]),np.maximum(a[:-1],a[1:]))

# jaw, keypoint offsets in thousandths. F approximates lip/teeth contact.
axes=[(14,1),(17,1),(17,2),(19,2),(20,1),(20,2)]
poses={
 'A':[1.71,2,1,0,0,1,0], 'O':[1.60,26,0,-25,-1,6,12],
 'U':[.98,22,0,-26,-1,6,9], 'V':[.69,15,4,-22,-2,4,6],
 'I':[.54,-6,8,1,0,-3,-2], 'E':[.94,5,2,-4,0,3,1],
 'F':[.24,-1,11,0,-5,-7,-6], 'S':[.34,-4,8,1,-2,-5,-5],
 'R':[.49,10,4,-14,0,3,2], 'X':[.41,-3,6,0,0,-3,-2],
}
# Keep V5 targets where a second pass is unnecessary.
keep=set('a an ang i in ing o ong u'.split())
paths={
 'e':'E','en':'E','eng':'E','er':'ER','E':'IE','En':'IE','v':'V','vn':'V',
 'ai':'AI','ao':'AU','iao':'IAU','uai':'UAI','ui':'UEI','ua':'UA','uo':'UO',
 'ie':'IE','ve':'VE','van':'VE','iu':'IU','ou':'OU','ei':'EI','ia':'IA',
 'ian':'IA','iang':'IA','iong':'IO','uan':'UA','uang':'UA','un':'UE',
 'i0':'S','ir':'R','f':'F','s':'S','z':'S','c':'S','zh':'R','ch':'R','sh':'R',
 'r':'R','j':'X','q':'X','x':'X'
}
def detail(c,v,d):
    t=np.arange(len(v))/30
    src=np.column_stack([v[:,5]]+[1000*d[:,i,j] for i,j in axes])
    total=np.zeros(len(t))
    target=np.zeros_like(src)
    for l,r,i,ph in c['phones']:
        seq=paths.get(ph)
        if not seq or r<=l:continue
        # Crossfade at boundaries only. Keep the middle vowel in short triphthongs.
        edge=min(.039,(r-l)*.34)
        w=np.clip(.5+np.minimum(t-l,r-t)/(2*edge),0,1)
        w=w*w*(3-2*w)
        strength={'F':.96,'S':.82,'R':.86,'V':.89,'X':.65,'E':.63}.get(seq,.80)
        if ph=='En':strength=.95
        if ph in ('ian','uan','un','van','iang','uang','er'):strength=.57
        w*=strength
        ts=l+(r-l)*np.linspace(.13,.86,len(seq))
        for n,col in enumerate(zip(*(poses[x] for x in seq))):
            target[:,n]+=w*np.interp(t,ts,col)
        total+=w
    # Preserve bilabial seals, silence and natural emphasis.
    gate=np.clip((src[:,0]-.046)/.20,0,1)
    result=src+(target-total[:,None]*src)*gate[:,None]/np.maximum(1,total[:,None])
    assert np.isfinite(result).all() and np.array_equal(result[gate==0],src[gate==0])
    out,extra=v.copy(),d.copy()
    out[:,5]=result[:,0]
    for n,(i,j) in enumerate(axes):extra[:,i,j]=result[:,n+1]*.001
    return out,extra

scale=np.array([1.7,.027,.012,.026,.006,.012,.012])
def features(v,d):
    return np.column_stack([v[:,5]]+[d[:,i,j] for i,j in axes])/scale

def speed(x):
    return np.linalg.norm(np.diff(x,axis=0),axis=1)

def soften(x,y):
    # Symmetric weights avoid a delayed lip response. Don't carry motion across seals.
    diff=y-x
    opened=x[:,0]*scale[0]>.046
    result=np.zeros_like(diff)
    for i in np.flatnonzero(opened):
        acc=diff[i]*.44
        for sign in (-1,1):
            for step,w in enumerate((.23,.05),1):
                j=i+step*sign
                if not 0<=j<len(x) or not opened[j]:break
                acc+=w*diff[j]
        result[i]=acc
    # Attenuate brief reversals most, keep sustained consonant shapes.
    jump=speed(diff)
    peak=np.maximum(np.r_[jump,0],np.r_[0,jump])
    gain=.86-.36*np.clip((peak-.18)/.76,0,1)
    gain=np.convolve(np.pad(gain,1,mode='edge'),[.25,.5,.25],mode='valid')
    result*=gain[:,None]*np.clip((x[:,0]*scale[0]-.046)/.19,0,1)[:,None]
    result[np.linalg.norm(result,axis=1)<.022]=0
    return x+result


def generate(wav,text,frames):
    if not frames:return []
    track=np.array(frames)
    spans=art.read_spans(wav,text) or art._estimate(text,len(track)/50)
    ts=(np.arange(len(track))+.5)/50
    motion=track.copy()
    seals=np.ones(len(ts))
    for a,b,i,p in spans:
        l,r=a/44100,b/44100
        if p in ('b','p','m'):
            mid=(l+r)/2-min(.018,(r-l)*.32)
            seals=np.minimum(seals,np.clip((abs(ts-mid)-.028)/.019,0,1))

    # Preserve articulation peaks while making rounded vowels more legible.
    rounded=np.clip((motion[:,1]-.32)/.64,0,1)
    motion[:,0]=np.clip(motion[:,0]+.14*rounded*np.clip(motion[:,0]/.30,0,1),0,1.33)*seals
    motion[:,1]=np.clip(motion[:,1]*1.08,-1.18,1.18)
    cap=np.minimum(1.18,3.25*motion[:,0])
    motion[:,1]=np.clip(motion[:,1],-cap,cap)


    phones=[[l/44100,r/44100,i,p] for l,r,i,p in spans]
    c={'phones':phones}
    a=motion.round(4)
    n=int(np.ceil(len(a)*.6))
    times=np.arange(n)/30
    signal=np.stack([np.interp(times,ts,ch) for ch in a.T],axis=1)
    happy=bool(re.search('欢迎|你好|恭喜|有趣|开心|喜欢|可爱|美丽|太棒|谢谢',text))
    poses_v,poses_d=[],[]
    for t,(j,r,s) in zip(times,signal):
        u=np.clip((r-.13)/.88,0,1)
        smile=(.66 if happy else .33)*(1-.82*u)+.18*u
        v,d=face(j,r,s,smile,0)
        d[17,2]*=.76
        v[5]=min(1.58,v[5]+max(0,1-smile)*.15*min(1,j/.48))
        v,d=shape(v,d,c,t,j)
        poses_v.append(v)
        poses_d.append(d)
    v,d=np.array(poses_v),np.array(poses_d,dtype=float)
    x=features(v,d)
    y=features(*detail(c,v,d))
    z=soften(x,y)
    result=np.empty((2*n-1,7))
    result[::2]=z
    result[1::2]=halfway(z)
    if not np.isfinite(result).all():raise ValueError('Invalid face controls')
    return result.round(5).tolist()
