/**
 * editor.js — 场景参数编辑面板
 * 生成右侧编辑 UI，直接修改场景对象，修改后通过回调让主程序重建模拟。
 */

let uid = 0;
const nextId = prefix => `${prefix}_${Date.now()}_${++uid}`;

/**
 * @param {HTMLElement} container 面板容器
 * @param {object} scene 规范化后的场景
 * @param {(scene:object)=>void} onChanged 修改回调
 */
export function renderEditor(container, scene, onChanged) {
  container.innerHTML = '';
  if (!scene || !scene.objects || scene.objects.length === 0) {
    container.innerHTML = '<p class="placeholder-text">加载场景后可在此调整物体与力参数，实时生效。</p>';
    return;
  }

  const frag = document.createDocumentFragment();

  // ===== 环境参数 =====
  frag.appendChild(sectionTitle('环境'));
  frag.appendChild(paramRow('重力 g (m/s²)', scene.world.gravity, v => { scene.world.gravity = num(v, 9.8); onChanged(scene); }, 'number', 0.1));
  frag.appendChild(paramRow('时长 (s)', scene.world.duration, v => { scene.world.duration = num(v, 12); onChanged(scene); }, 'number', 0.5));
  if (scene.ground.type !== 'none') {
    frag.appendChild(paramRow('地面倾角 (°)', scene.ground.angle, v => { scene.ground.angle = num(v, 0); onChanged(scene); }, 'number', 1));
  }

  // ===== 物体 =====
  for (let i = 0; i < scene.objects.length; i++) {
    const obj = scene.objects[i];
    const group = el('div', 'obj-group');

    const head = el('div', 'card-head');
    head.appendChild(el('h4', null, `${obj.name}（${obj.shape === 'circle' ? '圆' : '矩形'}）`));
    const delBtn = el('button', 'btn btn-small btn-ghost', '✕');
    delBtn.title = '删除该物体';
    delBtn.addEventListener('click', () => {
      scene.objects.splice(i, 1);
      onChanged(scene);
    });
    head.appendChild(delBtn);
    group.appendChild(head);

    group.appendChild(paramRow('质量 m (kg)', obj.mass, v => { obj.mass = num(v, 1); onChanged(scene); }, 'number', 0.1));
    group.appendChild(paramRow('位置 x (m)', obj.position.x, v => { obj.position.x = num(v, 0); onChanged(scene); }, 'number', 0.1));
    group.appendChild(paramRow('位置 y (m)', obj.position.y, v => { obj.position.y = num(v, 0); onChanged(scene); }, 'number', 0.1));
    group.appendChild(paramRow('初速 vx (m/s)', obj.velocity.x, v => { obj.velocity.x = num(v, 0); onChanged(scene); }, 'number', 0.1));
    group.appendChild(paramRow('初速 vy (m/s)', obj.velocity.y, v => { obj.velocity.y = num(v, 0); onChanged(scene); }, 'number', 0.1));
    if (obj.shape === 'rect') {
      group.appendChild(paramRow('宽度 (m)', obj.width, v => { obj.width = num(v, 1); onChanged(scene); }, 'number', 0.1));
      group.appendChild(paramRow('高度 (m)', obj.height, v => { obj.height = num(v, 0.6); onChanged(scene); }, 'number', 0.1));
    } else {
      group.appendChild(paramRow('半径 (m)', obj.radius, v => { obj.radius = num(v, 0.5); onChanged(scene); }, 'number', 0.1));
    }
    group.appendChild(paramRow('静摩擦 μs', obj.friction.static, v => { obj.friction.static = num(v, 0); onChanged(scene); }, 'number', 0.01));
    group.appendChild(paramRow('动摩擦 μk', obj.friction.kinetic, v => { obj.friction.kinetic = num(v, 0); onChanged(scene); }, 'number', 0.01));

    // 外力列表
    group.appendChild(el('div', 'force-head', null, [
      el('span', 'force-label', '外力（applied）'),
      (() => {
        const addBtn = el('button', 'btn btn-small', '➕ 添加');
        addBtn.addEventListener('click', () => {
          obj.forces.push({ id: nextId('F'), label: '外力', type: 'applied', magnitude: 5, angle: 0, enabled: true });
          onChanged(scene);
        });
        return addBtn;
      })(),
    ]));

    obj.forces.forEach((f, fi) => {
      const fg = el('div', 'force-group');
      const fhead = el('div', 'force-head');
      const toggle = el('input', 'force-toggle', null);
      toggle.type = 'checkbox';
      toggle.checked = f.enabled;
      toggle.title = '启用/停用';
      toggle.addEventListener('change', () => { f.enabled = toggle.checked; onChanged(scene); });
      fhead.appendChild(toggle);

      const labelInput = el('input', null, null);
      labelInput.type = 'text';
      labelInput.value = f.label;
      labelInput.style.width = '70px';
      labelInput.addEventListener('input', () => { f.label = labelInput.value || '力'; });
      fhead.appendChild(labelInput);

      const delF = el('button', 'btn btn-small btn-ghost', '✕');
      delF.addEventListener('click', () => { obj.forces.splice(fi, 1); onChanged(scene); });
      fhead.appendChild(delF);
      fg.appendChild(fhead);

      const det = el('div', 'force-detail');
      det.appendChild(paramRow('大小 (N)', f.magnitude, v => { f.magnitude = num(v, 0); onChanged(scene); }, 'number', 0.1));
      det.appendChild(paramRow('角度 (°)', f.angle, v => { f.angle = num(v, 0); onChanged(scene); }, 'number', 1));
      fg.appendChild(det);
      group.appendChild(fg);
    });

    frag.appendChild(group);
  }

  container.appendChild(frag);
}

/* ---------- 工具 ---------- */

function el(tag, cls, text, children) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  if (children) {
    for (const c of children) if (c) node.appendChild(c);
  }
  return node;
}

function sectionTitle(text) {
  return el('h3', null, text);
}

function paramRow(label, value, onInput, type = 'number', step = 0.1) {
  const row = el('div', 'param-row');
  const lab = el('label', null, label);
  const input = el('input');
  input.type = type;
  input.step = String(step);
  input.value = String(value);
  input.addEventListener('input', () => onInput(input.value));
  row.appendChild(lab);
  row.appendChild(input);
  return row;
}

function num(v, fallback) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}
