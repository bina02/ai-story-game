# 自作の効果音 (鐘・硬貨・エンディング)。numpy で合成。
import numpy as np, wave, sys
sr=44100
def bell(f0, dur, ratios=(0.5,1,1.19,1.5,2,2.52,3.01,4.07), decays=(2.2,1.6,1.1,0.9,0.7,0.5,0.35,0.25), amps=(0.35,1,0.45,0.3,0.4,0.18,0.12,0.06)):
    t=np.arange(int(sr*dur))/sr
    y=sum(a*np.sin(2*np.pi*f0*r*t+r)*np.exp(-t/(d*dur/2.5)) for r,d,a in zip(ratios,decays,amps))
    y*=np.minimum(1,t/0.004)
    return y
def write(name,y):
    y=y/np.abs(y).max()*0.7
    fade=int(sr*0.05); y[-fade:]*=np.linspace(1,0,fade)
    w=wave.open(name,"wb");w.setnchannels(1);w.setsampwidth(2);w.setframerate(sr)
    w.writeframes((y*32767).astype(np.int16).tobytes());w.close()
def mix(parts,total):
    out=np.zeros(int(sr*total))
    for off,y in parts:
        i=int(sr*off); out[i:i+len(y)]+=y[:len(out)-i]
    return out
d=sys.argv[1]
# 章の始まり: 低い教会の鐘が一度
write(f"{d}/chapter.wav", bell(146.8, 3.2))
# 硬貨: 金属的な短い 2 音
ping=lambda f: bell(f,0.35,ratios=(1,2.76,5.4),decays=(0.25,0.12,0.06),amps=(1,0.5,0.25))
write(f"{d}/coin.wav", mix([(0,ping(1975)),(0.07,ping(2637))],0.45))
# 良い結末: 長調の鐘のアルペジオ (D F# A D)
write(f"{d}/endGood.wav", mix([(i*0.22,bell(f,2.6)*0.8) for i,f in enumerate([293.7,370,440,587.3])],3.4))
# 悲しい結末: 低い弔いの鐘 + 半音ぶつかる響き
write(f"{d}/endBad.wav", mix([(0,bell(98,3.6)),(0.02,bell(103.8,3.4)*0.35),(1.4,bell(87.3,2.2)*0.6)],3.8))
