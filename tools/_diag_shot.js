'use strict';
/* Chrome 143 截图缺失定位：对同一张图（默认 Sync）用 4 种参数各截一张 PNG，
 * 直接目检哪张完整，定位是 scale / 合成器标志 / 窗口尺寸哪一环出问题。
 *   A) 线上当前参数：scale2 + 合成器标志 + 窗口=scroll尺寸+60
 *   B) 去掉合成器标志：scale2 + 窗口=scroll尺寸+60
 *   C) scale=1（不降分辨率）：合成器标志 + 窗口=scroll尺寸+60
 *   D) scale=2 + 合成器标志 + 窗口放大 1.2 倍（余量拉满）
 * 用法： node _diag_shot.js [图名]     输出到 ./_diag_out/
 *   看哪张 PNG 完整 → 回报编号即可。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
// ROOT 锚定仓库根（本脚本在 tools/ 下，向上一级），保证 require packages 与默认 json 路径不依赖 cwd。
const ROOT = path.join(__dirname, '..');
const { buildBatchPage, extractDiagramSvgs, collectDiagrams, wrapSvgShotPage } =
  require(path.join(ROOT, 'packages', 'core', 'dist', 'report', 'imageBatch.js'));
const { findEdge, describeEdge, edgeDump } = require(path.join(ROOT, 'packages', 'cli', 'dist', 'edge.js'));

const KEY = process.argv[2] || 'fn:Gp_EcuStpShdn_Sync';
const JSON_PATH = process.env.LLD_JSON
  ? path.resolve(process.env.LLD_JSON)
  : path.join(ROOT, '测试产出', 'Gp_EcuStpStdn', 'lld_design.json');
const OUT = path.join(ROOT, '_diag_out');
fs.mkdirSync(OUT, { recursive: true });

const model = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
const entries = collectDiagrams(model);
const e = entries.find(x => x.key === KEY) || entries.find(x => x.key.includes(KEY));
if (!e) { console.error('找不到图: ' + KEY + '\n可用键:\n' + entries.map(x => x.key).join('\n')); process.exit(1); }
const mermaidJs = fs.readFileSync(path.join(ROOT, 'packages', 'cli', 'assets', 'mermaid.min.js'), 'utf-8');
const edge = findEdge();
console.log('浏览器:', describeEdge(edge));
console.log('图:', e.key);

// 渲染 + 提取 SVG + 量真实尺寸
const bp = path.join(OUT, '_bp.html');
fs.writeFileSync(bp, buildBatchPage([e], mermaidJs), 'utf-8');
const { svgs, failed } = extractDiagramSvgs(edgeDump(edge, bp), [e]);
if (!svgs.size) { console.error('提取失败:', failed); process.exit(1); }
const svg = svgs.get(e.key);

const shotHtml = path.join(OUT, '_shot.html');
fs.writeFileSync(shotHtml, wrapSvgShotPage(svg), 'utf-8');
const sd = edgeDump(edge, shotHtml);
const wm = sd.match(/data-shot-w="(\d+)"/), hm = sd.match(/data-shot-h="(\d+)"/);
const W = wm ? +wm[1] : 0, H = hm ? +hm[1] : 0;
console.log('真实尺寸(data-shot):', W + 'x' + H);

function shot(name, winW, winH, scale, compositor) {
  const png = path.join(OUT, name);
  const args = ['--headless', '--disable-gpu',
    `--screenshot=${png}`, `--window-size=${winW},${winH}`,
    `--force-device-scale-factor=${scale}`, '--hide-scrollbars',
    '--default-background-color=FFFFFFFF'];
  if (compositor) args.push('--run-all-compositor-stages-before-draw');
  args.push('file:///' + shotHtml.replace(/\\/g, '/'));
  try {
    execFileSync(edge, args, { maxBuffer: 64 * 1024 * 1024, timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'] });
    const b = fs.statSync(png).size;
    // 读 PNG 头真实像素
    const buf = fs.readFileSync(png);
    const pw = buf.readUInt32BE(16), ph = buf.readUInt32BE(20);
    console.log(`  ${name}  窗口${winW}x${winH} @${scale}x${compositor ? ' +合成器' : ' 无合成器'} → PNG ${pw}x${ph}  ${(b / 1024) | 0}KB`);
  } catch (err) {
    console.log(`  ${name}  失败: ${err.message}`);
  }
}

console.log('\n开始对照截图（输出在 ' + OUT + '）:');
shot('A_线上当前.png', W, H + 60, 2, true);
shot('D05_1_05倍.png', Math.ceil(W * 1.05), Math.ceil(H * 1.05), 2, true);
shot('D10_1_10倍.png', Math.ceil(W * 1.10), Math.ceil(H * 1.10), 2, true);
shot('D15_1_15倍.png', Math.ceil(W * 1.15), Math.ceil(H * 1.15), 2, true);
shot('D20_1_20倍.png', Math.ceil(W * 1.20), Math.ceil(H * 1.20), 2, true);

console.log('\n已知 D(1.2) 完整、A 缺。目检 D05/D10/D15 三张，找出「能完整的最小比例」，回报编号。');
