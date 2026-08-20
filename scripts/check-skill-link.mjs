// 最终验证：make_link.py（UTF-8 文件输入）生成的链接，前端解码完全兼容
const link = 'https://demo.example.com/#scene=eyJ3b3JsZCI6IHsiZ3Jhdml0eSI6IDkuOCwgImR1cmF0aW9uIjogOH0sICJncm91bmQiOiB7InR5cGUiOiAiaW5jbGluZWQiLCAiYW5nbGUiOiAtMzB9LCAib2JqZWN0cyI6IFt7ImlkIjogImIxIiwgIm5hbWUiOiAi54mp5Z2XIiwgInNoYXBlIjogInJlY3QiLCAibWFzcyI6IDIsICJwb3NpdGlvbiI6IHsieCI6IC00LCAieSI6IDIuNjF9LCAidmVsb2NpdHkiOiB7IngiOiAwLCAieSI6IDB9LCAiZnJpY3Rpb24iOiB7InN0YXRpYyI6IDAuMjUsICJraW5ldGljIjogMC4yNX0sICJmb3JjZXMiOiBbXX1dfQ';

function decodeSceneFromHash(str) {
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

const scene = decodeSceneFromHash(link.match(/#scene=([A-Za-z0-9\-_]+)/)[1]);
const o = scene.objects[0];
const ok = scene.ground.type === 'inclined'
  && scene.ground.angle === -30
  && o.name === '\u7269\u5757' // 物块
  && o.mass === 2
  && o.position.x === -4
  && o.friction.static === 0.25;

console.log('ground:', scene.ground.type, scene.ground.angle);
console.log('name 正确:', o.name === '\u7269\u5757');
console.log('mass:', o.mass, '| 位置:', o.position.x, o.position.y);
console.log(ok ? '\n✅ 完整兼容：Python make_link.py ↔ 前端解码，中文+字段全对' : '\n❌ 有不一致');
process.exit(ok ? 0 : 1);
