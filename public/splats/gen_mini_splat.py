# gen_mini_splat.py — 900-splat micro version for software-rendering tests
import numpy as np
rng = np.random.default_rng(0)
pos = rng.normal(size=(700,3)); pos /= np.linalg.norm(pos,axis=1,keepdims=True)
pos *= 1.4
scale = np.full((700,3), 0.06, np.float32)
rgba = np.tile(np.array([232,200,60,255],np.uint8), (700,1))
quat = np.full((700,4), 128, np.uint8)
heart = rng.uniform(-1,1,(120,3))*0.55 + [-2.35,0.4,0.2]
cube  = rng.uniform(-1,1,(80,3))*0.55 + [2.35,0.4,0]
for cloud, col in ((heart,(230,40,60)), (cube,(60,90,255))):
    pos = np.vstack([pos, cloud]); scale = np.vstack([scale, np.full((len(cloud),3),0.05,np.float32)])
    rgba = np.vstack([rgba, np.tile(np.array(list(col)+[255],np.uint8),(len(cloud),1))]); quat = np.vstack([quat, np.full((len(cloud),4),128,np.uint8)])
buf = pos.astype('<f4').tobytes() + scale.astype('<f4').tobytes() + rgba.tobytes() + quat.tobytes()
open('/root/dashboard_v3/public/splats/dreamballz-mini.splat','wb').write(buf)
print('mini:', len(pos), 'splats,', len(buf)//1024, 'KB')