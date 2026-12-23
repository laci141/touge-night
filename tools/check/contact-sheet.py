"""Small previews with names and sizes, for looking through a folder. Usage: contact-sheet.py <out.png> <pictures ...>. Needs opencv."""
import cv2,sys,glob,os,numpy as np
out,*fs=sys.argv[1:]; T=[]
for f in fs:
    i=cv2.imread(f,cv2.IMREAD_UNCHANGED)
    if i is None: print('bad',f); continue
    if i.ndim==2: i=cv2.cvtColor(i,cv2.COLOR_GRAY2BGR)
    if i.shape[2]==4: a=i[...,3:]/255.; i=(i[...,:3]*a+np.array([120,90,60])*(1-a)).astype(np.uint8)
    h,w=i.shape[:2]; k=min(300/w,230/h); s=cv2.resize(i,(max(1,int(w*k)),max(1,int(h*k))),interpolation=cv2.INTER_AREA); c=np.zeros((256,300,3),np.uint8); c[:s.shape[0],:s.shape[1]]=s
    cv2.putText(c,f'{os.path.basename(f)} {w}x{h}',(2,250),0,.42,(255,255,255),1); T.append(c)
while len(T)%6: T.append(np.zeros((256,300,3),np.uint8))
cv2.imwrite(out,np.vstack([np.hstack(T[i:i+6]) for i in range(0,len(T),6)])); print(len(fs))
