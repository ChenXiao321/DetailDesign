/**
 * 中间模型类型定义
 * 对应模板章节结构（G-B035-005 软件详细设计规范（Code））
 * 每个节点带 polarion 标识，标明是否应成为 Polarion 工作项
 */

/** 函数头注释块解析结果（对应模板 5.2.4.2 接口函数表格字段） */
export interface HeaderComment {
  functionName?: string;
  serviceId?: string;
  syncAsync?: string;
  reentrancy?: string;
  paramsIn: ParamDoc[];
  paramsInout: ParamDoc[];
  paramsOut: ParamDoc[];
  returnValue?: string;
  description?: string;
}

export interface ParamDoc {
  raw: string;      // 原始文本，如 "uint8 OsStatus_u8 - OS status"
  name?: string;    // 变量名（能解析出来时）
  type?: string;
  description?: string;
}

export interface Parameter {
  type: string;
  name: string;
  pointerDepth: number;
}

/** Polarion 导入标识 */
export interface PolarionMarker {
  isWorkItem: boolean;          // 是否应生成为独立工作项
  chapter: string;              // 模板章节号，如 "5.2.4.2"
  workItemKind: 'function' | 'variable' | 'type' | 'table' | 'statemachine'
              | 'state' | 'transition' | 'sequence' | 'config' | 'description' | 'diagram';
  title: string;
  workItemId: string | null;    // 导入后回写，如 "Gp_EcuStpShdn-42"
  /** Polarion「类型」枚举 ID（IF/LF/TDST/TDE/TDB/GV/LV/Design），analyze/gen/update 期物化，口径同 sync.json §6.0 */
  wiType?: string;
  /** Polarion「验证方法」枚举 ID（test/review），与 wiType 同期物化 */
  verifyMethod?: string;
}

export interface FunctionUnit {
  id: string;                   // module::name，稳定标识
  name: string;
  signature: string;            // 归一化签名
  returnType: string;
  parameters: Parameter[];
  isStatic: boolean;
  file: string;
  lineStart: number;
  lineEnd: number;
  comment: HeaderComment | null;
  calls: string[];              // 直接调用的函数名
  calledBy: string[];           // 模块内调用者（分析后回填）
  globalsAccessed: string[];    // 访问的模块级变量名
  conditionalFlags: string[];   // 包裹该函数的条件编译宏，如 GP_ECUSTPSHDN_SAFETY_ENABLE
  innerCondFlags?: string[];    // 函数体内部条件编译段的宏（不含包裹整个函数的外层宏）
  bodyText: string;             // 函数体源码（供 LLM 生成流程图，截断至 8000 字符）
  bodyTextWithPP?: string;      // 含 #if/#endif 指令行的函数体版本（仅体内有条件编译段时填；预处理把 # 行置空格后 LLM 看不到，画虚线框需要指令行定位）
  bodyHash: string;             // sha256（注释剥离+空白归一）
  sigHash: string;              // sha256（签名归一）
  complexity?: number;          // 圈复杂度（判定节点计数法，静态计算；第 7 章评估用）
  infiniteLoop?: boolean;       // 含 while(1)/for(;;) 死循环（第 7 章可控性评估用）
  polarion: PolarionMarker;
  generated?: GeneratedFunctionContent;   // LLM 生成内容
}

export interface GeneratedFunctionContent {
  /** 增强后的详细功能描述（LLM 基于注释+调用上下文扩写） */
  detailedDescription: string;
  /** 函数流程图（Mermaid flowchart 源码）；简单顺序函数无此字段 */
  flowchart?: string;
  flowchartFormat?: 'mermaid';
  /** 流程图渲染 PNG（base64，gen --only images 物化，2x） */
  flowchartPng?: string;
  /** 生成来源与状态，便于评审追溯 */
  llmModel: string;
  generatedAt: string;
  /** 生成时刻内容指纹（sha256 截断，剔 llmModel/generatedAt/*Png）：diff 期重算不符=人工修订过 */
  contentHash?: string;
}

/** 5.3.1 状态机 */
export interface StateMachineDesign {
  name: string;
  diagram: string;              // mermaid stateDiagram-v2 源码
  diagramFormat: 'mermaid';
  /** 渲染 PNG（base64，gen --only images 物化） */
  diagramPng?: string;
  states: { name: string; description: string }[];
  transitions: { from: string; to: string; trigger: string; description: string }[];
  polarion: PolarionMarker;
}

/** 5.3.2 序列图 */
export interface SequenceDesign {
  name: string;                 // 场景名，如 "Initialization"
  diagram: string;              // mermaid sequenceDiagram 源码
  diagramFormat: 'mermaid';
  /** 渲染 PNG（base64，gen --only images 物化） */
  diagramPng?: string;
  description: string;
  polarion: PolarionMarker;
}

export interface DynamicDesign {
  /** 状态机列表（单核1张/多核多张/无状态机为空数组） */
  stateMachines: StateMachineDesign[];
  sequences: SequenceDesign[];
}

/** 状态机读取统一入口：直接返回数组，无兼容逻辑 */
export function listStateMachines(dd?: DynamicDesign | null): StateMachineDesign[] {
  return dd?.stateMachines ?? [];
}

export interface VariableUnit {
  id: string;
  name: string;
  type: string;
  isStatic: boolean;
  isConst: boolean;
  isVolatile: boolean;
  file: string;
  line: number;
  comment: string | null;       // 变量上方/同行注释
  conditionalFlags: string[];
  polarion: PolarionMarker;
}

export interface TypeUnit {
  id: string;
  name: string;
  kind: 'struct' | 'typedef';
  underlyingType?: string;      // typedef uint8 XxxType → "uint8"
  elements?: { name: string; type: string; comment: string | null }[];  // struct 成员
  relatedDefines?: { name: string; value: string; comment: string | null }[]; // 关联宏（枚举式）
  comment?: string | null;      // 类型上方/行内注释（属性表 Description 用）
  file: string;
  /** LLM 生成内容（5.2.2.2 描述增强；报告优先于源码注释显示） */
  generated?: {
    comment: string;                        // 类型整体用途（属性表 Description 行）
    defines?: Record<string, string>;       // 枚举式 typedef 各关联宏说明（常量表说明列，键=宏名）
    elements?: Record<string, string>;      // struct 各成员说明（元素表说明列，键=成员名）
    llmModel: string;
    generatedAt: string;
    contentHash?: string;                   // 生成时刻内容指纹（人工修订检出用）
  };
  polarion: PolarionMarker;
}

/** 调用的外部接口（5.2.3） */
export interface ExternalInterface {
  name: string;
  signature: string;            // 有声明时（如 Callout），否则仅名字
  group: string;                // 来源分组：文件名或模块前缀（Gp_RstM / Gp_TstApp）
  comment: HeaderComment | null;
  /** 说明来源：header=从头文件注释提取；inferred=按命名/调用上下文推断（报告标"推断，待确认"） */
  commentSource?: 'header' | 'inferred';
  calledFrom: string[];         // 模块内哪些函数调它
  generated?: GeneratedFunctionContent;   // LLM 生成内容（Callout 的主要功能描述用 detailedDescription）
  polarion: PolarionMarker;     // 表格类工作项标记
}

export interface ConfigUsage {
  kind: 'condCompile' | 'arrayDim' | 'loopBound' | 'call' | 'reference';
  file: string;
  line: number;               // 1-based 行号
  context: string;            // 该行内容（截断至 ~80 字符）
}

export interface ConfigMacro {
  name: string;
  value: string;
  isFunctionLike: boolean;      // 带参数的宏，如 NOP()
  comment: string | null;
  file: string;
  /** 分类：值（去括号）为 STD_ON/STD_OFF 的特性开关 → functional（6.2）；
   * 无参函数式宏且取值仅为另一宏调用（如 NOP → MCAL_NOP()）→ alias（实现别名，非配置项）；
   * 其余 → general（6.1） */
  kind: 'general' | 'functional' | 'alias';
  usages: ConfigUsage[];        // 模块内引用点（静态扫描）
  affects: string[];            // conditionalFlags 含本宏的函数/变量/类型名（回填）
  generated?: {
    valueEffect: string;        // 取值影响说明（LLM 生成）
    llmModel: string;
    generatedAt: string;
    contentHash?: string;       // 生成时刻内容指纹（人工修订检出用）
  };
  polarion: PolarionMarker;
}

/** 5.2.1 宏定义条目（2026-12-10 新增）：模块自身的宏（配置宏除外，配置宏归第 6 章）。
 *  提取范围=除 config 角色外全部源文件的 #define（剔 include guard/MemMap START-STOP/MEMMAP_ERROR 噪音、
 *  按名去重、剔除已挂到类型的枚举值宏），按用途分三类：
 *  constant=常量宏（CORE_NUM/NULL_PTR 等值宏）；function=函数宏（带参，如 UNUSED_PARAMETER(x)）；
 *  keyword=关键字定义宏（取值仅为 static/inline 等关键字组合，如 STATIC_、LOCAL_INLINE_）。 */
export interface MacroDefinition {
  name: string;
  value: string;
  isFunctionLike: boolean;
  params?: string;                // 函数宏的括号参数原文（如 "(VariableName)"/"()"），渲染拼在宏名后
  comment: string | null;         // 行注释（5.2.1 表「说明」列）
  file: string;
  category: 'constant' | 'function' | 'keyword';
}

/** 6 章配置宏明细条目：usageItems=使用方式列表项（最终 HTML <li>）example=配置示例行（原始文本）
 *  tableRow=表行（取值/形式/说明）valueEffect=取值影响（最终 HTML，含推断角标）
 *  affects=影响范围（被条件编译直接作用的函数/变量/类型名，自顶层 ConfigMacro.affects 物化，
 *  供第三方同步工具从 document.configDetails* 直接取影响面；0929 前物化 json 缺省时渲染期回退顶层宏） */
export interface ConfigDetailEntry {
  usageItems: string[];
  example: string;
  tableRow?: [string, string, string];
  valueEffect?: string;
  affects?: string[];
}

/** 配置宏读取统一入口：三桶合并返回（顺序=general→functional→alias，桶内=提取序）。
 *  注意：跨桶名单若需与 v4 前 configMacros 名序一致（7 章评估/文件说明等现算场景），
 *  消费方自行 sort((a,b)=>a.name.localeCompare(b.name))。 */
export function listConfigMacros(model: ModuleModel): ConfigMacro[] {
  return [...(model.generalConfigMacros ?? []), ...(model.functionalConfigMacros ?? []), ...(model.aliasConfigMacros ?? [])];
}

/** design json 结构版本。结构已冻结（2026-09-30，用户确认内容齐备后锁定）：
 *  规则=只增不改——允许新增可选字段，禁止改名/删字段/改语义；改动须同步 bump 本版本。
 *  v1 = 0930 定型：顶层 14 键 + schemaVersion；document 节 19 键全量物化（见 DocumentContent）。
 *  v2 = 1020 拆分：calledExternalFunctions 收窄为只放普通外部接口（5.2.2.2），
 *       Callout 函数移入新顶层节点 calloutFunctions（6.2）；
 *       存量 json 由读取侧 normalizeModel 自动迁移（见 model/normalize.ts），无需重跑 analyze。
 *  v3 = 1029 状态机字段统一：dynamicDesign 只留 stateMachines 数组（恒在场，
 *       无状态机为空数组），旧单字段 stateMachine（兼容别名/单图形态）下线；
 *       存量 json 由 normalizeModel 就地升为数组。
 *  v4 = 1029 配置宏拆桶：configMacros 按 kind 拆为 generalConfigMacros（6.1）/
 *       functionalConfigMacros（6.2）/aliasConfigMacros（别名），原 configMacros 字段下线；
 *       存量 json 由 normalizeModel 就地拆分。
 *  v5 = 1030 document 节 configDetails 拆桶：document.configDetails 单一对象
 *       拆为 configDetailsGeneral（6.1 通用配置明细）/configDetailsFunctional（6.2 功能配置明细）
 *       两个对象（键=宏名），与顶层三桶口径一致；别名宏不上报告章节、本就不在 configDetails 内。
 *       存量 json 由 normalizeModel 就地拆分。
 *  v6 = 1210 新增 5.2.1 宏定义节：顶层新增 moduleMacros（模块自身宏，配置宏除外），
 *       document 节新增 macroSections（三分类小节表行物化）；
 *       原 5.2.1~5.2.4 顺移为 5.2.2~5.2.5（数据类型 5.2.2/调用的外部接口 5.2.3/
 *       提供的外部接口 5.2.4/内部接口 5.2.5），存量 json 的 polarion.chapter
 *       由 normalizeModel 就地改写（形态驱动精确字符串映射）。 */
export const SCHEMA_VERSION = 6;

/** 报告骨架内容（1/2/3/7/8 章正文与各章引导句，gen 期物化进 design json）；
 *  物化后 report/audit 纯渲染只读 json，不再现读外部缩写表/配置。
 *  边界：章节标题/表头/角标等纯版式文字不下沉。 */
export interface DocumentContent {
  purpose: string;                          // 1 目的（最终文本）
  scope: string;                            // 2 适用范围（最终文本）
  fileTable?: [string, string][];           // 4.1 文件说明表（文件基名, 说明），已按报告顺序排序（0929 起物化；存量物化 json 缺省时渲染期现算补齐）
  importedTypes?: [string, string[]][];     // 5.2.2.1 引用的数据类型表（模块名, 类型名单），已按报告顺序排序（0929 起物化；缺省时渲染期现算补齐）
  macroSections?: {                          // 5.2.1 宏定义三分类小节表行（宏名称/宏值/说明），提取序（v6 起物化；
    constant: [string, string, string][];    //   缺省时渲染期由顶层 moduleMacros 现算补齐，同实现字节一致）
    function: [string, string, string][];
    keyword: [string, string, string][];
  };
  complexityTable?: [string, number | null, boolean][]; // 7 章圈复杂度明细表（函数名, 圈复杂度[null=未计算], 含死循环），已按复杂度降序（0929 起物化；缺省时渲染期现算补齐）
  configDetailsGeneral?: Record<string, ConfigDetailEntry>;   // 6.1 通用配置宏明细（键=宏名，v5 起物化；缺省时渲染期现算补齐）
  configDetailsFunctional?: Record<string, ConfigDetailEntry>; // 6.2 功能配置宏明细（同上）
  aliasNote?: string;                       // 6.2 别名宏注（最终 HTML 片段；无别名宏时为空串）（0929 起物化；缺省时渲染期现算补齐）
  abbreviations: [string, string][];        // 3.1 最终表行（合并模式按出现过滤 / replace 模式全量）
  abbreviationNote: string;                 // 3.1 表下注释
  definitions: [string, string][];          // 3.2 最终表行
  definitionNote: string | null;            // 3.2 表下注释（无外部定义表时为 null）
  abbreviationGaps: string[];               // 缺口名单（replace 模式正文出现但表内未定义；空=无缺口/非 replace）
  evaluationRows: { dim: string; no: number; content: string; fact: string }[]; // 7 章 14 行（fact=最终 HTML 片段）
  complexityNote: string;                   // 圈复杂度明细表上方注释
  evaluationSummary: string[];              // 7 章总结列表（最终 HTML 片段）
  supportFiles: [string, string, string][]; // 8 章表（序号/文档名称/文档编号）
  supportNote: string;                      // 8 章表下注释
  /** 各章引导句/说明句（最终文本，键=章节位）：
   *  overview=功能接口总图引导句 callGraph=内部函数调用图引导句 include=4.2 说明段整段（0929 起含引导句，旧物化值仅注部分渲染期补引导句）
   *  providedVarsEmpty=5.2.4.1 空注 externalVars=5.2.3.1 注 externalFnsCallout=5.2.3.2 Callout 注
   *  internalVars=5.2.5.1 注 configGeneral=6.1 引导句 configFunctional=6.2 引导句
   *  calloutCfg=6.2 Callout function 引导句 evalSummaryIntro=7 章总结引导句 macroEmpty=5.2.1 无宏注（v6 起） */
  notes: Record<string, string>;
  /** 4.2 包含关系图渲染 PNG（base64，gen --only images 物化；图 mermaid 源码渲染期由 files[].includes 派生） */
  includeGraphPng?: string;
}

export interface ModuleModel {
  module: string;               // FC 名，如 Gp_EcuStpShdn
  schemaVersion?: number;       // 结构版本（0930 冻结起写入；存量 json 缺省视为 v1 前形态，渲染期全字段兜底）
  analyzedAt: string;           // ISO 时间戳
  functionalDescription?: string; // 5.1 功能描述（LLM 生成后填入）
  files: {
    path: string;
    role: 'source' | 'header' | 'types' | 'config' | 'callout' | 'memmap';
    includes?: string[];        // 该文件 #include 的头文件名（4.2 文件包含关系）
  }[];
  providedFunctions: FunctionUnit[];    // 5.2.4.2
  internalFunctions: FunctionUnit[];    // 5.2.5.2
  internalVariables: VariableUnit[];    // 5.2.5.1
  providedVariables: VariableUnit[];    // 5.2.4.1
  calledExternalFunctions: ExternalInterface[]; // 5.2.3.2（v2 起只放普通外部接口，不含 Callout）
  calloutFunctions: ExternalInterface[];        // 6.2 Callout 函数（v2 新增；存量 json 经 normalizeModel 保证在场）
  types: TypeUnit[];                    // 5.2.2.2
  moduleMacros?: MacroDefinition[];     // 5.2.1 宏定义（v6 新增；存量 json 经 normalizeModel 保证在场，缺省=空）
  generalConfigMacros: ConfigMacro[];   // 6.1 通用配置（v4 起按 kind 拆桶；存量 json 经 normalizeModel 保证在场）
  functionalConfigMacros: ConfigMacro[];// 6.2 功能配置（同上）
  aliasConfigMacros: ConfigMacro[];     // 实现别名宏（不上报告章节，仅 6.2 末尾 aliasNote 用）
  dynamicDesign?: DynamicDesign;        // 5.3（LLM 生成后填入）
  /** 5.1 功能接口总图（分析时静态生成，工作项，随模型进 diff/同步） */
  interfaceOverview?: { diagram: string; diagramFormat: 'mermaid'; polarion: PolarionMarker;
    /** 渲染 PNG（base64，gen --only images 物化） */ diagramPng?: string };
  /** 5.1 内部函数调用图（分析时静态生成；按对外接口函数逐张拆分，每张一个工作项） */
  callGraphs?: { name: string; diagram: string; diagramFormat: 'mermaid'; polarion: PolarionMarker;
    /** 渲染 PNG（base64，gen --only images 物化） */ diagramPng?: string }[];
  /** 报告骨架内容（gen --only document 物化；缺省时 report/audit 渲染期现算，产物一致） */
  document?: DocumentContent;
  /** 章节级工作项的 Polarion 属性（无 marker 节点可挂的章节：5.1 描述/4.1 文件清单/7 评估表/3.1 缩写表/3.2 定义表；
   *  恒 wiType=Design、verifyMethod=review；analyze/gen/update 期物化，口径同 sync.json chapterUpdates） */
  polarionChapterItems?: { chapter: string; title: string; wiType: string; verifyMethod: string }[];
}
