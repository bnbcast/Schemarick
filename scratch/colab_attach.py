import sys
sys.path.insert(0, r'C:\Users\User\AppData\Local\uv\cache\archive-v0\-KmlsT61-tuEGqOo')
from colab_cli.common import State
from colab_cli.state import SessionState
st = State()
assigns = st.client.list_assignments()
for a in assigns:
    print('FOUND', a.endpoint, getattr(a,'accelerator',None), getattr(a,'machine_shape',None), getattr(a,'variant',None))
a = next((x for x in assigns if x.endpoint == 'gpu-a100-hm-ass1c0-23rx25ea1dksr'), None)
if a is None:
    print('NO_SESSION')
else:
    info = a.runtime_proxy_info
    s = SessionState(
        name='mcu-train', token=info.token, url=info.url, endpoint=a.endpoint,
        token_expires_at=info.expires_at(),
        variant=str(getattr(a, 'variant', 'GPU')), accelerator=str(getattr(a, 'accelerator', 'A100')),
        machine_shape=str(getattr(a, 'machine_shape', 'HIGH_RAM')),
    )
    st.store.add(s)
    print('ADDED', s.name, s.endpoint, s.url, s.token_expires_at)
