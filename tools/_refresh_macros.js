/**
 * 存量 design json 补刷 5.2.1 宏定义（schema v6 一次性迁移工具，2026-12-10）。
 *
 * v6 起 analyze 产物新增顶层 moduleMacros（模块自身宏：常量/函数/关键字三类，
 * 配置宏除外）。存量 json 无该字段，normalizeModel 兜底为空数组——报告 5.2.1
 * 会出「无宏注」。本工具对指定产物重新静态 analyze 对应源码目录（免 LLM），
 * 把 moduleMacros 写回 lld_design.json / lld_model.json，之后：
 *   gen --only document --resume  → document.macroSections 物化定型
 *   report                        → lld_report.html / lld_report_src.html 基线重出
 *
 * 用法：  node tools/_refresh_macros.js [产物目录...]
 *   不带参数时处理内置的 8 个门禁产物（源码映射见 SRC_OF）。
 * 注意：  只补 moduleMacros 字段，其余内容（LLM 已生成描述/图 PNG 等）原样保留。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');   // tools/ 上一级=仓库根
const { analyzeModule } = require(path.join(ROOT, 'packages', 'core', 'dist', 'index.js'));

/** 产物目录 → 源码目录（qwen/v2/v3 为同源码不同 LLM 模型/轮次产物） */
const SRC_OF = {
  '测试产出/Gp_EcuStpStdn': '测试模块/Gp_EcuStpStdn',
  '测试产出/Gp_EcuStpStdn_qwen': '测试模块/Gp_EcuStpStdn',
  '测试产出/Gp_IoMcuAdc_3.2.0': '测试模块/Gp_IoMcuAdc_3.2.0',
  '测试产出/Gp_TLF35584_5.0.3': '测试模块/Gp_TLF35584_5.0.3',
  '内网测试/Gp_EcuStpStdn_qwen_v2': '测试模块/Gp_EcuStpStdn',
  '内网测试/Gp_EcuStpStdn_qwen_v3': '测试模块/Gp_EcuStpStdn',
  '内网测试/Gp_IoMcuAdc_qwen': '测试模块/Gp_IoMcuAdc_3.2.0',
  '内网测试/Gp_TLF35584_qwen': '测试模块/Gp_TLF35584_5.0.3',
};

function collectCFiles(dir, base, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectCFiles(full, base, out);
    else if (/\.[ch]$/i.test(entry.name)) out.push({ path: path.relative(base, full), content: fs.readFileSync(full, 'utf-8') });
  }
}

async function main() {
  const targets = process.argv.slice(2).length > 0 ? process.argv.slice(2) : Object.keys(SRC_OF);
  let bad = 0;
  for (const rel of targets) {
    const srcRel = SRC_OF[rel];
    if (!srcRel) { console.error(`✗ ${rel} 无源码映射，跳过（请确认 SRC_OF）`); bad++; continue; }
    const srcDir = path.join(ROOT, srcRel);
    const files = [];
    collectCFiles(srcDir, srcDir, files);
    const model = await analyzeModule(files);
    for (const f of ['lld_design.json', 'lld_model.json']) {
      const p = path.join(ROOT, rel, f);
      if (!fs.existsSync(p)) continue;
      const json = JSON.parse(fs.readFileSync(p, 'utf-8'));
      json.moduleMacros = model.moduleMacros;
      fs.writeFileSync(p, JSON.stringify(json, null, 2), 'utf-8');
      console.log(`✓ ${rel}/${f} 补刷 moduleMacros=${model.moduleMacros.length}`);
    }
  }
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
