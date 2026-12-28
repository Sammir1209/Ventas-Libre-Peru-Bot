'use strict';

/*
 * Lucide v0.439.0, official user-round, shield-question and id-card vector
 * geometry from the existing dashboard dependency (ISC License).
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022
 * as part of Feather (MIT). All other copyright (c) for Lucide are held
 * by Lucide Contributors 2022.
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */

const { Path2D } = require('@napi-rs/canvas');
const SHIELD = 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z';
const ICONS = Object.freeze({
  role: [['circle',12,8,5],['path','M20 21a8 8 0 0 0-16 0']],
  verification: [['path',SHIELD],['path','M9.1 9a3 3 0 0 1 5.82 1c0 2-3 3-3 3'],['path','M12 17h.01']],
  id: [['path','M16 10h2'],['path','M16 14h2'],['path','M6.17 15a3 3 0 0 1 5.66 0'],
    ['circle',9,11,2],['path','M4 5H20Q22 5 22 7V17Q22 19 20 19H4Q2 19 2 17V7Q2 5 4 5Z']],
});

function drawIcon(ctx, name, x, y, size, color) {
  if (!ICONS[name]) return;
  ctx.save();
  try {
    ctx.translate(x,y);
    ctx.scale(size/24,size/24);
    ctx.strokeStyle=color;ctx.lineWidth=2;ctx.lineCap='round';ctx.lineJoin='round';
    for (const shape of ICONS[name]) {
      if (shape[0]==='path') ctx.stroke(new Path2D(shape[1]));
      else { ctx.beginPath();ctx.arc(shape[1],shape[2],shape[3],0,Math.PI*2);ctx.stroke(); }
    }
  } finally { ctx.restore(); }
}
module.exports={drawIcon};
