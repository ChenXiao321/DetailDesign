// 5.2.1 宏定义提取测试（schema v6，moduleAnalyzer.extractModuleMacros + staticDocument.buildMacroSections）：
// 范围=除 config 角色外全部源文件的 #define；噪音剔除（include guard/MemMap START-STOP/MEMMAP_ERROR）；
// 三分类=常量宏/函数宏/关键字定义宏；枚举值宏剔除（归 5.2.2.2 类型表 relatedDefines）；按名去重首现优先
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { analyzeModule, buildMacroSections } = require('../packages/core/dist/index.js');

let n = 0;
const ok = (cond, name) => { n++; assert(cond, name); console.log(`  ✓ ${name}`); };

function collectCFiles(dir, base, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectCFiles(full, base, out);
    else if (/\.[ch]$/i.test(entry.name)) out.push({ path: path.relative(base, full), content: fs.readFileSync(full, 'utf-8') });
  }
}
const analyzeDir = async (rel) => {
  const dir = path.join(__dirname, '..', rel);
  const files = [];
  collectCFiles(dir, dir, files);
  return analyzeModule(files);
};

(async () => {
// ================= 场景 1：EcuStp 全量提取（常量/函数/关键字三类 + 排除项） =================
{
  const m = await analyzeDir('测试模块/Gp_EcuStpStdn');
  const mm = m.moduleMacros;
  const byName = new Map(mm.map(x => [x.name, x]));
  ok(mm.length === 16, `S1 EcuStp moduleMacros 恰 16 条（实得 ${mm.length}）`);
  ok(mm.filter(x => x.category === 'constant').length === 14
    && mm.filter(x => x.category === 'function').length === 1
    && mm.filter(x => x.category === 'keyword').length === 1, 'S1 三分类数量 14+1+1');
  const core = byName.get('GP_ECUSTPSHDN_CORE_NUM');
  ok(core?.category === 'constant' && core.value === '(6U)' && core.comment === 'core number',
    'S1 CORE_NUM 常量宏（值 + 行注释进说明列）');
  const unp = byName.get('GP_ECUSTPSHDN_UNUSED_PARAMETER');
  ok(unp?.category === 'function' && unp.params === '(VariableName)' && unp.value === '(void)(VariableName)',
    'S1 UNUSED_PARAMETER 函数宏（params 原文保留）');
  const st = byName.get('GP_ECUSTPSHDN_STATIC_');
  ok(st?.category === 'keyword' && st.value === 'static', 'S1 STATIC_ 关键字定义宏');
  ok(byName.get('GP_ECUSTPSHDN_NULL_PTR')?.category === 'constant', 'S1 NULL_PTR 常量宏（非关键字误判）');
  // 噪音剔除
  ok(!mm.some(x => /_H_$/.test(x.name)), 'S1 include guard 剔除');
  ok(!mm.some(x => /_(START|STOP)$/.test(x.name)), 'S1 MemMap START/STOP 剔除');
  ok(!byName.has('GP_ECUSTPSHDN_MEMMAP_ERROR'), 'S1 MEMMAP_ERROR 剔除');
  // 配置宏不进 5.2.1（归第 6 章三桶）
  ok(!byName.has('GP_ECUSTPSHDN_SAFETY_ENABLE') && !byName.has('GP_ECUSTPSHDN_ACTIVE_CORE_NUM')
    && !byName.has('GP_ECUSTPSHDN_NOP'), 'S1 配置宏不进 moduleMacros（含 NOP 别名宏）');
  // 枚举值宏剔除（挂到类型 relatedDefines，归 5.2.2.2 类型表）
  ok(!byName.has('GP_ECUSTPSHDN_STPSTAGE_ONE') && !byName.has('GP_ECUSTPSHDN_SELFTEST_PASS'),
    'S1 枚举值宏不进 moduleMacros');
  ok(m.types.some(t => (t.relatedDefines ?? []).some(d => d.name === 'GP_ECUSTPSHDN_STPSTAGE_ONE')),
    'S1 枚举值宏挂在 StpStageType relatedDefines');
}

// ================= 场景 2：IoMcuAdc 关键字宏 + 条件编译重定义去重 =================
{
  const m = await analyzeDir('测试模块/Gp_IoMcuAdc_3.2.0');
  const mm = m.moduleMacros;
  const li = mm.filter(x => x.name === 'GP_IOMCUADC_LOCAL_INLINE_');
  ok(li.length === 1 && li[0].category === 'keyword' && li[0].value === 'static inline',
    'S2 LOCAL_INLINE_ 三分支重定义按名去重（首现优先）+ __attribute__ 剔后判关键字');
  ok(mm.some(x => x.name === 'GP_IOMCUADC_CORE_NUM' && x.category === 'constant'),
    'S2 IoMcuAdc CORE_NUM 常量宏（参考模板示例同款）');
  ok(mm.some(x => x.name === 'GP_IOMCUADC_ADCRAW_NEW_DATA_FLAG_POSI_AURIX2G_TRAVEO2G' && x.category === 'constant'),
    'S2 长名常量宏不被噪声规则误剔');
  ok(!mm.some(x => /^GP_IOMCUADC_(INITSTU|IFID|ERRSTU)_/.test(x.name)),
    'S2 枚举值宏（INITSTU/IFID/ERRSTU 族）不进 moduleMacros');
  // 配置宏不进 5.2.1
  ok(!mm.some(x => x.name === 'GP_IOMCUADC_DEV_ERROR_DETECT' || x.name === 'GP_IOMCUADC_CORE0_ENABLE'),
    'S2 配置宏（DEV_ERROR_DETECT/CORE*_ENABLE）不进 moduleMacros');
}

// ================= 场景 3：buildMacroSections 物化行（显示名含 params，comment 兜底空串） =================
{
  const m = await analyzeDir('测试模块/Gp_EcuStpStdn');
  const sec = buildMacroSections(m);
  ok(sec.constant.length === 14 && sec.function.length === 1 && sec.keyword.length === 1,
    'S3 三分类小节行数与分类一致');
  ok(sec.function[0][0] === 'GP_ECUSTPSHDN_UNUSED_PARAMETER(VariableName)',
    'S3 函数宏显示名含 params 原文');
  ok(sec.constant.every(r => !r[0].endsWith(')') && !r[0].includes('('))
    && sec.keyword.every(r => !r[0].includes('(')),
    'S3 常量/关键字宏显示名=裸宏名（无 params 拼接）');
  const nullRow = sec.constant.find(r => r[0] === 'GP_ECUSTPSHDN_NULL_PTR');
  ok(nullRow && nullRow[1] === '((void *) 0)' && nullRow[2] === '', 'S3 无注释宏说明列兜底空串');
  // 空模型：全空分类（htmlReport 出无宏注的分支）
  const empty = buildMacroSections({ module: 'M', moduleMacros: [] });
  ok(empty.constant.length === 0 && empty.function.length === 0 && empty.keyword.length === 0,
    'S3 无宏模型三分类全空');
}

console.log(`\n_test_macros: ${n} 项断言全部通过 ✓`);
})().catch(e => { console.error(e); process.exit(1); });
