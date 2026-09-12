import sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from checkpoint import LivingCheckpoint, SEED_FITNESS
def main():
    ckpt=LivingCheckpoint(); seed=ckpt.load_checkpoint()
    assert abs(seed['fitness']-SEED_FITNESS)<1e-3
    bad=ckpt.evaluate_public_suite({'suite_id':'swebench_verified','harness_id':'blog','scaffold':'x','split':'verified','score':0.97,'citation_url':'https://example.com','claim_source':'aggregator_paste'})
    assert bad['accepted'] is False
    print('PASS', seed['fitness'])
    return 0
if __name__=='__main__':
    raise SystemExit(main())
