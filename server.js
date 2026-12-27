"use strict";
const http = require("http");
const { Server } = require("socket.io");
const PORT = process.env.PORT || 3000;
const ASAL = [/^https:\/\/([a-z0-9]+--)?r-florist-mesuji\.netlify\.app$/, /^http:\/\/localhost(:\d+)?$/];
const MAKS = 20, KASAR = /(anjing|bangsat|kontol|memek|ngentot|babi|goblok|tolol)/gi;
const EMOTE = ["wave", "talk", "listen"];

const srv = http.createServer((q, r) => { r.writeHead(200, { "content-type": "text/plain" }); r.end("R-Florist server aktif"); });
const io = new Server(srv, { cors: { origin: ASAL }, maxHttpBufferSize: 2000 });
const rooms = new Map(); // nama room -> Map(id -> pemain)

const bersih = (s, n) => String(s || "").replace(/[<>\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, n).replace(KASAR, "***");
const jepit = (v, a, b) => Math.max(a, Math.min(b, v));
function cariRoom() {
  for (const [n, m] of rooms) if (m.size < MAKS) return n;
  let i = 1; while (rooms.has("toko-" + i)) i++;
  rooms.set("toko-" + i, new Map()); return "toko-" + i;
}
const umum = p => ({ id: p.id, nama: p.nama, avatar: p.avatar, x: p.x, z: p.z });
const daftar = r => io.to(r).emit("daftar", [...(rooms.get(r) || new Map()).values()].map(umum));

io.on("connection", s => {
  let p = null, room = null, pesan = [];
  s.on("masuk", d => {
    if (p || !d) return;
    const nama = bersih(d.nama, 16);
    if (nama.length < 2 || !/^(Female|Male)_Adult_\d\d$/.test(d.avatar)) return;
    room = cariRoom();
    p = { id: s.id, nama, avatar: d.avatar, x: Math.random() * 3 - 1.5, z: 2.5, dx: 0, dz: 0, lari: false, lapor: new Set() };
    rooms.get(room).set(s.id, p); s.join(room);
    s.emit("siap", { id: s.id, room, x: p.x, z: p.z }); daftar(room);
  });
  // klien hanya mengirim arah; posisi dihitung server
  s.on("gerak", d => {
    if (!p || !d) return;
    const x = Number(d.x) || 0, z = Number(d.z) || 0, l = Math.max(1, Math.hypot(x, z));
    p.dx = x / l; p.dz = z / l; p.lari = !!d.lari;
  });
  const boleh = () => { const t = Date.now(); pesan = pesan.filter(w => t - w < 10000); if (pesan.length >= 5) return false; pesan.push(t); return true; };
  s.on("chat", teks => {
    if (!p || p.bisu) return;
    if (!boleh()) return s.emit("info", "Terlalu cepat. Tunggu sebentar.");
    const t = bersih(teks, 120);
    if (t) io.to(room).emit("chat", { id: p.id, nama: p.nama, teks: t });
  });
  s.on("emote", e => { if (p && EMOTE.includes(e) && boleh()) io.to(room).emit("emote", { id: p.id, e }); });
  s.on("lapor", id => {
    const t = p && rooms.get(room).get(id);
    if (!t || t === p) return;
    t.lapor.add(s.handshake.address);
    console.log("LAPORAN", new Date().toISOString(), "pelapor:", p.nama, "dilaporkan:", t.nama);
    if (t.lapor.size >= 3) t.bisu = true;
    s.emit("info", "Laporan diterima.");
  });
  s.on("disconnect", () => {
    if (!p) return;
    const m = rooms.get(room); m.delete(s.id);
    if (!m.size) rooms.delete(room); else daftar(room);
  });
});

let lalu = Date.now();
setInterval(() => {
  const kini = Date.now(), dt = Math.min((kini - lalu) / 1000, .2); lalu = kini;
  for (const [n, m] of rooms) {
    const data = [];
    for (const p of m.values()) {
      const v = (p.lari ? 3.6 : 1.8) * dt;
      let x = jepit(p.x + p.dx * v, -6.2, 6.2), z = jepit(p.z + p.dz * v, -4.6, 5.3);
      if (x < -3.9 && z > 3.9) { x = p.x; z = p.z; } // meja kasir
      p.x = x; p.z = z; data.push([p.id, +x.toFixed(2), +z.toFixed(2)]);
    }
    io.to(n).volatile.emit("posisi", data);
  }
}, 66);
srv.listen(PORT, () => console.log("server di port", PORT));
