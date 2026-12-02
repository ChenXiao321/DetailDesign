/**
 * json → 批量导出 PNG 校验工具（排查「webservice 转图片不完整」专用）。
 *
 * 用途：把 lld_design.json 里全部 base64 PNG（六类图）解码成独立 .png 文件，
 * 并按 PNG 头读出真实像素尺寸。拿去目标机器上一张张目检，即可区分：
 *   - json 里存的就是残缺图  → 残缺发生在 CLI 截图/写 json 阶段
 *   - json 里完整、webservice 转出残缺 → 残缺在 webservice 解码/缩放阶段
 *
 * 用法：  node _export_pngs.js <lld_design.json> [输出目录]
 *   不指定输出目录时默认 <json所在目录>/_png_check\
 *
 * 输出：  每张图一个 .png + 控制台一张对账表（键 / PNG头尺寸 / 字节数 / 完整性初判）
 */
'use strict';
const fs = require('fs');
const path = require('path');

const jsonPath = process.argv[2];
if (!jsonPath) {
  console.error('用法: node _export_pngs.js <lld_design.json> [输出目录]');
  process.exit(1);
}
if (!fs.existsSync(jsonPath)) {
  console.error('找不到文件: ' + jsonPath);
  process.exit(1);
}
const outDir = process.argv[3] || path.join(path.dirname(jsonPath), '_png_check');
fs.mkdirSync(outDir, { recursive: true });

const model = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));

/** PNG 头读真实像素（IHDR 第 16~24 字节：width/height 各 4 字节大端） */
function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null; // 不是 PNG
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

/** base64 解码，返回 Buffer；非法则抛错 */
function decode(b64) {
  // 容忍 data:image/png;base64, 前缀
  const s = typeof b64 === 'string' && b64.includes(',') ? b64.slice(b64.indexOf(',') + 1) : b64;
  return Buffer.from(s, 'base64');
}

/** 收集 (键, 中文类别, base64) —— 与 imageBatch.findPngTarget 同口径 */
function collect(m) {
  const out = [];
  const push = (key, kind, obj, field) => {
    const v = obj && obj[field];
    if (typeof v === 'string' && v.length > 0) out.push({ key, kind, b64: v });
  };
  if (m.interfaceOverview) push('overview', '功能接口总图', m.interfaceOverview, 'diagramPng');
  for (const g of m.callGraphs || []) push(`callgraph:${g.name}`, '内部函数调用图', g, 'diagramPng');
  for (const f of [...(m.providedFunctions || []), ...(m.internalFunctions || [])]) {
    if (f.generated) push(`fn:${f.name}`, '函数流程图', f.generated, 'flowchartPng');
  }
  // 状态机可能在 dynamicDesign.stateMachines 或动态设计各子节里，宽口径扫
  const dd = m.dynamicDesign || {};
  const sms = Array.isArray(dd.stateMachines) ? dd.stateMachines
    : (dd.stateMachine ? [dd.stateMachine] : []);
  for (const sm of sms) push(`sm:${sm.name}`, '状态机', sm, 'diagramPng');
  for (const s of dd.sequences || []) push(`seq:${s.name}`, '序列图', s, 'diagramPng');
  if (m.document) push('include', '4.2 包含关系图', m.document, 'includeGraphPng');
  return out;
}

const entries = collect(model);
if (entries.length === 0) {
  console.error('json 里没有找到任何 PNG 字段（*Png）。是否先跑过 gen --only images？');
  process.exit(1);
}

console.log(`共找到 ${entries.length} 张图的 PNG 数据，导出到: ${outDir}\n`);
console.log('键'.padEnd(46) + 'PNG头尺寸'.padEnd(14) + '字节'.padStart(8) + '  初判');
console.log('-'.repeat(80));

let bad = 0;
const safeName = k => k.replace(/[:\\/*?"<>|]/g, '_');
for (const e of entries) {
  let buf, size, verdict = 'OK';
  try {
    buf = decode(e.b64);
    size = pngSize(buf);
    if (!size) { verdict = '非PNG/头损坏'; bad++; }
    else if (buf.length < 100) { verdict = '过小(疑似空图)'; bad++; }
  } catch (err) {
    verdict = '解码失败: ' + err.message; bad++;
  }
  const file = path.join(outDir, safeName(e.key) + '.png');
  if (buf) fs.writeFileSync(file, buf);
  const dim = size ? `${size.w}x${size.h}` : '--';
  console.log(e.key.padEnd(46) + dim.padEnd(14) + String(buf ? buf.length : 0).padStart(8) + '  ' + verdict);
}

console.log('-'.repeat(80));
console.log(`导出完成：${entries.length - bad}/${entries.length} 张 OK，${bad} 张异常`);
console.log('\n目检方法：直接用看图工具逐个打开 _png_check 里的 .png，');
console.log('  - 若 .png 本身就残缺 → json 里存的就是残缺图（CLI 截图阶段问题，回来找我）');
console.log('  - 若 .png 完整、只有 webservice 转出残缺 → 问题在 webservice 解码/缩放那一侧');
process.exitCode = bad > 0 ? 1 : 0;
