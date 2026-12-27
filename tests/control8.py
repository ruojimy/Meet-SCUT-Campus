"""Test all local narration with the V8 control path."""
import sys,json,struct,io,wave
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import server
import numpy as np
count=0
for card in server.CARDS.values():
    text=card['text']
    if not server.audio_path(text).exists():continue
    packet=server.voice(text)
    length=struct.unpack_from('<I',packet)[0]
    meta=json.loads(packet[4:4+length])
    with wave.open(io.BytesIO(packet[4+length:])) as w:
        duration=w.getnframes()/w.getframerate()
    poses=np.asarray(meta['face8'])
    assert poses.shape[1]==7 and abs(len(poses)/60-duration)<.06
    assert np.isfinite(poses).all() and np.max(poses[:,0])>.3
    assert poses[0,0]==0
    count+=1
print(count,'cached cards with V8 controls')
assert count>0
