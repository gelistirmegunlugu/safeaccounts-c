"""Referans ölçümlerini (1568 px) taban koordinatlara (1110x643 içerik alanı) çevirip layout dosyalarını yazar."""
import json,re
A=json.load(open('docs/layout.original.json'));B=json.load(open('docs/reference-layout.original.json'))
K=1.568; S=.9003; TX=-.26; TY=-15
bx=lambda x:round((x/K-TX)/S,1); by=lambda y:round((y/K-TY)/S,1); bl=lambda d:round(d/K/S,2)
def box(x0,y0,x1,y1): return [bx(x0),by(y0),bl(x1-x0),bl(y1-y0)]
# foil frame (old rectified coords -> new foil coords)
import math
ang=12.6; PS=.297; PV=(745.5,325)
def rot(x,y,d): t=math.radians(d);return x*math.cos(t)-y*math.sin(t),x*math.sin(t)+y*math.cos(t)
def toFoil(cx,cy): # 1000 px tuval → yeni folyo pikseli
    x,y=rot(cx-PV[0],cy-PV[1],-ang); return 565+x/PS,696+y/PS
def old(u,v,a=10.5,sc=.28,pv=(756,337)): # eski doğrultulmuş kare → tuval → yeni folyo
    x,y=rot((u-565)*sc,(v-696)*sc,a); return toFoil(pv[0]+x,pv[1]+y)
def card(x,y): return [round(v) for v in old(x,y,11.5,.29,(744,325.5))]
def path(p):
    n=[0]
    return re.sub(r'(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)',lambda m:'%d %d'%tuple(round(v) for v in old(float(m[1]),float(m[2]))),p)
def common(L,ref):
    pg=L['productGroup']; pg['clockwiseDegrees']=ang
    pg['pivotInCanvas']=list(PV) if ref else [bx(PV[0]*K),by(PV[1]*K)]
    pg['scale']=PS if ref else round(PS/S,4)
    pg['cards']['backToFront']=[
     {"id":"gold","name":"Altın kart","center":card(446,140),"width":640,"angleDeg":-21.6,"tint":"#F7AC16"},
     {"id":"red","name":"Kırmızı kart","center":card(772,111),"width":640,"angleDeg":11,"tint":"#E3060F"},
     {"id":"black","name":"Siyah kart","center":card(594,54),"width":640,"angleDeg":-2.4,"tint":"#48608A"}]
    pg['cards']['logoCenterOnFrontCard']=[567,492]; pg['cards']['logoDiameter']=812
    pg['cards']['clipPath']="M-900 -1200 H2100 V95 L1046 150 L1020 330 L1018 1200 L112 1200 L110 330 L84 150 L-900 95 Z"
    pg['graphics']=[
     {"id":"upper-left","name":"Üst sol şerit","path":path("M45 412 Q150 280 330 193 L430 193 Q190 290 100 405 Q60 450 42 500 Z")},
     {"id":"lower-left-a","name":"Alt sol şerit 1","path":path("M277 820 Q140 870 70 950 Q35 985 18 1015 L8 1085 Q40 1030 100 975 Q190 900 277 820 Z")},
     {"id":"lower-left-b","name":"Alt sol şerit 2","path":path("M265 887 Q170 930 130 990 Q100 1030 78 1065 Q120 1030 150 1000 Q210 950 265 887 Z")},
     {"id":"lower-right-a","name":"Alt sağ şerit 1","path":path("M1010 768 Q900 830 840 900 Q780 950 730 1000 Q800 955 880 915 Q950 880 1010 866 Z")},
     {"id":"lower-right-b","name":"Alt sağ şerit 2","path":path("M1010 904 Q900 930 800 1000 Q600 1110 325 1218 L525 1222 Q650 1130 800 1060 Q900 1000 1010 974 Z")}]
    pg['stripeGradient']=["#A86400","#F0AE0A","#FFE224","#FFE95A","#F5B70C","#D98E02","#FFDB20","#E09A06"]
    t=math.radians(ang);c,s=math.cos(t),math.sin(t);piv=PV
    def loc(x0,y0,x1,y1):
        X=(x0+x1)/2/K-piv[0];Y=(y0+y1)/2/K-piv[1];sc=PS;w=(x1-x0)/K/sc;h=(y1-y0)/K/sc
        return [round((c*X+s*Y)/sc+565-w/2),round((-s*X+c*Y)/sc+696-h/2),round(w),round(h)]
    pg['amount'].update(boxXYWH=loc(988,367,1403,533),angleDeg=-ang,color="#FFE600",
      candidates=[{"font":"SA Grotesk 88","spacing":-.022,"slant":15},{"font":"SA Grotesk 75","spacing":-.02,"slant":12},{"font":"SA Vurgu","spacing":-.028,"slant":10}])
    pg['unit'].update(boxXYWH=loc(1030,537,1280,676),angleDeg=-ang,font="SA Grotesk 88",spacing=-.04,slant=13)
    g=lambda x,y:[round(v) for v in old(x,y)]
    pg['glintsXYRadius']=[g(868,247)+[250],g(700,1070)+[200]]
    L['background'].update(color="#FFE203",halftone="#F28C00",halftoneOpacity=.85)
    h=L['headline']; h.update(middleAngleDeg=-3.1,bottomAngleDeg=-6,brushColor="#CC0303",outline="#000000",
      fonts={"steam":"Fira Sans Condensed","level":"SA Vurgu","raise":"SA Vurgu"},spacing={"steam":.0,"level":.004,"raise":.012},slant={"steam":0,"level":10.5,"raise":15.5})
    return L
common(A,False)
A['contentBoxesXYWH'].update(steamIcon=box(96,63,298,268),steamText=box(318,102,830,240),levelText=box(52,271,877,543),raiseTextBounds=box(82,545,858,815))
A['contentBoxesXYWH']['brushBounds']=box(12,510,908,850)
A['headline']['brushBox']={"center":[bx(460),by(680)],"width":bl(895),"height":bl(287),"lean":bl(-30)}
A['headline']['levelBox']={'center':[bx(464.4),by(403)],'width':bl(837),'height':bl(246)}
A['headline']['raiseBox']={'center':[bx(473.6),by(664.6)],'width':bl(782),'height':bl(232)}
n=1110/1568; o=lambda x0,y0,x1,y1:[round(x0*n,1),round(643+(y0-861)*n,1),round((x1-x0)*n,1),round((y1-y0)*n,1)]
A['contentBoxesXYWH'].update(setText=o(53,882,534,962),separator=o(579,880,585,978),bolt=o(623,881,679,977),deliveryText=o(710,882,1522,962))
A['band']={"background":"#000000","color":"#FFFFFF","boltColor":"#FFE203","font":"SA Grotesk 75","fontSize":69,"spacing":-.004,"wordGap":.27,"labels":{"set":"KART SETİ"}}
dr=lambda a:[[bx(a[0]),by(a[1]),bl(a[2])],[bx(a[3]),by(a[4]),bl(a[5])]]
A['accents']={"color":"#000000","left":[dr(x) for x in[(958,181,9.5,991,250,3),(921,237,9,974,280,3),(925,306,9,975,311,3)]],
 "right":[dr(x) for x in[(1473,579,9,1407,625,3),(1493,650,10.5,1415,661,3),(1447,724,9,1394,692,3)]]}
A['productShadow']={"color":"#C46A00","dx":78,"dy":62,"blur":62,"opacity":.95,"contact":.75}
common(B,True)
A['sizes']=[[1110,750],[1000,640],[555,380],[1000,527],[1000,747],[950,710]]
for f,L in(('layout.json',A),('reference-layout.json',B)): json.dump(L,open(f,'w'),ensure_ascii=False,indent=1)
