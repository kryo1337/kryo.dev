import struct, math, json, os
def f(x): return struct.unpack('f', struct.pack('f', x))[0]
SIN=[f(math.sin(i*math.pi*2/65536)) for i in range(65536)]
def msin(v): return SIN[int(f(v*f(10430.378))) & 65535]
def mcos(v): return SIN[int(f(f(v*f(10430.378))+f(16384.0))) & 65535]
PI_F=f(math.pi); F098=f(0.98); F091=f(0.91); HW=float(f(0.3)); H=float(f(1.8)); STEP=float(f(0.6))
BASE=0.10000000149011612; SPRINT_MOD=0.30000001192092896
LADDER_BOX={'north':(0,0,0.875,1,1,1),'south':(0,0,0,1,1,0.125),'west':(0.875,0,0,1,1,1),'east':(0,0,0,0.125,1,1)}
fl=math.floor
class World:
    def __init__(s,blocks):
        s.blocks=blocks; s.c={}
        for b in blocks:
            (x0,y0,z0),(x1,y1,z1)=b['from'],b['to']
            for x in range(x0,x1+1):
                for y in range(y0,y1+1):
                    for z in range(z0,z1+1):
                        s.c[(x,y,z)]=(b['type'],b.get('facing'))
    def t(s,x,y,z): v=s.c.get((x,y,z)); return v[0] if v else None
    def boxes(s,x,y,z):
        v=s.c.get((x,y,z))
        if not v: return []
        t,fc=v
        if t in('full','ice','slime'): b=(0,0,0,1,1,1)
        elif t=='slabBottom': b=(0,0,0,1,0.5,1)
        elif t=='slabTop': b=(0,0.5,0,1,1,1)
        elif t=='ladder': b=LADDER_BOX[fc]
        else: return []
        return [(x+b[0],y+b[1],z+b[2],x+b[3],y+b[4],z+b[5])]
    def slip(s,x,y,z):
        t=s.t(x,y,z); return f(0.98) if t=='ice' else f(0.8) if t=='slime' else f(0.6)
    def colliding(s,bb):
        out=[]
        for x in range(fl(bb[0]),fl(bb[3]+1)):
            for z in range(fl(bb[2]),fl(bb[5]+1)):
                for y in range(fl(bb[1])-1,fl(bb[4]+1)):
                    for b in s.boxes(x,y,z):
                        if inter(bb,b): out.append(b)
        return out
    def anyLiquid(s,bb):
        for x in range(fl(bb[0]),fl(bb[3])+1):
            for y in range(fl(bb[1]),fl(bb[4])+1):
                for z in range(fl(bb[2]),fl(bb[5])+1):
                    if s.t(x,y,z)=='water': return True
        return False
    def waterIn(s,bb):
        for x in range(fl(bb[0]),fl(bb[3]+1)):
            for y in range(fl(bb[1]),fl(bb[4]+1)):
                for z in range(fl(bb[2]),fl(bb[5]+1)):
                    if s.t(x,y,z)=='water': return True
        return False
def inter(a,b): return b[3]>a[0] and b[0]<a[3] and b[4]>a[1] and b[1]<a[4] and b[5]>a[2] and b[2]<a[5]
def off(a,x,y,z): return (a[0]+x,a[1]+y,a[2]+z,a[3]+x,a[4]+y,a[5]+z)
def addc(a,x,y,z):
    a=list(a)
    if x<0: a[0]+=x
    elif x>0: a[3]+=x
    if y<0: a[1]+=y
    elif y>0: a[4]+=y
    if z<0: a[2]+=z
    elif z>0: a[5]+=z
    return tuple(a)
def cY(b,o,d):
    if o[3]>b[0] and o[0]<b[3] and o[5]>b[2] and o[2]<b[5]:
        if d>0 and o[4]<=b[1]: d=min(d,b[1]-o[4])
        elif d<0 and o[1]>=b[4]: d=max(d,b[4]-o[1])
    return d
def cX(b,o,d):
    if o[4]>b[1] and o[1]<b[4] and o[5]>b[2] and o[2]<b[5]:
        if d>0 and o[3]<=b[0]: d=min(d,b[0]-o[3])
        elif d<0 and o[0]>=b[3]: d=max(d,b[3]-o[0])
    return d
def cZ(b,o,d):
    if o[3]>b[0] and o[0]<b[3] and o[4]>b[1] and o[1]<b[4]:
        if d>0 and o[5]<=b[2]: d=min(d,b[2]-o[5])
        elif d<0 and o[2]>=b[5]: d=max(d,b[5]-o[2])
    return d
class Player:
    def __init__(s,w,st):
        s.w=w; x,y,z=st['pos']['x'],st['pos']['y'],st['pos']['z']
        s.box=(x-HW,y,z-HW,x+HW,y+H,z+HW); s.x,s.y,s.z=x,y,z
        s.mx,s.my,s.mz=st['vel']['x'],st['vel']['y'],st['vel']['z']
        s.yaw=f(st['yaw']); s.onGround=st['onGround']; s.sprinting=st['sprinting']
        s.jumpTicks=st['jumpTicks']; s.jmf=f(st['airFactor']); s.collidedH=st['collidedHorizontally']
        s.sprintTicksLeft=st['sprintTicksLeft']; s.inWater=False
    def state(s):
        return {'pos':{'x':s.x,'y':s.y,'z':s.z},'vel':{'x':s.mx,'y':s.my,'z':s.mz},'yaw':float(s.yaw),'onGround':s.onGround,
                'sprinting':s.sprinting,'sneaking':False,'jumpTicks':s.jumpTicks,'airFactor':float(s.jmf),
                'collidedHorizontally':s.collidedH,'sprintTicksLeft':s.sprintTicksLeft}
    def setSprint(s,v): s.sprinting=v; s.sprintTicksLeft=600 if v else 0
    def onLadder(s): return s.w.t(fl(s.x),fl(s.box[1]),fl(s.z))=='ladder'
    def moveFlying(s,ms,mf,fr):
        d=f(f(ms*ms)+f(mf*mf))
        if d>=f(1e-4):
            d=f(math.sqrt(d))
            if d<1.0: d=f(1.0)
            d=f(fr/d); ms=f(ms*d); mf=f(mf*d)
            r=f(f(s.yaw*PI_F)/f(180.0)); s1=msin(r); c1=mcos(r)
            s.mx+=float(f(f(ms*c1)-f(mf*s1))); s.mz+=float(f(f(mf*c1)+f(ms*s1)))
    def move(s,x,y,z,sneak):
        w=s.w; d3,d4,d5=x,y,z
        flag=s.onGround and sneak
        if flag:
            d6=0.05
            while x!=0.0 and not w.colliding(off(s.box,x,-1.0,0.0)):
                x = 0.0 if (x<d6 and x>=-d6) else (x-d6 if x>0 else x+d6); d3=x
            while z!=0.0 and not w.colliding(off(s.box,0.0,-1.0,z)):
                z = 0.0 if (z<d6 and z>=-d6) else (z-d6 if z>0 else z+d6); d5=z
            while x!=0.0 and z!=0.0 and not w.colliding(off(s.box,x,-1.0,z)):
                x = 0.0 if (x<d6 and x>=-d6) else (x-d6 if x>0 else x+d6); d3=x
                z = 0.0 if (z<d6 and z>=-d6) else (z-d6 if z>0 else z+d6); d5=z
        L=w.colliding(addc(s.box,x,y,z)); old=s.box
        for b in L: y=cY(b,s.box,y)
        s.box=off(s.box,0,y,0)
        flag1=s.onGround or (d4!=y and d4<0)
        for b in L: x=cX(b,s.box,x)
        s.box=off(s.box,x,0,0)
        for b in L: z=cZ(b,s.box,z)
        s.box=off(s.box,0,0,z)
        if STEP>0 and flag1 and (d3!=x or d5!=z):
            d11,d7,d8=x,y,z; bb3=s.box; s.box=old; y=STEP
            L2=w.colliding(addc(s.box,d3,y,d5))
            b4=s.box; b5=addc(b4,d3,0.0,d5); d9=y
            for b in L2: d9=cY(b,b5,d9)
            b4=off(b4,0,d9,0); d15=d3
            for b in L2: d15=cX(b,b4,d15)
            b4=off(b4,d15,0,0); d16=d5
            for b in L2: d16=cZ(b,b4,d16)
            b4=off(b4,0,0,d16)
            b14=s.box; d17=y
            for b in L2: d17=cY(b,b14,d17)
            b14=off(b14,0,d17,0); d18=d3
            for b in L2: d18=cX(b,b14,d18)
            b14=off(b14,d18,0,0); d19=d5
            for b in L2: d19=cZ(b,b14,d19)
            b14=off(b14,0,0,d19)
            if d15*d15+d16*d16 > d18*d18+d19*d19: x,z,y=d15,d16,-d9; s.box=b4
            else: x,z,y=d18,d19,-d17; s.box=b14
            for b in L2: y=cY(b,s.box,y)
            s.box=off(s.box,0,y,0)
            if d11*d11+d8*d8 >= x*x+z*z: x,y,z=d11,d7,d8; s.box=bb3
        s.x=(s.box[0]+s.box[3])/2.0; s.y=s.box[1]; s.z=(s.box[2]+s.box[5])/2.0
        s.collidedH = d3!=x or d5!=z; collV = d4!=y
        s.onGround = collV and d4<0
        bt=w.t(fl(s.x),fl(s.y-0.20000000298023224),fl(s.z))
        if d3!=x: s.mx=0.0
        if d5!=z: s.mz=0.0
        if d4!=y:
            if bt=='slime' and not sneak:
                if s.my<0: s.my=-s.my
            else: s.my=0.0
        if not flag and s.onGround and bt=='slime':
            if abs(s.my)<0.1 and not sneak:
                m=0.4+abs(s.my)*0.2; s.mx*=m; s.mz*=m
    def tick(s,inp):
        w=s.w
        if 'yaw' in inp: s.yaw=f(inp['yaw'])
        wb=s.box; wb=(wb[0]+0.001,wb[1]+0.4000000059604645+0.001,wb[2]+0.001,wb[3]-0.001,wb[4]-0.4000000059604645-0.001,wb[5]-0.001)
        s.inWater=w.waterIn(wb)
        if s.sprintTicksLeft>0:
            s.sprintTicksLeft-=1
            if s.sprintTicksLeft==0: s.setSprint(False)
        fwd=f(float(inp['forward'])); st=f(float(inp['strafe'])); sneak=inp['sneak']
        if sneak: fwd=f(fwd*0.3); st=f(st*0.3)
        if (not s.sprinting) and fwd>=f(0.8) and inp['sprint']: s.setSprint(True)
        if s.sprinting and (fwd<f(0.8) or s.collidedH): s.setSprint(False)
        if s.jumpTicks>0: s.jumpTicks-=1
        if abs(s.mx)<0.005: s.mx=0.0
        if abs(s.my)<0.005: s.my=0.0
        if abs(s.mz)<0.005: s.mz=0.0
        if inp['jump']:
            if s.inWater: s.my+=0.03999999910593033
            elif s.onGround and s.jumpTicks==0:
                s.my=float(f(0.42))
                if s.sprinting:
                    a=f(s.yaw*f(0.017453292))
                    s.mx-=float(f(msin(a)*f(0.2))); s.mz+=float(f(mcos(a)*f(0.2)))
                s.jumpTicks=10
        else: s.jumpTicks=0
        ms=f(st*F098); mf=f(fwd*F098)
        if not s.inWater:
            f4=F091
            if s.onGround: f4=f(w.slip(fl(s.x),fl(s.box[1])-1,fl(s.z))*F091)
            acc=f(f(0.16277136)/f(f(f4*f4)*f4))
            attr=BASE*(1.0+SPRINT_MOD) if s.sprinting else BASE
            f5=f(f(attr)*acc) if s.onGround else s.jmf
            s.moveFlying(ms,mf,f5)
            f4=F091
            if s.onGround: f4=f(w.slip(fl(s.x),fl(s.box[1])-1,fl(s.z))*F091)
            if s.onLadder():
                c=float(f(0.15)); s.mx=min(max(s.mx,-c),c); s.mz=min(max(s.mz,-c),c)
                if s.my<-0.15: s.my=-0.15
                if sneak and s.my<0.0: s.my=0.0
            s.move(s.mx,s.my,s.mz,sneak)
            if s.collidedH and s.onLadder(): s.my=0.2
            s.my-=0.08; s.my*=0.9800000190734863
            s.mx*=float(f4); s.mz*=float(f4)
        else:
            d0=s.y
            s.moveFlying(ms,mf,f(0.02))
            s.move(s.mx,s.my,s.mz,sneak)
            s.mx*=0.800000011920929; s.my*=0.800000011920929; s.mz*=0.800000011920929; s.my-=0.02
            if s.collidedH:
                bb=off(s.box,s.mx,s.my+0.6000000238418579-s.y+d0,s.mz)
                if not w.colliding(bb) and not w.anyLiquid(bb): s.my=0.30000001192092896
        s.jmf=f(0.02)
        if s.sprinting: s.jmf=f(float(f(0.02))+float(f(0.02))*0.3)
        return {'x':s.x,'y':s.y,'z':s.z,'vx':s.mx,'vy':s.my,'vz':s.mz,'onGround':s.onGround,'sprinting':s.sprinting}

def I(forward=0,strafe=0,jump=False,sprint=False,sneak=False,yaw=0.0):
    return {'forward':forward,'strafe':strafe,'jump':jump,'sprint':sprint,'sneak':sneak,'yaw':yaw}
def base_state(x=0.5,y=0.0,z=0.5,vy=0.0,onGround=True):
    return {'pos':{'x':x,'y':y,'z':z},'vel':{'x':0.0,'y':vy,'z':0.0},'yaw':0.0,'onGround':onGround,'sprinting':False,
            'sneaking':False,'jumpTicks':0,'airFactor':float(f(0.02)),'collidedHorizontally':False,'sprintTicksLeft':0}
def settled(w,x=0.5,y=0.0,z=0.5,n=5):
    p=Player(w,base_state(x,y,z))
    for _ in range(n): p.tick(I())
    return p.state()
def warm(w,st,inps):
    p=Player(w,st)
    for i in inps: p.tick(i)
    return p.state()
def run(w,st,inps):
    p=Player(w,st); return [p.tick(i) for i in inps]
V=[]
def add(name,desc,blocks,setup,inps,setup_note=None):
    w=World(blocks)
    exp=run(w,setup,inps)
    v={'name':name,'description':desc,'setup':dict(setup,blocks=blocks),'inputs':inps,'expected':exp}
    if setup_note: v['setup']['derivation']=setup_note
    V.append(v); return exp
def floor(t='full',x0=-3,x1=3,z0=-60,z1=80,y=-1): return {'type':t,'from':[x0,y,z0],'to':[x1,y,z1]}

FL=[floor()]
w=World(FL); S0=settled(w)
add('standing_jump','Standing jump on flat ground, jump pressed on tick 1 only; lands on tick 12.',FL,S0,[I(jump=True)]+[I()]*13,
    'settled standing at (0.5,0,0.5): 5 idle ticks from rest')
add('walk_from_rest','Hold W (yaw 0, +Z) from standstill for 20 ticks.',FL,S0,[I(forward=1)]*20,'settled standing')
add('sprint_from_rest','Hold W + sprint key from standstill for 20 ticks.',FL,S0,[I(forward=1,sprint=True)]*20,'settled standing')
SPR=warm(w,settled(w,z=-40.5),[I(forward=1,sprint=True)]*60)
add('stop_from_full_sprint','Release all keys at full ground sprint speed; slide stops via 0.005 threshold.',FL,SPR,[I()]*10,
    'settled at z=-40.5, then 60 ticks W+sprint')
add('sprint_jump_from_ground_sprint','One sprint-jump (W only, yaw 0) after >=1 tick at full ground sprint; lands tick 12.',FL,SPR,
    [I(forward=1,sprint=True,jump=True)]+[I(forward=1,sprint=True)]*12,'settled at z=-40.5, then 60 ticks W+sprint')
p=Player(w,settled(w,z=-50.5))
for _ in range(30): p.tick(I(forward=1,sprint=True))
k=0
while True:
    r=p.tick(I(forward=1,sprint=True,jump=True)); k+=1
    if k>120 and r['onGround']: break
CYC=p.state()
add('held_sprint_jump_cycle','Hold W+sprint+jump continuously in steady state (12-tick period), 36 ticks; avg 7.1268 m/s.',FL,CYC,
    [I(forward=1,sprint=True,jump=True)]*36,'settled at z=-50.5, 30 ticks W+sprint, then W+sprint+jump held until >120 ticks and on ground (snapshot is start of a jump tick)')
add('sprint_jump_45_strafe','Sprint-jump from full ground sprint: jump tick W only at yaw 0, then W+D (strafe -1) at yaw -45 for 11 air ticks + 1.',FL,SPR,
    [I(forward=1,sprint=True,jump=True,yaw=0.0)]+[I(forward=1,strafe=-1,sprint=True,yaw=-45.0)]*12,'settled at z=-40.5, then 60 ticks W+sprint')
add('sneak_walk','Hold W + sneak from standstill for 20 ticks.',FL,S0,[I(forward=1,sneak=True)]*20,'settled standing')
add('sneak_diagonal','Hold W + D + sneak at yaw -45 (moves along +Z) for 20 ticks.',FL,S0,[I(forward=1,strafe=-1,sneak=True,yaw=-45.0)]*20,'settled standing')
C2=[floor(x0=-3,x1=3,z0=-3,z1=3),{'type':'full','from':[-3,2,-3],'to':[3,2,3]}]
add('jump_ceiling_2','Standing jump under a ceiling 2.0 above the floor (full blocks at y=2); lands tick 3.',C2,settled(World(C2)),[I(jump=True)]+[I()]*5,'settled standing')
C25=[floor(x0=-3,x1=3,z0=-3,z1=3),{'type':'slabTop','from':[-3,2,-3],'to':[3,2,3]}]
add('jump_ceiling_2_5','Standing jump under a ceiling 2.5 above the floor (top slabs at y=2); lands tick 6.',C25,settled(World(C25)),[I(jump=True)]+[I()]*8,'settled standing')
z_start=1.0-HW-0.1
P1=[floor(x0=-3,x1=3,z0=-3,z1=6),{'type':'full','from':[-3,0,1],'to':[3,0,6]}]
add('jump_up_plus1','Jump onto a +1 full block: player box 0.1 short of the block face (z=1); jump tick 1 with no keys, W held from tick 2; lands on top at tick 9.',P1,
    settled(World(P1),z=z_start),[I(jump=True)]+[I(forward=1)]*10,'settled standing at z = 1 - 0.3F - 0.1')
P05=[floor(x0=-3,x1=3,z0=-3,z1=6),{'type':'slabBottom','from':[-3,0,1],'to':[3,0,6]}]
add('jump_up_plus0_5_slab','Jump onto a bottom slab (+0.5): same as jump_up_plus1 but with slabBottom; lands on tick 10.',P05,
    settled(World(P05),z=z_start),[I(jump=True)]+[I(forward=1)]*11,'settled standing at z = 1 - 0.3F - 0.1')
ST=[floor(x0=-3,x1=3,z0=-3,z1=12),{'type':'slabBottom','from':[-3,0,2],'to':[3,0,12]}]
add('step_up_slab_walking','Walk (W) from standstill into a bottom slab whose edge is at z=2; steps up 0.5 in one tick (tick 7) without losing speed.',ST,
    settled(World(ST)),[I(forward=1)]*20,'settled standing')
ED=[{'type':'full','from':[-3,-1,-4],'to':[3,-1,0]},{'type':'full','from':[-3,-5,-4],'to':[3,-5,8]}]
add('sneak_edge_guard','Sneak-walk (W+sneak) toward a ledge at z=1.0 with a 4-block drop beyond; centre must stay < 1.3 and the player never leaves the ground.',ED,
    settled(World(ED),z=0.5),[I(forward=1,sneak=True)]*40,'settled standing at z=0.5 on the upper floor')
WP=[floor(x0=-4,x1=4,z0=-4,z1=12),{'type':'water','from':[-4,0,-4],'to':[4,15,12]}]
WST=base_state(0.5,5.0,0.5,0.0,False)
add('water_idle_sink','Idle in deep still water (all source blocks), starting at rest; sinks toward -0.1 b/t.',WP,WST,[I()]*30,'placed at rest at (0.5,5,0.5), onGround false')
WST3=base_state(0.5,3.0,0.5,0.0,False)
add('water_hold_jump_rise','Hold jump in deep still water from rest; rises toward +0.1 b/t.',WP,WST3,[I(jump=True)]*30,'placed at rest at (0.5,3,0.5)')
add('water_horizontal_swim','Hold W in deep still water from rest (sinks at the same time); horizontal -> 0.098 b/t.',WP,WST,[I(forward=1)]*30,'placed at rest at (0.5,5,0.5)')
HP=[floor(x0=-3,x1=3,z0=-6,z1=6),{'type':'water','from':[-3,0,-6],'to':[3,2,6]},
    {'type':'full','from':[-3,0,3],'to':[3,3,3]},{'type':'water','from':[-3,4,3],'to':[3,5,3]},
    {'type':'full','from':[-3,0,-3],'to':[3,3,-3]},{'type':'water','from':[-3,4,-3],'to':[3,5,-3]}]
HST=base_state(0.5,2.4,0.5,0.0,False)
add('water_hop_blocked_plus_z','Swim (W+jump, yaw 0) at the surface of a 3-deep pool into a wall at z=3 with water on top of it: the box max edge sits exactly on z=3, the liquid test includes that column, so the hop never fires.',HP,HST,
    [I(forward=1,jump=True)]*60,'placed at rest at (0.5,2.4,0.5), onGround false')
add('water_hop_minus_z','Mirror of water_hop_blocked_plus_z toward the wall at z=-3 (yaw 180): the box min edge sits on z=-2, the wall column is not tested, so the hop fires (vy 0.3).',HP,HST,
    [I(forward=1,jump=True,yaw=180.0)]*60,'placed at rest at (0.5,2.4,0.5), onGround false')
LD=[floor(x0=-3,x1=3,z0=-3,z1=3),{'type':'full','from':[-3,0,1],'to':[3,12,1]},{'type':'ladder','facing':'north','from':[0,0,0],'to':[0,12,0]}]
add('ladder_climb','Stand in a north-facing ladder cell (ladder box z 0.875..1 against a wall at z=1) and hold W; climbs at 0.1176 b/t.',LD,
    settled(World(LD)),[I(forward=1)]*40,'settled standing at (0.5,0,0.5)')
add('ladder_descent','Start at rest at y=8 inside the ladder column, no input; descent clamped to 0.15 b/t.',LD,base_state(0.5,8.0,0.5,0.0,False),[I()]*25,
    'placed at rest at (0.5,8,0.5), onGround false')
ICE=[floor('ice')]
add('ice_walk','Hold W on ice from standstill for 60 ticks (top speed 0.207862 b/t).',ICE,settled(World(ICE),z=-40.5),[I(forward=1)]*60,'settled standing on ice at z=-40.5')
add('ice_sprint','Hold W+sprint on ice from standstill for 60 ticks (top speed 0.27022 b/t).',ICE,settled(World(ICE),z=-40.5),[I(forward=1,sprint=True)]*60,'settled standing on ice at z=-40.5')
SL=[floor('slime',x0=-3,x1=3,z0=-3,z1=3)]
wsl=World(SL); p=Player(wsl,base_state(0.5,0.0,0.5,0.0,True))
for i in range(6): p.tick(I())
while not p.onGround: p.tick(I())
add('slime_jump_bounce','Standing jump on a slime floor (jump on tick 1 only), then idle 59 ticks: bounces with decreasing peaks 1.2492, 0.9617, 0.5684, ...',SL,p.state(),
    [I(jump=True)]+[I()]*59,'from rest at y=0 on slime, idle until a tick ends on ground (standing on slime alternates ground/air ticks)')
WALL=[floor(x0=-3,x1=3,z0=-3,z1=6),{'type':'full','from':[-3,0,3],'to':[3,1,3]}]
add('sprint_into_wall','Hold W+sprint toward a 2-high wall at z=3: motionZ zeroed on contact (tick 10), sprinting false from the next tick while pressed against it.',WALL,
    settled(World(WALL)),[I(forward=1,sprint=True)]*16,'settled standing')
out={'tolerance':1e-6,'conventions':{
 'axes':'Minecraft axes: +X east, +Z south, +Y up; yaw 0 faces +Z, yaw 90 faces -X; yaw in degrees (float32).',
 'player_box':'half-width = fround(0.3) = 0.30000001192092896, height = fround(1.8) = 1.7999999523162842; pos = bottom centre; box built as (x-hw, y, z-hw, x+hw, y+h, z+hw); after each move pos = ((minX+maxX)/2, minY, (minZ+maxZ)/2).',
 'blocks':'blocks[]: {type, from:[x,y,z], to:[x,y,z]} inclusive integer cell ranges (from==to for one cell). Types: full, ice, slime (full cubes), slabBottom (y 0..0.5), slabTop (y 0.5..1), water (still source block, no collision, flow vector is zero in these layouts), ladder with facing north|south|west|east (box 0.125 thick: north z0.875..1, south z0..0.125, west x0.875..1, east x0..0.125). Empty cells are air. Slipperiness: ice 0.98, slime 0.8, all else 0.6.',
 'inputs':'per tick: forward in {-1,0,1} (W=+1), strafe in {-1,0,1} (A=+1, D=-1), jump (key held), sprint (sprint key held / toggle active), sneak (key held), yaw (deg, set at the start of the tick).',
 'setup':'pos, vel = motion at the start of tick 1 (before the 0.005 threshold), yaw, onGround/collidedHorizontally from the previous tick, sprinting, jumpTicks (jump cooldown), airFactor (jumpMovementFactor computed at the end of the previous tick: 0.02 or 0.026 as float32), sprintTicksLeft (600-tick sprint timeout; never reaches 0 in these vectors), sneaking (informational; sneak is a per-tick input). derivation says how the state was produced.',
 'expected':'per tick, after the tick: x,y,z = position after the move; vx,vy,vz = motion after gravity/drag/friction (i.e. start of next tick, before the threshold); onGround; sprinting.',
 'not_modelled':'double-tap sprint, pushOutOfBlocks, lava, soul sand, cobweb, potions, flowing water (none occur in these layouts).'},
 'vectors':V}
json.dump(out,open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'vectors.json'),'w'),indent=1)
print(len(V),"vectors")
e=V[[v['name'] for v in V].index('sneak_edge_guard')]['expected']
print("sneak edge z:",[round(a['z'],6) for a in e], "allGround",all(a['onGround'] for a in e), "max z", max(a['z'] for a in e))
