import { describe, expect, it } from 'vitest';
import { withGroupControlLock, getGroupControlQueueSize } from '../../lib/groupControlQueue.js';

describe('per-group control serialization',()=>{
  it('serializes transitions in one group while allowing independent groups to proceed',async()=>{
    const order=[];
    let release;
    const gate=new Promise(resolve=>{release=resolve;});
    const first=withGroupControlLock('group-a',async()=>{order.push('a-start');await gate;order.push('a-end');});
    const second=withGroupControlLock('group-a',async()=>{order.push('a-second');});
    const independent=withGroupControlLock('group-b',async()=>{order.push('b-start');});
    await independent;
    expect(order).toEqual(['a-start','b-start']);
    release();
    await Promise.all([first,second]);
    expect(order).toEqual(['a-start','b-start','a-end','a-second']);
    expect(getGroupControlQueueSize()).toBe(0);
  });
});
