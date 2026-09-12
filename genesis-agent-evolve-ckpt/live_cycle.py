from checkpoint import LivingCheckpoint
import json
def run(n_children=6, sigma=0.018, seed=7):
    ckpt = LivingCheckpoint()
    parent = ckpt.load_checkpoint()
    print('HEAD', parent['checkpoint_id'], parent['fitness'])
    accepted=0
    for i in range(n_children):
        child = ckpt.evolve_step(parent_id=parent['checkpoint_id'], sigma=sigma, seed=seed+i)
        score = ckpt.score_improvement(child['checkpoint_id'], parent['checkpoint_id'])
        decision = ckpt.commit_elite(child['checkpoint_id'])
        print(i, child['fitness'], decision.get('accepted'), decision.get('reasons'))
        if decision.get('accepted'):
            accepted += 1
            parent = ckpt.load_checkpoint('HEAD')
    print(json.dumps({'head': ckpt.head['checkpoint_id'], 'accepted': accepted}))
    return accepted
if __name__ == '__main__':
    run()
