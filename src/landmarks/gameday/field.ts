import * as THREE from 'three';
import { Boards } from './field-boards';
import { flags } from './field-cloth';
import { Feed } from './field-feed';
import { ink } from './field-ink';
import { party } from './field-party';
import { hang, printing, Sheet, signs } from './field-print';
import { turf } from './field-turf';
import { flagList, walls } from './field-walls';
import { DECKS } from './seats';
import { type Make, TUNNEL } from './types';

/** The turf with its lines and words, the colours of the team all around it, flags, boards, and what flies after a touchdown. */
export const field: Make = function* (site) {
  const { game, me, small } = site, object = new THREE.Group(); yield;
  const book = yield* ink(small), ground = yield* turf(book.map, small, (x, z) => site.ground(x, z)); object.add(ground.mesh); yield;

  const sheet = new Sheet(2600, book), s = signs(); yield* walls(sheet, (x, z) => site.ground(x, z)); yield;
  const print = printing(book, s), board = hang(sheet, print), boards = new Boards(sheet, s, game); object.add(board.mesh); yield;
  const feed = small ? null : new Feed(board.mesh);

  const seat = (bay: number, row: number, across: number) => {
    const { corners: [a, b, c, d], rows } = DECKS.find((q) => q.bay === bay && q.level === 0)!, k = (row + 0.5) / rows, mix = (i: number) => (a[i] + (b[i] - a[i]) * across) * (1 - k) + (d[i] + (c[i] - d[i]) * across) * k; return [mix(0), mix(1), mix(2)] as [number, number, number];
  };
  const cloth = flags(flagList(small, seat), book, small); object.add(cloth.mesh); yield;
  const cheer = party(small); object.add(cheer.group); yield;

  // At night the lamps of the roof light the rider too. In the map of lamps they hang low and close together: so they reach the sides of things, and nothing of them gets out through the walls.
  site.lamps([-24, -8, 8, 24].flatMap((x) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap((k) => [x, 14, k * 14, 150, 56, 0, 0, 0.94, 1, 1.05])));
  return { object, update(dt) {
    if (boards.update()) board.send();
    // Whoever can see the field gets it first, so the card need not paint the old one below it. From outside the walls hide it.
    ground.mesh.renderOrder = me.inside || me.y > 30 ? -1 : 0;
    if (feed && boards.live && me.away < 330) { // the players belong to play.ts and hang beside this part
      const men = object.parent?.children.find((o) => o.name === 'play'); if (men?.visible) { feed.update(dt, game, [ground.mesh, men], me.away); s.uFeed.value = feed.to.textures[0]; s.uPlay.value.w = feed.ready ? 1 : 0; }
    }
    cloth.gust.value += (Math.min(1, game.thrill * 1.2) - cloth.gust.value) * Math.min(1, dt * 1.5);
    const up = game.raise >= 0 ? game.raise : game.phase === 'final' && game.since > 35 ? 0 : 1, { hoist } = cloth; hoist.value += Math.max(-dt / 9, Math.min(dt / 6, up - hoist.value));
    for (const e of game.events) if (e.good === 'home' && (e.what === 'touchdown' || e.what === 'fieldgoal')) cheer.go(e.what === 'touchdown', Math.sign(e.z || -game.way));
    // After a game that is won it rains paper three times.
    if (game.phase === 'final' && game.home > game.away && Math.floor(game.since / 15.5) !== Math.floor((game.since - dt) / 15.5) && game.since < 40) cheer.go(true, -1);
    cheer.update(dt);
    // Nobody rides into the mats: a round body behind the nearest point of the wall goes along with the rider.
    const e = (me.x / 34.4) ** 4 + (me.z / 65.5) ** 4;
    if (e > 0.6 && e < 1.6 && !(me.x > TUNNEL.from - 1 && me.x < TUNNEL.to + 1 && me.z < 0)) {
      const k = e ** -0.25, x = me.x * k, z = me.z * k, u = x ** 3 / 34.4 ** 4, v = z ** 3 / 65.5 ** 4, l = Math.hypot(u, v); site.solid(x + (u / l) * 3, z + (v / l) * 3, 3);
    }
  }, close() { book.map.dispose(); ground.close(); feed?.close(); } };
};
