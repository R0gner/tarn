// tarn · the finger helper of the overlay scenarios: touch events carry the times a gesture would have had on a calm host, so the speeds the
// kit reads from event.timeStamp do not depend on how fast a loaded process gets around to sending them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { finger } from '../tools/verify/overlay.mjs';

test('finger: the events carry the planned times, whatever the host needs to send them', async () => {
  const sent = [];
  let clock = 1000;   // this host's clock: every send alone takes a quarter second
  const f = finger({ send: async (m, p) => { sent.push([m, p]); clock += 0.25; } }, { now: () => clock });
  const at = (ms) => 1000 + ms / 1000;

  await f.down(10.4, 20.6);
  await f.move(30.4, 40.6, 30);
  await f.move(50, 60, 16);
  await f.move(70, 80, 16);
  await f.up(90, 100, { afterMs: 16 });

  assert.deepEqual(sent.map(([, p]) => p.type), ['touchStart', 'touchMove', 'touchMove', 'touchMove', 'touchEnd']);
  assert.deepEqual(sent.map(([, p]) => p.timestamp), [at(0), at(30), at(46), at(62), at(78)],
    '30 ms until the first move, 16 ms per move, 16 ms until the release – as on a calm host');
  assert.ok(clock - 1000 >= 1.25, 'the fake host took far longer than the gesture itself');
  assert.deepEqual(sent.map(([, p]) => p.touchPoints), [
    [{ x: 10, y: 21, id: 0 }], [{ x: 30, y: 41, id: 0 }], [{ x: 50, y: 60, id: 0 }], [{ x: 70, y: 80, id: 0 }], [],
  ], 'coordinates are rounded, the release has no touch points');
});

test('finger: a held release takes the real time, a new down starts a new plan', async () => {
  const sent = [];
  let clock = 2000;
  const f = finger({ send: async (m, p) => { sent.push([m, p]); clock += 0.5; } }, { id: 4, now: () => clock });

  await f.down(5, 5);
  await f.move(15, 5, 20);
  await f.move(25, 5, 16);
  assert.equal(sent[1][1].timestamp, 2000.02, 'the move keeps its planned time although the host is half a second late');
  const real = clock;
  await f.up(35, 5, { held: true });
  assert.equal(sent[3][1].timestamp, real, 'held: the moment the finger really lifted');
  assert.notEqual(sent[3][1].timestamp, 2000.036);

  const t1 = clock;
  await f.down(1.4, 2.6);
  assert.equal(sent[4][1].timestamp, t1, 'a new gesture starts at the time it went down');
  assert.deepEqual(sent[4][1].touchPoints, [{ x: 1, y: 3, id: 4 }], 'the finger id is the one given');
  await f.up(0, 0);
  assert.equal(sent[5][1].timestamp, t1, 'released without a move: right after the down');
});
