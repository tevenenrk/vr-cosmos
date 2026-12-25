// Okolica mola w Kołobrzegu według otwartych map (OpenStreetMap / Overture): obrys mola i pawilonu, latarnie i ławki, falochrony portu.
// Dorobione „na oko”: poręcze, kosze plażowe, parawany, plażowicze, ostrogi, mewy i statek wycieczkowy.
// Układ jak w kolobrzeg.js: środek = wyrzutnia, +x wschód, +y góra, +z południe [m].
import * as THREE from 'three';
import { mulberry } from './pad-ground.js';

export const PIER = [-8730.2, 0, 1436.2], PIER_H = 4.4;                   // widz: okrągły koniec głowicy mola, przodem do wyrzutni; wysokość pomostu nad morzem
const SHAFT = [[-8785.4, 1444.1], [-8790.6, 1636], [-8781.8, 1636], [-8776.1, 1444.1]];
const LAMPS = [[-8784, 1447], [-8776.9, 1447], [-8784.6, 1462], [-8777.4, 1463], [-8785, 1477], [-8777.8, 1479], [-8785.6, 1493], [-8778.2, 1495], [-8786, 1508], [-8778.6, 1510], [-8786.4, 1524], [-8779, 1526], [-8786.8, 1539], [-8779.5, 1541], [-8787.2, 1555], [-8779.9, 1557], [-8787.7, 1570], [-8780.3, 1572], [-8788.1, 1586], [-8780.7, 1588], [-8788.6, 1602], [-8781.1, 1603], [-8789.4, 1618], [-8781.6, 1619], [-8789.8, 1633], [-8782.2, 1634]];
const BENCHES = [[-8781, 1455], [-8782, 1486], [-8783, 1517], [-8784, 1547], [-8785, 1579], [-8785.6, 1606]];
const DECK = [[-8740.5,1426.6],[-8742.5,1427.8],[-8744,1429.2],[-8792.5,1417.1],[-8794.3,1417.4],[-8795.2,1418.1],[-8795.8,1419.3],[-8795.7,1442],[-8795.8,1444],[-8793.4,1444],[-8785.4,1444.1],[-8776.1,1444.1],[-8737.4,1444.6],[-8737.1,1447.1],[-8733.7,1446.7],[-8730.7,1445.2],[-8728.2,1442.8],[-8726.7,1439.7],[-8726.2,1436.3],[-8726.8,1433],[-8728.5,1430],[-8731.1,1427.7],[-8734.2,1426.3],[-8737.6,1426]];
const PAWILON = [[-8767.5,1427.4],[-8767.6,1432.3],[-8767.6,1435.3],[-8767.6,1436.2],[-8767.6,1437],[-8739.4,1438],[-8738.8,1438.4],[-8738,1438.8],[-8737.1,1439],[-8736,1438.7],[-8735.3,1438],[-8734.8,1437.2],[-8734.7,1436.3],[-8734.8,1435.4],[-8735.2,1434.6],[-8736,1434],[-8736.8,1433.8],[-8737.8,1433.8],[-8738.4,1434.2]];
const FALOCHRONY = [[[-9445.1,1569.1],[-9436.3,1594.5],[-9403.5,1707.8],[-9410.9,1709.7],[-9407,1721.3],[-9384.9,1721.5],[-9384.8,1700.9],[-9398.1,1700.9],[-9401.5,1686.8],[-9389.1,1682.1],[-9390.3,1678.4],[-9402.7,1682.8],[-9417,1642.1],[-9403,1637.7],[-9403.9,1634.6],[-9417.9,1639],[-9432.8,1594.4],[-9417.1,1590.1],[-9418,1586.7],[-9433.9,1591.3],[-9448.8,1549.5],[-9432.2,1543.4],[-9433.8,1539.9],[-9450.5,1545.6],[-9453.7,1537.4],[-9469.8,1509.3],[-9454.2,1500],[-9456.4,1496.9],[-9471.8,1505.7],[-9497,1470.1],[-9482.9,1459.3],[-9484.9,1457],[-9498.8,1467.6],[-9527.9,1435.1],[-9515.6,1421.6],[-9518.1,1419.5],[-9530.4,1432.6],[-9562.4,1404.2],[-9552.2,1389.5],[-9554.6,1387.7],[-9565,1402.1],[-9603.8,1376.4],[-9591.9,1358.7],[-9594.7,1356.7],[-9606.6,1374.6],[-9647.2,1346],[-9653,1346.6],[-9656.1,1351.1],[-9655,1355.9],[-9652.3,1357.9],[-9619.9,1371.1],[-9567.3,1406.8],[-9520.8,1449.3],[-9501.5,1471.8],[-9475,1509.5],[-9457.5,1540.5]],
  [[-9320.2,1616.8],[-9333,1609.8],[-9341.6,1600.6],[-9345.8,1585.6],[-9361,1514.2],[-9374,1474.3],[-9386.7,1444.7],[-9403,1412.8],[-9417.2,1391.5],[-9460.5,1336.4],[-9499.8,1293],[-9587.9,1222.4],[-9613.3,1192.3],[-9618.3,1192],[-9622.1,1195.6],[-9621.9,1201.4],[-9619.1,1204.4],[-9582.7,1233.5],[-9595.8,1250.5],[-9592.8,1253],[-9579.6,1235.8],[-9543.2,1264.3],[-9555.7,1280],[-9552.7,1282.7],[-9540.2,1266.8],[-9505.1,1295.3],[-9502.6,1298.1],[-9516,1310.9],[-9513.4,1313.4],[-9499.8,1301.2],[-9475.7,1328],[-9484,1335.1],[-9481.6,1337.8],[-9473.1,1330.7],[-9459.4,1345],[-9462.6,1348.1],[-9461.1,1349.7],[-9457.9,1346.6],[-9451.5,1353.6],[-9454.8,1356.7],[-9453.4,1358.2],[-9450.1,1355.2],[-9448.3,1357.2],[-9443.5,1363.6],[-9446.7,1366.2],[-9445.6,1367.7],[-9442.3,1365.3],[-9439.9,1368.5],[-9448.8,1375],[-9447,1377.2],[-9438.1,1371],[-9436.1,1373.4],[-9439.2,1375.9],[-9438,1377.4],[-9435,1374.9],[-9428.4,1383.6],[-9431.2,1386.1],[-9430.2,1387.5],[-9427.3,1385.1],[-9421.1,1393.6],[-9424,1395.7],[-9423.1,1397],[-9420.2,1394.9],[-9414.2,1404],[-9417.1,1405.7],[-9416.4,1407.1],[-9413.4,1405.2],[-9408.1,1414],[-9409.9,1415.1],[-9409,1416.4],[-9407.1,1415.3],[-9406,1417],[-9412.6,1419.4],[-9410.4,1423.2],[-9405,1418.7],[-9401.9,1424.6],[-9403.7,1425.6],[-9402.8,1427.1],[-9401,1426.3],[-9399.2,1429.7],[-9408.5,1434.6],[-9407,1437.5],[-9397.8,1432.4],[-9396.2,1435.5],[-9398,1436.4],[-9397,1438.1],[-9395.3,1437.2],[-9390.8,1446.7],[-9392.1,1447.3],[-9390.2,1448.2],[-9386,1457.5],[-9387.8,1458.4],[-9387.1,1459.9],[-9385.2,1459.1],[-9381,1468.8],[-9382.7,1469.5],[-9382.1,1471.2],[-9380.3,1470.5],[-9376.6,1480.4],[-9378.3,1481],[-9377.7,1482.6],[-9376,1482.1],[-9372.8,1491.4],[-9374.6,1492],[-9374,1493.8],[-9372.2,1493.2],[-9370.9,1497.1],[-9380.5,1500.1],[-9379.5,1502.7],[-9370.1,1499.6],[-9369.1,1502.5],[-9370.9,1503.2],[-9370.2,1504.9],[-9368.5,1504.3],[-9365.8,1513.6],[-9367.7,1514.2],[-9367.1,1515.9],[-9365.4,1515.4],[-9362.7,1525.6],[-9365.5,1526.6],[-9364.9,1528.3],[-9362.3,1527.5],[-9360.2,1538],[-9362.6,1538.6],[-9362.1,1540.4],[-9359.9,1539.9],[-9358.9,1544.8],[-9364.6,1545.9],[-9364,1548.4],[-9358.3,1547.3],[-9357.5,1550.6],[-9360,1551.3],[-9359.6,1552.8],[-9357.2,1552.1],[-9355.1,1562.5],[-9357.3,1562.8],[-9356.7,1565.1],[-9354.7,1564.7],[-9352.8,1573.8],[-9354.6,1574.2],[-9354.1,1575.9],[-9352.4,1575.5],[-9350.1,1585.5],[-9351.5,1585.8],[-9351.1,1587.5],[-9349.7,1587.1],[-9346.5,1598.1],[-9347.3,1599.1],[-9346.3,1598.8],[-9344.8,1603.6],[-9349.9,1605.3],[-9342.1,1631.6],[-9326,1628.4]]];

const WHITE = [214, 216, 218], STONE = [150, 147, 140], DARKST = [104, 104, 102], WOOD = [124, 98, 72], STEEL = [120, 124, 130];
export function buildMolo({ collector, heightAt, curv, SEA_Y, U, keep, FLOG, VLOG, AIR }) {
  const M = collector(), R = mulberry(2024), yP = SEA_Y + PIER_H - curv(-8780, 1440), out = { meshes: [], update: null };
  // bryła o dowolnym obrysie: ścianki i wierzch
  const slab = (poly, y0, y1, side, top, kSide = 2, kTop = 2, inset = 0, under = null) => {
    const v = poly.map(p => new THREE.Vector2(p[0], p[1])), cw = THREE.ShapeUtils.area(v) > 0, n = v.length; let cx = 0, cz = 0; for (const p of v) { cx += p.x / n; cz += p.y / n; } if (inset) for (const p of v) { const l = Math.hypot(p.x - cx, p.y - cz); p.x += (p.x - cx) / l * inset; p.y += (p.y - cz) / l * inset; }
    for (let i = 0; i < n; i++) { let a = v[i], b = v[(i + 1) % n]; if (cw) [a, b] = [b, a]; const l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.05) continue; M.quad([a.x, y0, a.y], [b.x, y0, b.y], [b.x, y1, b.y], [a.x, y1, a.y], [-(b.y - a.y) / l, 0, (b.x - a.x) / l], side, kSide, l, [0, y1 - y0]); }
    const i0 = M.n; for (const p of v) M.v(p.x, y1, p.y, 0, 1, 0, top, kTop, 0, 9);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, [])) { const s = (v[b].x - v[a].x) * (v[c].y - v[a].y) - (v[b].y - v[a].y) * (v[c].x - v[a].x); if (s < 0) M.idx(i0 + a, i0 + b, i0 + c); else M.idx(i0 + a, i0 + c, i0 + b); }
    if (under) { const j0 = M.n; for (const p of v) M.v(p.x, y0, p.y, 0, -1, 0, under, 2, 0, 9); for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(v, [])) { const s = (v[b].x - v[a].x) * (v[c].y - v[a].y) - (v[b].y - v[a].y) * (v[c].x - v[a].x); if (s < 0) M.idx(j0 + a, j0 + c, j0 + b); else M.idx(j0 + a, j0 + b, j0 + c); } }
  };
  const bar = (a, b, y, w, h, col) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); M.box((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, l, h, w, col, 2, Math.atan2(dz, dx)); };
  const rail = pts => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); bar(a, b, yP + 1.06, 0.075, 0.06, WHITE); for (const q of [0.2, 0.48, 0.76]) bar(a, b, yP + q, 0.03, 0.03, WHITE); const n = Math.max(1, Math.round(l / 2.2)); for (let k = 0; k < n; k++) M.box(a[0] + (b[0] - a[0]) * k / n, yP, a[1] + (b[1] - a[1]) * k / n, 0.07, 1.08, 0.07, WHITE); } };

  // ---- pomost, pale, poręcze, latarnie, ławki
  slab(DECK, yP - 0.8, yP, STONE, STONE, 2, 4); slab(SHAFT, yP - 0.8, yP - 0.01, STONE, STONE, 2, 4);
  for (let z = 1450; z < 1632; z += 9) { const f = (z - 1444) / 192, x = -8780.7 - 5.4 * f, g = Math.min(heightAt(x, z), SEA_Y); for (const u of [-3.6, 3.6]) M.cyl(x + u, g - 4, z, 0.42, 0.42, yP - 0.8 - g + 4, DARKST, 8, 2, false); M.box(x, yP - 1.5, z, 9, 0.7, 0.8, DARKST); }
  for (let x = -8792; x <= -8730; x += 7.6) for (const z of [1424, 1433, 1441.5]) if (!(z < 1426 && x > -8768)) M.cyl(x, SEA_Y - 5, z, 0.42, 0.42, yP - 0.8 - SEA_Y + 5, DARKST, 8, 2, false);
  const D = DECK.map(p => [p[0] + (p[0] < -8760 ? 0.25 : -0.2), p[1] + (p[1] < 1436 ? 0.25 : -0.25)]); rail([...D.slice(11), ...D.slice(0, 9), [-8785.2, 1443.9]]);
  rail([[-8785.2, 1444], [-8790.4, 1636]]); rail([[-8776.3, 1444], [-8782.0, 1636]]);
  for (const [x, z] of LAMPS) { M.cyl(x, yP, z, 0.085, 0.055, 4.4, WHITE, 6, 2, false); M.cyl(x, yP + 4.35, z, 0.10, 0.26, 0.30, [240, 236, 220], 8, 3); M.cyl(x, yP + 4.65, z, 0.30, 0.08, 0.12, STEEL, 8); }
  for (const [x, z] of BENCHES) { for (const s of [-0.35, 0.35]) M.box(x + s, yP + 0.42, z, 0.5, 0.06, 2.0, WOOD); M.box(x, yP + 0.48, z, 0.06, 0.45, 2.0, WOOD); for (const e of [-0.8, 0.8]) M.box(x, yP, z + e, 0.9, 0.42, 0.08, STEEL); }
  // pawilon na końcu mola: szklane ściany i płaski biały dach
  slab(PAWILON, yP, yP + 0.35, STONE, STONE); slab(PAWILON, yP + 0.35, yP + 3.3, [92, 116, 128], WHITE, 6); slab(PAWILON, yP + 3.3, yP + 3.75, WHITE, [176, 178, 180], 2, 2, 0.55, [214, 214, 208]);
  // wejście: kasa i dach bramy
  { const y = heightAt(-8790, 1640); M.box(-8794, y, 1640.7, 4.8, 2.9, 3.5, [222, 214, 196], 2, 0); M.box(-8794, y + 2.9, 1640.7, 5.4, 0.22, 4.1, [150, 62, 48]); M.box(-8794, y + 1.0, 1638.9, 2.6, 1.1, 0.08, [70, 92, 108], 6); M.box(-8791.55, y, 1640.9, 0.08, 2.1, 0.95, [120, 82, 52]); M.box(-8786, y + 3.2, 1639, 11, 0.3, 3.2, WHITE); for (const x of [-8791, -8781]) M.cyl(x, y, 1639, 0.16, 0.16, 3.3, WHITE, 8, 2, false); }

  // ---- falochrony portu: rdzeń z betonu, narzut z kamieni i gwiazdobloków, światła wejściowe (czerwone od wschodu, zielone od zachodu)
  FALOCHRONY.forEach((p, k) => {
    const cv = curv(p[0][0], p[0][1]), y = SEA_Y + 2.1 - cv; slab(p, SEA_Y - 4 - cv, y, DARKST, [138, 136, 130], 2, 4);
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s < l; s += 3.4) { if (R() < 0.25) continue; const t = s / l, x = a[0] + (b[0] - a[0]) * t + (R() - 0.5) * 3, z = a[1] + (b[1] - a[1]) * t + (R() - 0.5) * 3, h = 0.9 + 1.3 * R(), c = 92 + 40 * R(); M.box(x, SEA_Y - cv - 0.7 + 0.8 * R(), z, h * 1.5, h, h * 1.2, [c, c, c - 4], 2, R() * 3.1); } }
    const tip = p.reduce((a, b) => (b[1] < a[1] ? b : a)), x = tip[0] + (k ? 0 : 3), z = tip[1] + 7, col = k ? [196, 40, 34] : [36, 140, 74]; M.cyl(x, y, z, 1.5, 1.2, 1, WHITE, 12); M.cyl(x, y + 1, z, 0.75, 0.6, 6.2, col, 12); M.cyl(x, y + 7.2, z, 1.0, 1.0, 0.18, WHITE, 12); M.cyl(x, y + 7.4, z, 0.42, 0.42, 0.9, col, 10, 3); M.cyl(x, y + 8.3, z, 0.5, 0.05, 0.4, col, 10);
  });

  // ---- plaża: kosze, parawany, parasole, ludzie, wieża ratownika, ostrogi z pali
  const shore = x => { let z = 1300; while (z < 1720 && heightAt(x, z) < SEA_Y + 0.35 - curv(x, z)) z += 3; return z; };
  const PAL = [[196, 60, 50], [40, 96, 160], [230, 190, 70], [60, 140, 90], [220, 120, 60], [120, 70, 140], [240, 240, 236]];
  // plażowicz: nogi, tułów, ręce, szyja i głowa z włosami (pozy: stoi, idzie, macha) albo leży na ręczniku
  const person = (x, y, z, lie) => {
    const s = PAL[(R() * 7) | 0], skin = [[214, 168, 134], [196, 146, 112], [226, 182, 150]][(R() * 3) | 0], hair = [[58, 42, 30], [120, 86, 48], [34, 30, 30], [176, 140, 84]][(R() * 4) | 0], a = R() * 6.28, ca = Math.cos(a), sa = Math.sin(a);
    if (lie) {
      const B = (u, w, h0, L, H, W, c) => M.box(x + ca * u + sa * w, y + h0, z - sa * u + ca * w, L, H, W, c, 2, -a);      // u = wzdłuż ciała
      B(0, 0, 0, 1.95, 0.04, 0.9, PAL[(R() * 7) | 0]); B(0.22, 0, 0.04, 0.52, 0.17, 0.36, R() < 0.5 ? skin : s); B(-0.10, 0, 0.04, 0.22, 0.17, 0.35, s);
      for (const e of [-0.1, 0.1]) B(-0.56, e, 0.04, 0.76, 0.12, 0.13, skin); for (const e of [-0.25, 0.25]) B(0.18, e, 0.04, 0.56, 0.08, 0.09, skin); B(0.64, 0, 0.05, 0.2, 0.18, 0.17, skin); B(0.72, 0, 0.06, 0.1, 0.19, 0.19, hair); return;
    }
    const h = 0.92 + 0.14 * R(), st = R() < 0.45 ? 0.16 : 0.03, up = R() < 0.18, sh = R() < 0.6 ? s : skin, C = (u, w, y0, r0, r1, H, c, n = 7) => M.cyl(x + ca * u + sa * w, y + y0 * h, z - sa * u + ca * w, r0, r1, H * h, c, n, 2, true);
    for (const e of [-1, 1]) { C(e * 0.09, e * st, 0, 0.05, 0.075, 0.46, skin); C(e * 0.09, e * st * 0.45, 0.44, 0.075, 0.095, 0.44, R() < 0.5 ? s : skin); }
    C(0, 0, 0.82, 0.165, 0.15, 0.14, s, 9); C(0, 0, 0.95, 0.15, 0.195, 0.38, sh, 9); C(0, 0, 1.33, 0.195, 0.07, 0.09, sh, 9); C(0, 0, 1.40, 0.055, 0.055, 0.08, skin);
    for (const e of [-1, 1]) { const w = up && e > 0; C(e * 0.235, -e * st * 0.4, w ? 1.32 : 0.80, w ? 0.045 : 0.035, w ? 0.035 : 0.055, w ? 0.62 : 0.56, skin, 6); }
    C(0, 0, 1.46, 0.065, 0.10, 0.08, skin, 8); C(0, 0, 1.54, 0.10, 0.105, 0.08, skin, 8); C(0, 0, 1.60, 0.112, 0.10, 0.07, hair, 8); C(0, 0, 1.67, 0.10, 0.04, 0.05, hair, 8);
  };
  for (let i = 0; i < 260; i++) {
    const x = -8620 - (R() ** 0.8) * 300 * (R() < 0.72 ? 1 : -1.4), z0 = shore(x) + 5, z = z0 + R() * Math.max(6, 1632 - z0); if (z > 1640 || Math.abs(x + 8784) < 9) continue; const y = heightAt(x, z), t = R();
    if (t < 0.24) { const a = R() * 3.1, c = PAL[(R() * 7) | 0]; for (let j = 0; j < 6; j++) { const u = j * 1.1 - 3; M.box(x + Math.cos(a) * u, y, z + Math.sin(a) * u, 1.1, 1.15, 0.03, j % 2 ? c : [236, 234, 226], 2, a); } for (const e of [-1, 1]) M.box(x + Math.cos(a) * 3 * e - Math.sin(a) * 0.9, y, z + Math.sin(a) * 3 * e + Math.cos(a) * 0.9, 0.03, 1.15, 1.8, c, 2, a); person(x - Math.sin(a), y, z + Math.cos(a), 1); }
    else if (t < 0.40) { const c = PAL[(R() * 6) | 0]; M.cyl(x, y, z, 0.03, 0.03, 2, WHITE, 5, 2, false); M.cyl(x, y + 1.85, z, 1.3, 0.05, 0.5, c, 8, 2, false); person(x + 0.8, y, z + 0.3, 1); }
    else if (t < 0.54) { { const k = c5(R), B = (u, w, y0, L, H, W, c) => M.box(x + Math.cos(0.3) * u + Math.sin(0.3) * w, y + y0, z - Math.sin(0.3) * u + Math.cos(0.3) * w, L, H, W, c, 2, 0.3), wk = [184, 148, 98];     // kosz plażowy: wiklina, siedzisko, daszek w pasy
      B(0, 0.32, 0.12, 1.24, 1.5, 0.08, wk); for (const e of [-0.6, 0.6]) B(e, 0, 0.12, 0.06, 1.42, 0.7, wk); B(0, 0, 0.12, 1.2, 0.36, 0.68, wk); B(0, -0.02, 0.48, 1.12, 0.1, 0.6, k); B(0, 0.25, 0.58, 1.12, 0.8, 0.07, k); for (let j = 0; j < 6; j++) B(-0.52 + j * 0.208, -0.12, 1.54, 0.208, 0.09, 1.0, j % 2 ? k : [238, 236, 228]); } }
    else person(x, y, z, t < 0.68);
  }
  function c5(r) { return r() < 0.5 ? [44, 100, 160] : [190, 60, 54]; }
  { const x = -8740, z = shore(-8740) + 14, y = heightAt(x, z); for (const [u, v] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) M.box(x + u, y, z + v, 0.12, 2.6, 0.12, WHITE); M.box(x, y + 2.5, z, 2, 0.12, 2, WOOD); M.box(x, y + 2.6, z + 0.2, 1.7, 1.7, 1.4, [206, 60, 44]); M.box(x, y + 4.3, z, 2.1, 0.12, 2.1, WHITE); M.cyl(x + 1, y + 2.6, z + 1, 0.04, 0.04, 4, WHITE, 5); M.box(x + 1.55, y + 6, z + 1, 1.1, 0.7, 0.03, [240, 240, 240]); }
  for (let x = -9270; x < -7000; x += 82) { if (Math.abs(x + 8784) < 45) continue; const z0 = shore(x); for (let k = 0; k < 46; k++) { const z = z0 + 8 - k * 1.45, h = 1.15 - k * 0.012 + 0.22 * R(); M.cyl(x + (R() - 0.5) * 0.3, SEA_Y - curv(x, z) - 2, z, 0.17, 0.15, 2 + h, [92 + 20 * R(), 78, 62], 5); } }
  // Pomnik Zaślubin Polski z Morzem przy promenadzie (uproszczony, miejsce w przybliżeniu)
  { const x = -9010, z = 1682, y = heightAt(x, z), c = [168, 164, 156]; M.box(x, y - 0.5, z, 26, 1.2, 14, c); M.box(x - 5.2, y + 0.7, z, 5.4, 12.5, 2.2, c); M.box(x + 5.2, y + 0.7, z, 5.4, 10.4, 2.2, c); M.box(x, y + 9.2, z, 6, 2.4, 2.2, c); M.box(x - 5.2, y + 4, z - 1.15, 4, 6.5, 0.12, [120, 96, 70]); M.box(x + 5.2, y + 3.4, z - 1.15, 4, 5.5, 0.12, [84, 100, 120]); }
  out.meshes.push({ m: M.mesh(), far: 9000 });

  // ---- statek wycieczkowy „jak z filmu o piratach” – takie naprawdę pływają z portu w Kołobrzegu
  const B = collector(), H = [96, 62, 40], H2 = [140, 96, 56], SAIL = [226, 218, 198];
  for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, w = 7.2 * Math.sqrt(1 - Math.min(0.96, Math.abs(u) ** 3)), sh = 1.1 * u * u; B.box(i * 3.4 - 13.6, -1, 0, 3.5, 4.2 + sh, w, i % 2 ? H : [104, 68, 44]); B.box(i * 3.4 - 13.6, 3.0 + sh, 0, 3.5, 0.25, w + 0.2, H2); }
  B.box(-12.6, 4, 0, 6, 3.4, 6.2, H, 1); B.box(-12.6, 7.4, 0, 6.4, 0.3, 6.6, H2); B.box(17.5, 4.6, 0, 7, 0.3, 0.3, H2, 2);
  for (const [x, h] of [[-8, 17], [1, 22], [9, 18]]) { B.cyl(x, 3, 0, 0.24, 0.12, h, H2, 8); for (const [q, w] of [[0.42, 9], [0.70, 7]]) { B.box(x + 0.25, 3 + h * q, 0, 0.14, h * 0.2, w, SAIL); B.box(x, 3 + h * (q + 0.2), 0, 0.16, 0.16, w + 0.8, H2); } B.box(x + 0.9, 2.6 + h, 0, 1.6, 0.8, 0.04, [180, 40, 40]); }
  const ship = B.mesh(); ship.frustumCulled = false; out.meshes.push({ m: ship, far: 1e9 });

  // ---- mewy
  const ng = 16, g = keep(new THREE.InstancedBufferGeometry()), V = [[0, 0, -0.28, 0], [0, 0, 0.30, 0], [0.42, 0, -0.06, 0.5], [0.42, 0, 0.16, 0.5], [0.98, 0, 0.14, 1], [-0.42, 0, -0.06, 0.5], [-0.42, 0, 0.16, 0.5], [-0.98, 0, 0.14, 1]], I = [0, 1, 3, 0, 3, 2, 2, 3, 4, 0, 6, 1, 0, 5, 6, 5, 7, 6];
  g.setAttribute('position', new THREE.Float32BufferAttribute(V.flatMap(v => v.slice(0, 3)), 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(V.map(v => v[3]), 1)); g.setIndex(I); g.setAttribute('aG', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: ng * 4 }, () => R())), 4)); g.instanceCount = ng;
  const gm = keep(new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, vertexShader: VLOG + `attribute float aW; attribute vec4 aG; uniform float uTime; varying vec3 vPos; varying float vW;
void main() { float r = 14.0 + 46.0 * aG.x, w = (5.5 + 3.0 * aG.y) / r * (aG.z > 0.5 ? 1.0 : -1.0), a = aG.w * 6.283 + uTime * w, gl = smoothstep(0.15, 0.5, sin(uTime * 0.5 + aG.y * 20.0)); vec3 c = vec3(${(-8768).toFixed(1)} + r * cos(a), ${(SEA_Y + 11).toFixed(1)} + 13.0 * aG.y + 1.5 * sin(uTime * 0.4 + aG.x * 9.0), ${(1440).toFixed(1)} + r * sin(a) * 0.8);
  vec2 f = normalize(vec2(-sin(a), 0.8 * cos(a)) * sign(w)); vec3 p = position; p.y += (sin(uTime * (7.0 + 2.0 * aG.x) + aG.w * 20.0) * gl * 0.42 + 0.12) * aW - (p.z > 0.2 && aW < 0.1 ? 0.0 : 0.0); float bk = 0.35 * sign(w); p.y += p.x * bk;
  vPos = c + vec3(-f.y, 0.0, f.x) * p.x + vec3(0.0, p.y, 0.0) - vec3(f.x, 0.0, f.y) * p.z; vW = aW; gl_Position = projectionMatrix * modelViewMatrix * vec4(vPos, 1.0);
#include <logdepthbuf_vertex>
}`, fragmentShader: FLOG + AIR + `uniform float uDark; varying vec3 vPos; varying float vW; void main() {
#include <logdepthbuf_fragment>
vec3 c = mix(vec3(0.78), vec3(0.30, 0.32, 0.35), smoothstep(0.35, 0.8, vW)); c = mix(c, vec3(0.04), smoothstep(0.86, 0.95, vW)); gl_FragColor = vec4(film(air(c * (uE * max(uSun.y, 0.05) * 0.8 + uSky) / PI, vPos) * uExposure), 1.0); }` }));
  const gulls = new THREE.Mesh(g, gm); gulls.frustumCulled = false; out.gulls = gulls;
  out.update = () => { const t = U.uTime.value, k = (t * 2.6 / 1500 + 0.35) % 2, d = k < 1 ? 1 : -1, s = k < 1 ? k : 2 - k, x = -9350 + 1500 * s, z = 1120 + 60 * Math.sin(s * 5); ship.position.set(x, SEA_Y - curv(x, z) + 0.15 * Math.sin(t * 0.9), z); ship.rotation.set(0.025 * Math.sin(t * 0.7), d > 0 ? 0 : Math.PI, 0.012 * Math.sin(t * 1.1)); ship.updateMatrix(); };
  return out;
}
